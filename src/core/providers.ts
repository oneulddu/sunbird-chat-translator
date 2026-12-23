import { normalize, type Service } from "./languages.ts";
import { messageChunks } from "./text.ts";
import type { RequestContext } from "./queue.ts";

export interface Provider {
    service: Service;
    deepKey: string;
    azureKey: string;
    endpoint: string;
    region: string;
    fallback: boolean;
}
export interface Translation {
    text: string;
    detected: string;
    service: Service;
    confidence?: number;
}
type Init = { method?: string; headers?: Record<string, string>; body?: object | string };
export interface Http {
    (url: string, init?: Init): Promise<{ ok: boolean; status: number; headers?: Record<string, string | number>; json<T>(): T; text?(): string }>;
    warn?(message: string): void;
}

export function redact(text: string, provider: Provider) {
    const secrets = new Set<string>();
    for (const raw of [provider.deepKey, provider.azureKey]) {
        for (const s of [raw, raw.trim()]) {
            if (!s) continue;
            secrets.add(s);
            const encoded = encodeURIComponent(s);
            secrets.add(encoded);
            secrets.add(encoded.replaceAll("%20", "+").replace(/[!'()~]/g, ch => `%${ch.charCodeAt(0).toString(16)}`));
        }
    }
    for (const value of [...secrets].sort((a, b) => b.length - a.length)) {
        if (!value.includes("%")) text = text.replaceAll(value, "[redacted]");
        else {
            const literal = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            text = text.replace(new RegExp(literal, "gi"), "[redacted]");
        }
    }
    return text;
}

export const azureDefault = "https://api.cognitive.microsofttranslator.com";
export function azureEndpoint(value: string) {
    const match = /^https:\/\/([a-z0-9.-]+)(?:\/translator\/text\/v3\.0)?(?:\/translate)?\/*$/i.exec(value.trim() || azureDefault);
    if (!match) throw new Error("endpoint");
    const host = match[1].toLowerCase();
    const regional = /^api-(nam|eur|apc)\.cognitive\.microsofttranslator\.com$/.test(host);
    const custom = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:api\.cognitive\.microsofttranslator\.com|cognitiveservices\.azure\.com)$/.test(host);
    if (!regional && !custom && `https://${host}` !== azureDefault) throw new Error("endpoint");
    return `https://${host}${host.endsWith(".cognitiveservices.azure.com") ? "/translator/text/v3.0" : ""}/translate`;
}

const MIN_HTTP_MS = 1000;
const defaultRetryMs = 1000;
type RateRetry = { context: RequestContext; active(): boolean; used: boolean };
async function request(http: Http, operation: string, url: string, init?: Init, retry?: RateRetry): ReturnType<Http> {
    let response;
    try { response = await http(url, init); }
    catch (error) {
        http.warn?.(`${operation}: phoenix.fetch failed${error instanceof TypeError ? " (TypeError)" : ""}`);
        throw new Error("network");
    }
    if (!response.ok) {
        http.warn?.(`${operation}: HTTP ${Number.isInteger(response.status) ? response.status : "error"}`);
        switch (response.status) {
            case 401: case 403: throw new Error(operation === "Bing" ? "bingSession" : "auth");
            case 456: throw new Error("quota");
            case 429: {
                if (!retry || retry.used || !retry.active()) throw new Error("rate");
                const { context, active } = retry;
                const budget = context.deadline - Date.now() - MIN_HTTP_MS;
                if (budget <= 0) throw new Error("rate");
                const seconds = String(Object.entries(response.headers ?? {})
                    .find(([key]) => key.toLowerCase() === "retry-after")?.[1]).trim();
                const delay = /^\d+(?:\.\d+)?$/.test(seconds) ? Number(seconds) * 1000 : defaultRetryMs;
                retry.used = true;
                await context.delay(Math.min(delay, budget));
                if (!active()) throw new Error("cancelled");
                if (context.deadline - Date.now() < MIN_HTTP_MS) throw new Error("rate");
                return request(http, operation, url, init);
            }
            case 400: throw new Error("invalid");
            default: throw new Error("network");
        }
    }
    return response;
}

async function json<T>(http: Http, operation: string, url: string, init?: Init, retry?: RateRetry): Promise<T> {
    const response = await request(http, operation, url, init, retry);
    try { return response.json<T>(); }
    catch {
        http.warn?.(`${operation}: invalid JSON`);
        throw new Error("response");
    }
}

const bingOrigin = "https://www.bing.com";
const bingPage = `${bingOrigin}/translator`;
const bingAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
const bingChunkUnits = 2800;
const bingBodyBytes = 128 * 1024;
const bingHtmlUnits = 2 * 1024 * 1024;
const bingIdUnits = 1024;
const bingTupleUnits = 8192;
const bingTokenUnits = 4096;
const bingResultUnits = 128000;
const bingDefaultLifetimeMs = 600_000;
const bingMinLifetimeMs = 60_000;
const bingRefreshMarginMs = 30_000;

function encode(value: string) {
    try {
        return encodeURIComponent(value).replace(/[!'()*]/g, ch => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
    } catch { throw new Error("invalid"); }
}

function bingConfig(response: Awaited<ReturnType<Http>>) {
    let html;
    try { html = response.text?.(); }
    catch { throw new Error("response"); }
    if (typeof html !== "string" || html.length > bingHtmlUnits) throw new Error("response");
    const ig = /IG:\s*"([^"]+)"/.exec(html)?.[1];
    const iid = /data-iid="([^"]+)"/.exec(html)?.[1];
    const raw = /params_AbusePreventionHelper\s*=\s*(\[[^\]]+\])/.exec(html)?.[1];
    if (!ig || ig.length > bingIdUnits || !iid || iid.length > bingIdUnits || !raw || raw.length > bingTupleUnits ||
        !/^\[\s*[1-9]\d*\s*,/.test(raw)) throw new Error("response");
    let tuple;
    try { tuple = JSON.parse(raw); }
    catch { throw new Error("response"); }
    const [key, token, lifetime = bingDefaultLifetimeMs] = tuple;
    if (tuple.length < 2 || tuple.length > 3 || !Number.isSafeInteger(key) ||
        typeof token !== "string" || !token || token.length > bingTokenUnits ||
        !Number.isFinite(lifetime) || lifetime < 0) throw new Error("response");
    return {
        ig: encode(ig), iid: encode(iid), key, token: encode(token),
        expires: Date.now() + Math.max(bingMinLifetimeMs, lifetime) - bingRefreshMarginMs
    };
}

type BingSession = {
    sequence: number;
    config?: ReturnType<typeof bingConfig>;
    pending?: { active(): boolean; ready: Promise<void> };
};
const bingSessions = new WeakMap<Http, BingSession>();

async function bootstrap(http: Http, session: BingSession, active: () => boolean, context?: RequestContext) {
    while (!session.config || Date.now() >= session.config.expires) {
        if (!active()) throw new Error("cancelled");
        const pending = session.pending;
        if (pending?.active()) {
            await (context ? context.wait(pending.ready) : pending.ready);
            continue;
        }
        const page = request(http, "Bing", bingPage, {
            method: "GET", headers: { Accept: "text/html", "User-Agent": bingAgent }
        });
        let release!: () => void;
        const ready = new Promise<void>(resolve => { release = resolve; });
        session.pending = { active, ready };
        try {
            const response = await (context ? context.wait(page) : page);
            if (!active()) throw new Error("cancelled");
            session.config = bingConfig(response);
        } finally {
            if (session.pending?.ready === ready) delete session.pending;
            release();
        }
    }
    return session.config;
}

async function bing(http: Http, text: string, source: string, target: string, active: () => boolean, retry?: RateRetry) {
    let session = bingSessions.get(http);
    if (!session) {
        session = { sequence: 0 };
        bingSessions.set(http, session);
    }
    const from = source === "auto" ? "auto-detect" : source;
    let translated = "", detected: string | undefined;
    for (const chunk of messageChunks(text, bingChunkUnits)) {
        const content = chunk.trim();
        if (!content) {
            translated += chunk;
            continue;
        }
        for (let retried = false; ; retried = true) {
            if (!active()) throw new Error("cancelled");
            const config = await bootstrap(http, session, active, retry?.context);
            if (!active()) throw new Error("cancelled");
            const body = `fromLang=${encode(from)}&text=${encode(content)}&token=${config.token}&key=${config.key}&to=${encode(target)}&tryFetchingGenderDebiasedTranslations=false`;
            if (body.length > bingBodyBytes) throw new Error("tooLong");
            const url = `${bingOrigin}/ttranslatev3?isVertical=1&&IG=${config.ig}&IID=${config.iid}&SFX=${++session.sequence}&ref=TThis&edgepdftranslator=1`;
            const root = await json<unknown>(http, "Bing", url, {
                method: "POST", body, headers: {
                    "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                    Accept: "application/json", Origin: bingOrigin, Referer: bingPage, "User-Agent": bingAgent
                }
            }, retry);
            if (!active()) throw new Error("cancelled");
            if (!Array.isArray(root)) {
                if (!root || typeof root !== "object" || !Object.hasOwn(root, "statusCode"))
                    throw new Error("response");
                if (session.config === config) delete session.config;
                if (retried) throw new Error("bingSession");
                continue;
            }
            const entries = root[0]?.translations;
            const result = entries?.[0]?.text;
            if (!Array.isArray(entries) || typeof result !== "string" || result.length > bingResultUnits || !result.trim())
                throw new Error("response");
            const language = root[0]?.detectedLanguage?.language;
            if (typeof language === "string") detected ??= language;
            const start = chunk.indexOf(content);
            translated += chunk.slice(0, start) + result + chunk.slice(start + content.length);
            break;
        }
    }
    return { translated: translated.replace(/\r\n?/g, "\n"), detected };
}

function key(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed || /[\r\n]/.test(trimmed)) throw new Error("auth");
    return trimmed;
}
function deep<T>(http: Http, provider: Provider, body?: object) {
    const domain = provider.service === "deepl-pro" ? "api" : "api-free";
    const operation = body === undefined ? "usage" : "translate";
    return json<T>(http, `DeepL ${operation}`, `https://${domain}.deepl.com/v2/${operation}`, {
        ...(body === undefined ? { method: "GET" } : { method: "POST", body }),
        headers: { Authorization: `DeepL-Auth-Key ${key(provider.deepKey)}`, "Content-Type": "application/json" }
    });
}
export interface Usage {
    character_count: number;
    character_limit: number;
    api_key_character_count?: number;
    api_key_character_limit?: number;
    start_time?: string;
    end_time?: string;
}

export async function usage(http: Http, provider: Provider): Promise<Usage> {
    if (!provider.service.startsWith("deepl")) throw new Error("deepOnly");
    const data = await deep<Usage>(http, provider);
    const count = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
    if (!count(data?.character_count) || !count(data.character_limit)) throw new Error("response");
    const result: Usage = { character_count: data.character_count, character_limit: data.character_limit };
    for (const key of ["api_key_character_count", "api_key_character_limit"] as const) {
        if (count(data[key])) result[key] = data[key];
    }
    for (const key of ["start_time", "end_time"] as const) {
        const value = data[key];
        if (typeof value === "string" && Number.isFinite(Date.parse(value))) result[key] = new Date(value).toISOString();
    }
    return result;
}

export async function translate(http: Http, provider: Provider, text: string, from: string, to: string,
    active: () => boolean = () => true, context?: RequestContext): Promise<Translation> {
    const { service } = provider;
    const retry = context && { context, active, used: false };
    const source = normalize(from, service, true);
    const target = normalize(to, service);
    let translated: string | undefined, detected: string | undefined, confidence: number | undefined;
    if (service === "google") {
        const data = await json<{
            sentences: { trans?: string }[]; src?: string; confidence?: number;
            ld_result?: { srclangs?: string[]; srclangs_confidences?: number[] };
        }>(http, "Google", `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&dj=1&sl=${source}&tl=${target}&q=${encodeURIComponent(text)}`, undefined, retry);
        if (!Array.isArray(data?.sentences)) throw new Error("response");
        translated = data.sentences.map(s => typeof s?.trans === "string" ? s.trans : "").join("");
        detected = data.src ?? data.ld_result?.srclangs?.[0];
        confidence = data.confidence ?? data.ld_result?.srclangs_confidences?.[0];
    } else if (service === "bing") {
        ({ translated, detected } = await bing(http, text, source, target, active, retry));
    } else if (service === "azure") {
        const url = `${azureEndpoint(provider.endpoint)}?api-version=3.0&to=${target}${source === "auto" ? "" : `&from=${source}`}`;
        const headers: Record<string, string> = { "Content-Type": "application/json", "Ocp-Apim-Subscription-Key": key(provider.azureKey) };
        if (provider.region.trim()) headers["Ocp-Apim-Subscription-Region"] = key(provider.region);
        const data = await json<{ translations: { text: string }[]; detectedLanguage?: { language: string } }[]>(http, "Azure", url,
            { method: "POST", headers, body: [{ Text: text }] });
        translated = data?.[0]?.translations?.[0]?.text;
        detected = data?.[0]?.detectedLanguage?.language;
    } else {
        try {
            const data = await deep<{ translations: { text: string; detected_source_language?: string }[] }>(http, provider, {
                text: [text], target_lang: target, ...(source === "auto" ? {} : { source_lang: source })
            });
            translated = data?.translations?.[0]?.text;
            detected = data?.translations?.[0]?.detected_source_language;
        } catch (error) {
            if (provider.fallback && error instanceof Error && error.message === "quota" && active())
                return translate(http, { ...provider, service: "google" }, text, from, to, active, context);
            throw error;
        }
    }
    if (typeof translated !== "string" || !translated.trim()) throw new Error("response");
    return {
        text: translated, service, detected: typeof detected === "string" ? detected : source,
        confidence: Number.isFinite(confidence) ? confidence : undefined
    };
}
