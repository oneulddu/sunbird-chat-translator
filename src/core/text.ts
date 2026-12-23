import { googleCode } from "./languages.ts";
import type { Translation } from "./providers.ts";

export const fence = /^[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})(.*)$/;
const protectedPart = /\\[\\`*_~|[\]()<>#]|`+|\[|<https?:\/\/[^\s>`|]+>|(?:\]\()?https?:\/\/[^\s<>()`|]+(?:\([^\s<>()`|]*\)[^\s<>()`|]*)*|<a?:[\w~]+:\d+>|<@[!&]?\d+>|<#\d+>|<\/[^:>\r\n]+:\d+>|<t:-?\d+(?::[tTdDfFRsS])?>|<id:(?:customize|browse|guide|linked-roles|home)>|@(?:everyone|here)\b|^\s*(?:>{1,3}|#{1,3}|-#)[ \t]+|\*+|_+|~{2,}|\|\||[\uE000\uE001]+/gi;

type Fragment = { raw: string; display?: string };
function scan(input: string) {
    const fragments: Fragment[] = [];
    const emphasis: Fragment[] = [];
    let hasFence = false;
    function add(raw: string, display?: string) {
        const item = { raw, display };
        if (raw) fragments.push(item);
        return item;
    }
    function close(marker: string) {
        const open = emphasis.at(-1);
        if (!open || open.raw[0] !== marker[0]) return false;
        const width = (open.display ?? open.raw).length;
        if (width === marker.length) emphasis.pop();
        else if (width === 3) {
            open.display = open.raw.slice(marker.length);
            return true;
        } else if (marker.length === 3 && emphasis.at(-2)?.raw === marker.slice(width)) {
            emphasis.pop();
            emphasis.pop()!.display = "";
        } else return false;
        open.display = "";
        return true;
    }

    function inline(line: string) {
        let cursor = 0;
        let link: Fragment | undefined;
        const matches = [...line.matchAll(protectedPart)];
        for (let i = 0; i < matches.length; i++) {
            const match = matches[i];
            const part = match[0];
            const start = match.index;
            add(line.slice(cursor, start));
            cursor = start + part.length;
            if (part.startsWith("`")) {
                let close = i + 1;
                while (close < matches.length && matches[close][0] !== part) close++;
                if (close < matches.length) {
                    i = close;
                    const end = matches[i].index;
                    cursor = end + part.length;
                    add(line.slice(start, cursor), line.slice(start + part.length, end));
                    continue;
                }
            }
            if (/^(?:`{3,}|~{3,})$/.test(part) && line.slice(0, start).endsWith("||")) {
                return { marker: part, start };
            }
            if (part === "[") link = add(part);
            else if (part.startsWith("](")) {
                const closed = line[cursor] === ")";
                if (closed) cursor++;
                const raw = line.slice(start, cursor);
                if (link && closed) {
                    link.display = "";
                    add(raw, "");
                } else add(raw, raw);
                link = undefined;
            } else if (/^(?:\*{1,3}|_{1,3}|~~)$/.test(part)) {
                const before = line[start - 1] ?? "", after = line[cursor] ?? "";
                const underscore = part.startsWith("_");
                if (/\S/.test(before) && !(underscore && /[a-z0-9]/i.test(after)) && close(part)) add(part, "");
                else {
                    const item = add(part, part.length === 1 ? undefined : part);
                    if (/\S/.test(after) && !(underscore && /[a-z0-9]/i.test(before))) emphasis.push(item);
                }
            } else if (/^https?:/i.test(part)) {
                const trimmed = part.replace(/[.,:;!?]+$/, "");
                let url = trimmed;
                const suffixes: string[] = [];
                while (emphasis.length) {
                    const open = emphasis.at(-1)!;
                    const marker = open.display ?? open.raw;
                    if (!url.endsWith(marker)) break;
                    close(marker);
                    suffixes.push(marker);
                    url = url.slice(0, -marker.length);
                }
                if (!suffixes.length) add(part, part);
                else {
                    add(url, url);
                    for (const marker of suffixes.reverse()) add(marker, "");
                    add(part.slice(trimmed.length));
                }
            } else if (part.startsWith("\\")) add(part, part.slice(1));
            else if (/^\s*(?:>|#|-#)/.test(part)) add(part, "");
            else {
                add(part, part.replace(/^<a?:([\w~]+):\d+>$/, ":$1:")
                    .replace(/^<(\/[^:>]+):\d+>$/, "$1").replace(/^<(@[!&]?|#)(\d+)>$/, "$1$2"));
            }
        }
        add(line.slice(cursor));
    }

    const lines = input.split(/(\r\n|\n|\r)/);
    for (let i = 0; i < lines.length; i += 2) {
        while (lines[i]) {
            const open = fence.exec(lines[i]);
            if (open && open[2].includes(open[1])) {
                const end = lines[i].length - open[2].length + open[2].indexOf(open[1]) + open[1].length;
                add(lines[i].slice(0, end), open[2].slice(0, open[2].indexOf(open[1])));
                lines[i] = lines[i].slice(end);
                continue;
            }
            const block = open ? { marker: open[1], start: 0 } : inline(lines[i]);
            if (!block) break;
            hasFence = true;
            const start = i;
            let tail = "";
            for (i += 2; i < lines.length; i += 2) {
                const close = fence.exec(lines[i]);
                if (close && close[1].startsWith(block.marker)) {
                    tail = close[2];
                    break;
                }
            }
            const raw = lines.slice(start, i + 1).join("");
            add(raw.slice(block.start, raw.length - tail.length), lines.slice(start + 2, i - 1).join(""));
            if (!tail) break;
            lines[i] = tail;
        }
        if (lines[i + 1]) add(lines[i + 1]);
    }
    return { fragments, hasFence };
}

export function mobileText(text: string) {
    let visible = "", hidden = false;
    for (const { raw, display } of scan(text).fragments) {
        if (raw === "||") {
            if (!hidden) visible += "▰▰▰";
            hidden = !hidden;
        } else if (!hidden) visible += display ?? raw;
    }
    return visible.replace(/\r\n?/g, "\n").trimEnd();
}

export function prepare(input: string) {
    let prefix = "\uE000";
    while (input.includes(prefix)) prefix += "\uE000";
    const { fragments, hasFence } = scan(input);
    const parts: { raw: string; hidden: boolean }[] = [];
    let body = "", plain = "", hidden = false, hasSpoiler = false;
    for (const { raw, display } of fragments) {
        if (display === undefined) {
            body += raw;
            plain += raw;
        } else {
            body += `${prefix}${parts.length}\uE001`;
            plain += " ";
            parts.push({ raw, hidden });
            if (raw === "||") {
                hasSpoiler = true;
                hidden = !hidden;
            }
        }
    }

    function restore(output: string) {
        if (hasSpoiler && /\|\||`|~~~/.test(output)) throw new Error("integrity");
        const seen = new Set<number>();
        let masked = false;
        const restored = output.replace(new RegExp(`${prefix}\\s*(\\d+)\\s*\uE001|[\uE000\uE001]`, "g"), (_, digits, offset) => {
            const index = Number(digits);
            const part = parts[index];
            if (!part || String(index) !== digits || seen.has(index)) throw new Error("integrity");
            seen.add(index);
            if (part.raw === "||") {
                if (output[offset - 1] === "\\") throw new Error("integrity");
                masked = !masked;
            } else if (masked !== part.hidden) throw new Error("integrity");
            return part.raw;
        });
        if (seen.size !== parts.length) throw new Error("integrity");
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
