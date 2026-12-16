import { googleCode } from "./languages.ts";
import type { Translation } from "./providers.ts";

export const fence = /^[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})(.*)$/;
const protectedPart = /\\[\\`*_~|[\]()<>#]|`+|\[(?=[^\]]+\]\(https?:\/\/)|<https?:\/\/[^\s>]+>|(?:\]\()?https?:\/\/[^\s<>()`|]+(?:\([^\s<>()`|]*\)[^\s<>()`|]*)*|<a?:[\w~]+:\d+>|<@[!&]?\d+>|<#\d+>|<\/[^:>\r\n]+:\d+>|<t:-?\d+(?::[tTdDfFR])?>|@(?:everyone|here)\b|^\s*(?:>{1,3}|#{1,3}|-#)[ \t]+|\*{2,}|_{2,}|~~|\|\|/gi;

export function prepare(input: string) {
    let prefix = "\uE000";
    while (input.includes(prefix)) prefix += "\uE000";
    const parts: string[] = [];
    let body = "", plain = "", hasFence = false;
    function preserve(fragment: string) {
        body += `${prefix}${parts.length}\uE001`;
        parts.push(fragment);
        plain += " ";
    }
    function literal(fragment: string) {
        body += fragment;
        plain += fragment;
    }

    function inline(line: string) {
        let cursor = 0;
        const matches = [...line.matchAll(protectedPart)];
        for (let i = 0; i < matches.length; i++) {
            const match = matches[i];
            const part = match[0];
            if (part.startsWith("`")) {
                let close = i + 1;
                while (close < matches.length && matches[close][0] !== part) close++;
                if (close === matches.length) continue;
                i = close;
            }
            literal(line.slice(cursor, match.index));
            cursor = matches[i].index + matches[i][0].length;
            if (part.startsWith("](") && line[cursor] === ")") cursor++;
            preserve(line.slice(match.index, cursor));
        }
        literal(line.slice(cursor));
    }

    const lines = input.split(/(\r\n|\n|\r)/);
    for (let i = 0; i < lines.length; i += 2) {
        const open = fence.exec(lines[i]);
        if (!open) inline(lines[i]);
        else if (open[2].includes(open[1])) {
            const end = lines[i].length - open[2].length + open[2].indexOf(open[1]) + open[1].length;
            preserve(lines[i].slice(0, end));
            inline(lines[i].slice(end));
        }
        else {
            hasFence = true;
            const start = i;
            for (i += 2; i < lines.length; i += 2) {
                const close = fence.exec(lines[i]);
                if (close && close[1].startsWith(open[1]) && !close[2].trim()) break;
            }
            preserve(lines.slice(start, i + 1).join(""));
        }
        if (lines[i + 1]) literal(lines[i + 1]);
    }

    function restore(output: string) {
        let next = 0;
        const restored = output.replace(new RegExp(`${prefix}(\\d*)\uE001?`, "g"), (token, index) => {
            if (next >= parts.length || token !== `${prefix}${next}\uE001` || String(next) !== index)
                throw new Error("integrity");
            return parts[next++];
        });
        if (next !== parts.length) throw new Error("integrity");
        return restored;
    }
    return { body, plain, hasFence, restore, meaningful: /\p{L}/u.test(plain) };
}

export function* messageChunks(text: string, maxUnits: number) {
    if (text.length <= maxUnits) {
        yield text;
        return;
    }
    let start = 0, boundary = 0;
    for (const { 0: unit, index } of text.matchAll(/\uE000+(?:\d+\uE001)?|\r\n|./gsu)) {
        if (unit.length > maxUnits) throw new Error("tooLong");
        if (index + unit.length - start > maxUnits) {
            const end = boundary > start && index + unit.length - boundary <= maxUnits ? boundary : index;
            yield text.slice(start, end);
            start = end;
        }
        if (/\s/.test(unit)) boundary = index + unit.length;
    }
    yield text.slice(start);
}

export interface Rules {
    skipCode: boolean;
    skipBots: boolean;
    skipOwn: boolean;
    skipSame: boolean;
    skipTranslated: boolean;
    maxChars: number;
    maxLines: number;
    confidence: number;
}

function sameScript(plain: string, target: string) {
    const letters = plain.replace(/[^\p{L}]/gu, "");
    switch (googleCode(target)) {
        case "ko": return /^\p{Script=Hangul}+$/u.test(letters);
        case "ja": return /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(letters)
            && /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(letters);
        case "th": return /^\p{Script=Thai}+$/u.test(letters);
        case "el": return /^\p{Script=Greek}+$/u.test(letters);
        default: return false;
    }
}

const marker = /(?:^|\n)\s*(?:-#\s*)?(?:\*?\((?:translated|번역됨)\)\*?|translated from\s+[^\n]+|translated by chattranslator|번역됨)\s*$|`\([^`\n]+\s→\s[^`\n]+\)`\s*$/i;
export function skipReason(input: string, prepared: ReturnType<typeof prepare>, target: string, rules: Rules, manual = false) {
    if (!manual && rules.skipCode && prepared.hasFence) return "codeBlock";
    if (!prepared.meaningful) return "nothing";
    if (manual) return;
    if (/^\s*\//.test(input) || rules.skipTranslated !== false && marker.test(input) ||
        rules.skipSame && sameScript(prepared.plain, target)) return "nothing";
    if (rules.maxChars > 0 && input.length > rules.maxChars) return "tooLong";
    if (rules.maxLines > 0 && input.split(/\r\n|\r|\n/).length > rules.maxLines) return "tooManyLines";
}

export function eligible(...args: Parameters<typeof skipReason>) {
    return !skipReason(...args);
}

export function lowConfidence(result: Translation, rules: Rules) {
    return result.service === "google" && result.confidence !== undefined && result.confidence < rules.confidence;
}

export function displayable(result: Translation, input: string, target: string, rules: Rules, manual: boolean) {
    if (manual) return true;
    if (rules.skipSame && (googleCode(result.detected) === googleCode(target) || input.trim() === result.text.trim())) return false;
    return !lowConfidence(result, rules);
}

export interface Preferences {
    incoming: boolean;
    outgoing: boolean;
    inFrom: string;
    inTo: string;
    outFrom: string;
    outTo: string;
}
export type Scope = "guild" | "channel" | "user";
export type Overrides = Record<string, Partial<Preferences> & { ignored?: boolean }>;
export function resolve(global: Preferences, overrides: Overrides, channel: string, guild?: string) {
    return { ...global, ...(guild && overrides[`guild:${guild}`]), ...overrides[`channel:${channel}`] };
}
export function ignored(overrides: Overrides, channel: string, guild?: string, user?: string) {
    return !!(overrides[`channel:${channel}`]?.ignored || (guild && overrides[`guild:${guild}`]?.ignored)
        || (user && overrides[`user:${user}`]?.ignored));
}
export function acceptAuthor(rules: Rules, account: string, author?: { id: string; bot?: boolean }) {
    return !!author && !(rules.skipBots && author.bot || rules.skipOwn && author.id === account);
}
