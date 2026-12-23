import { languageName } from "../core/languages.ts";
import { eligible, prepare } from "../core/text.ts";
import { channelOf, messagesFilter, type Runtime } from "./runtime.ts";
import type { Controls } from "./controls.ts";

type Payload = Phoenix.SendPayload;
const desktopDeadlineMs = 55000;
const maxCompleted = 256;
const replayWindowMs = 10 * 60 * 1000;

export function outgoing(rt: Runtime, controls: Controls) {
    const { t } = rt;
    const queues = new Map<string, Promise<void>>();
    const bypass = new Set<string>();
    const completed = new Map<string, { notified: boolean; expires: number }>();
    const pending = new Map<string, { notified: boolean }>();
    const cancelChoices = new Set<() => void>();
    let sequence = 0;
    let owner = rt.account;

    function prune(now: number) {
        for (const [key, entry] of completed) {
            if (completed.size <= maxCompleted && entry.expires > now) break;
            completed.delete(key);
        }
    }
    function finishNonce(key: string) {
        const entry = pending.get(key);
        pending.delete(key);
        if (!entry) return;
        const now = Date.now();
        completed.set(key, { notified: entry.notified, expires: now + replayWindowMs });
        prune(now);
    }
    rt.onReset(() => {
        queues.clear();
        bypass.clear();
        if (rt.disposed || owner !== rt.account) {
            completed.clear();
            pending.clear();
            owner = rt.account;
        } else {
            for (const key of pending.keys()) finishNonce(key);
        }
        for (const cancel of cancelChoices) cancel();
        cancelChoices.clear();
    });

    function serial<T>(channel: string, run: () => Promise<T>) {
        const result = (queues.get(channel) ?? Promise.resolve()).then(run);
        const done = result.then(finish, finish);
        function finish() { if (queues.get(channel) === done) queues.delete(channel); }
        queues.set(channel, done);
        return result;
    }

    function repostToken(channel: string, payload: Payload) {
        return JSON.stringify([channel, String(payload.nonce), payload.content]);
    }
    async function post(channel: string, payload: Payload) {
        const body = String(payload.nonce ?? "") ? payload : { ...payload, nonce: `${Date.now()}${++sequence}` };
        const key = repostToken(channel, body);
        bypass.add(key);
        try {
            const response = await phoenix.discord.post(`/channels/${channel}/messages`, body);
            if (!response.ok) rt.notify("sendFailed");
        } catch { rt.notify("sendFailed"); }
        finally { bypass.delete(key); }
    }

    function intercept(channel: string, payload: Payload, origin: "request" | "composer" | "command") {
        const epoch = rt.generation;
        const content = payload.content ?? "";
        const nonce = String(payload.nonce ?? "");
        const key = nonce && JSON.stringify([channel, nonce]);
        if (key) {
            prune(Date.now());
            const replay = pending.get(key) ?? completed.get(key);
            if (replay) {
                if (!replay.notified) { rt.notify("duplicate"); replay.notified = true; }
                return false;
            }
        }
        const command = origin === "command";
        const mobileRequest = origin === "request" && rt.mobile;
        const ordered = mobileRequest && queues.has(channel);
        const once = rt.once.has(channel);
        const enabled = !(mobileRequest && rt.config.mobileMode === "send") &&
            (command || once || (rt.account ? rt.maySend(channel) : rt.config.outgoing));
        if (!enabled && !ordered) return;
        if (!rt.account) { rt.notify("noAccount"); return false; }
        const masked = prepare(content);
        const unknownGuild = rt.needsGuild(channel);
        const translate = enabled && eligible(content, masked, unknownGuild ? "" : rt.preferences(channel).outTo, rt.rules, command);
        if (!translate && !ordered) {
            if (command) rt.notify("nothing");
            return;
        }
        if (key) pending.set(key, { notified: false });
        if (translate && rt.once.delete(channel)) rt.refresh();
        const repost = rt.mobile || command || !phoenix.discord.onResponse;
        let expired = false;
        const current = () => rt.valid(epoch) && !expired;
        let cancelChoice: (() => void) | undefined;
        function choice(selection: Promise<number>) {
            return new Promise<number>((resolve, reject) => {
                cancelChoice = () => resolve(-1);
                cancelChoices.add(cancelChoice);
                selection.then(resolve, reject);
            }).finally(() => {
                if (cancelChoice) cancelChoices.delete(cancelChoice);
                cancelChoice = undefined;
            });
        }
        async function original(): Promise<Phoenix.RequestHookResult> {
            if (!repost) return;
            await post(channel, payload);
            return false;
        }
        async function dispatch(): Promise<Phoenix.RequestHookResult> {
            if (!current()) return false;
            if (!translate) return original();
            if (unknownGuild) {
                const resolved = !rt.needsGuild(channel) || await rt.resolveGuild(channel);
                if (!current()) return false;
                if (!resolved) { rt.notify("noGuild"); return false; }
                if (!command && !once && !rt.maySend(channel)) return original();
                if (!eligible(content, masked, rt.preferences(channel).outTo, rt.rules, command)) return original();
            }
            return attempt(false);
        }
        async function attempt(retry: boolean): Promise<Phoenix.RequestHookResult> {
            if (!current()) return false;
            const { outFrom, outTo } = rt.preferences(channel);
            const comparison = (outcome: string) =>
                `${languageName(outFrom, rt.locale)} → ${languageName(outTo, rt.locale)}\n${outcome}\n\n${t("original")}\n${content}`;
            let text: string;
            try {
                text = (await rt.request(channel, content, masked, outFrom, outTo, true, retry).promise).text;
            } catch (error) {
                if (!current()) return false;
                const action = await choice(phoenix.ui.showSheet({
                    title: t("failed"), text: comparison(rt.error(error)), monospace: false,
                    options: [t("retry"), t("originalSend"), t("copyOriginal"), t("cancel")]
                }));
                if (!current()) return false;
                if (action === 0) return attempt(true);
                if (action === 1) return original();
                if (action === 2) phoenix.ui.copy(content);
                return false;
            }
            if (!current()) return false;
            if (repost || rt.config.preview) {
                const options = [t("translatedSend"), t("originalSend"), t("copyTranslation"), t("cancel")];
                const action = await choice(repost ?
                    phoenix.ui.showSheet({ title: t("previewTitle"), text: comparison(text), monospace: false, options }) :
                    phoenix.ui.choose({ title: t("previewTitle"), message: comparison(text), options: options.slice(0, 3) }));
                if (!current()) return false;
                if (action === 1) text = content;
                else if (action === 2) { phoenix.ui.copy(text); return false; }
                else if (action !== 0) return false;
            }
            const body = { ...payload, content: text };
            if (!repost) return { body };
            await post(channel, body);
            return false;
        }
        const deadline = Date.now() + desktopDeadlineMs;
        const work = serial(channel, () => {
            if (repost) return dispatch();
            const remaining = deadline - Date.now();
            if (remaining <= 0 || !current()) return Promise.resolve<false>(false);
            return rt.scheduler.race(dispatch(), remaining);
        });
        const result = work.catch((error): false => {
            expired = true;
            cancelChoice?.();
            if (rt.valid(epoch)) phoenix.ui.toast(rt.error(error));
            return false;
        }).finally(() => { if (key && rt.valid(epoch)) finishNonce(key); });
        return repost ? false : result;
    }

    rt.handles.push(phoenix.discord.onRequest({ method: "POST", ...messagesFilter }, req => {
        const channel = channelOf(req.path);
        if (!channel || rt.disposed) return;
        if (!rt.account) void rt.ensureAccount();
        const payload = req.json<Payload>();
        if (!payload || typeof payload !== "object" || (payload.content != null && typeof payload.content !== "string")) return;
        if (bypass.delete(repostToken(channel, payload))) return;
        rt.track(channel);
        return intercept(channel, payload, "request");
    }));
    rt.handles.push(phoenix.messages.onSend((text, ctx) => {
        if (!rt.mobile || rt.config.mobileMode !== "send" || rt.disposed) return;
        rt.context(ctx);
        if (!ctx.channelId) { rt.notify("noChannel"); return false; }
        if (intercept(ctx.channelId, { content: text }, "composer") === false) return false;
    }));
    rt.localized(() => phoenix.commands.register({
        name: "ct", description: t("command"), options: [{ name: "text", type: "text", description: t("command") }],
        execute(args, ctx) {
            const channel = rt.context(ctx);
            const input = args.trim();
            if (!input || input === "status") return controls.open("status");
            if (input === "usage") return controls.open("usage");
            if (/^(?:un)?ignore(?:\s|$)/i.test(input)) {
                const [command, scope, id, extra] = input.toLowerCase().split(/\s+/);
                if (extra) return rt.notify("ignoreHelp");
                return controls.editIgnore(scope, id, command === "ignore");
            }
            if (!channel) return rt.notify("noChannel");
            if (input === "toggle") return controls.toggle("channel", channel, "incoming");
            if (input === "lang") return controls.languages("channel", channel);
            if (!ctx.channelId) return rt.notify("noChannel");
            if (input === "send" || input === "preview") return rt.notify("nothing");
            intercept(channel, { content: input.replace(/^(?:send|preview)\s+/i, "") }, "command");
        }
    }));
}
