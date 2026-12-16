import { languageName } from "../core/languages.ts";
import { redact, type Translation } from "../core/providers.ts";
import { type Ticket } from "../core/queue.ts";
import { acceptAuthor, displayable, fence, lowConfidence, prepare, skipReason } from "../core/text.ts";
import type { Controls } from "./controls.ts";
import { channelOf, messagesFilter, on, type Runtime } from "./runtime.ts";

type Message = Phoenix.Message & { guild_id?: string };
interface Row {
    raw: Message;
    author: Phoenix.User;
    replaced?: string;
    replacing?: boolean;
    collapsed?: boolean;
    reason?: string;
    ticket?: Ticket<Translation>;
    cancelEdit?: () => void;
    result?: Translation;
    target?: string;
    shown: boolean;
    expanded: boolean;
    attempted: boolean;
}
const historyLimit = 32;
const retainedMessages = 1500;
const editDelayMs = 350;

function mobileText(text: string) {
    let visible = "";
    let hidden = false;
    let block = "";
    for (const line of text.split(/\r\n?|\n/)) {
        const match = fence.exec(line);
        if (block && !hidden) {
            if (match && match[1].startsWith(block) && !match[2].trim()) block = "";
            else visible += line + "\n";
            continue;
        }
        if (!hidden && match && !match[2].includes(match[1])) {
            block = match[1];
            continue;
        }
        let start = 0;
        for (const token of line.matchAll(/\\.|(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)|`{3,}|~{3,}|\|\|/g)) {
            const part = token[0];
            if (block) {
                if (part.startsWith(block)) block = "";
            } else if (part === "||") {
                if (!hidden) visible += line.slice(start, token.index) + "▰▰▰";
                else start = token.index + part.length;
                hidden = !hidden;
            } else if (hidden && !token[1] && (match?.[1] === part || line.slice(0, token.index).endsWith("||")) &&
                (part.startsWith("```") || part.startsWith("~~~"))) {
                block = part;
            }
        }
        if (!hidden) visible += line.slice(start) + "\n";
    }
    return visible.replace(/<a?:([\w~]+):\d+>/g, ":$1:")
        .replace(/<(\/[^:>]+):\d+>/g, "$1")
        .replace(/<(@[!&]?|#)(\d+)>/g, "$1$2")
        .replace(/^(?:>+ |-# |#{1,3} )+/gm, "")
        .replace(/(\*\*?|\b__?|~~|`+)(.+?)\1/g, "$2").trimEnd();
}

function format(text: string, quoted: boolean, limit: number) {
    const collapsed = limit > 0 && text.length > limit;
    if (collapsed) {
        let end = limit;
        if (text[end - 1] === "|" && text[end] === "|") end--;
        for (const token of text.matchAll(/\\.|(`+)[^\r\n]*?\1/g)) {
            if (token.index >= end) break;
            if (token.index + token[0].length > end) end = token.index;
        }
        text = text.slice(0, end).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
    }
    let block = "";
    let spoiler = false;
    let hiddenFence = "";
    let pending = "";
    const lines = text.split(/\r\n?|\n/).flatMap((line, index, source) => {
        const match = spoiler ? null : fence.exec(line);
        if (block) {
            if (match && match[1].startsWith(block) && !match[2].trim()) block = "";
            return line;
        }
        if (match && !match[2].includes(match[1])) {
            block = match[1];
            return line;
        }
        // Sunbird parses fenced blocks before line-local spoilers.
        if (!hiddenFence && spoiler) pending = "||";
        for (const part of line.split(/(`{3,})/)) {
            if (hiddenFence) {
                if (part.startsWith(hiddenFence)) hiddenFence = "";
                continue;
            }
            if (spoiler && part.startsWith("```")) {
                hiddenFence = part;
                pending += "▰▰▰";
                continue;
            }
            for (const token of part.matchAll(/\\.|(`+).*?\1|\|\|/g)) {
                if (token[0] === "||") spoiler = !spoiler;
            }
            pending += part;
        }
        if (hiddenFence && index < source.length - 1) return [];
        const content = pending + (spoiler ? "||" : "");
        pending = "";
        return (quoted ? "> " : "") + (content === "||||" ? "" : content);
    });
    if (block) lines.push(block);
    if (collapsed && fence.test(lines.at(-1) ?? "")) lines.push("");
    return lines.join("\n") + (collapsed ? "…" : "");
}

export function incoming(rt: Runtime, controls: Controls) {
    const { t, recovery } = rt;
    const rows = new Map<string, Row>();
    const lookups = new Map<string, Promise<Row | undefined>>();
    const held = new Set<Row>();
    const deleted = new Set<string>();
    const redraw = (id: string) => accessory.update?.(id);
    const collapsible = (text: string) => rt.collapseAt > 0 && text.length > rt.collapseAt;
    const accessoryText = (text: string) => rt.mobile ? mobileText(text) : text;
    const showsOriginal = (row: Row) => row.replaced !== undefined && row.shown && rt.config.showOriginal &&
        rt.config.replaceMessageContent && rt.config.display !== "compact" && rt.config.display !== "dual";

    function complete(raw: Message) {
        return typeof raw.id === "string" && !!raw.id && typeof raw.channel_id === "string" && !!raw.channel_id &&
            typeof raw.content === "string" && typeof raw.timestamp === "string" && !!raw.timestamp &&
            (raw.edited_timestamp == null || typeof raw.edited_timestamp === "string") &&
            typeof raw.author === "object" && !Array.isArray(raw.author) &&
            typeof raw.author?.id === "string" && !!raw.author.id && typeof raw.author.username === "string" && !!raw.author.username &&
            [raw.tts, raw.mention_everyone, raw.pinned].every(value => value === undefined || typeof value === "boolean") &&
            [raw.type, raw.flags].every(value => value === undefined || Number.isFinite(value)) &&
            [raw.mentions, raw.mention_roles, raw.attachments, raw.embeds, raw.components]
                .every(value => value === undefined || Array.isArray(value));
    }
    function local(raw: Message) {
        if (!complete(raw) || !phoenix.messages?.updateLocal) return false;
        try {
            return phoenix.messages.updateLocal({
                ...raw, edited_timestamp: raw.edited_timestamp ?? null,
                tts: raw.tts ?? false, mention_everyone: raw.mention_everyone ?? false, pinned: raw.pinned ?? false,
                type: raw.type ?? 0, flags: raw.flags ?? 0, mentions: raw.mentions ?? [], mention_roles: raw.mention_roles ?? [],
                attachments: raw.attachments ?? [], embeds: raw.embeds ?? [], components: raw.components ?? []
            });
        } catch {
            phoenix.log.warn(t("localError"));
        }
        return false;
    }
    function restore(row: Row) {
        if (row.replaced === undefined) return true;
        if (!local(row.raw)) return false;
        row.replaced = undefined;
        row.replacing = false;
        return true;
    }
    function present(row: Row) {
        const { raw, result } = row;
        const { replaceMessageContent, display } = rt.config;
        if (row.shown && result && replaceMessageContent && display !== "dual" && recovery.ready && complete(raw)) {
            const displayed = format(result.text, false, row.expanded ? 0 : rt.collapseAt);
            const entry = { original: raw.content, editedTimestamp: raw.edited_timestamp ?? null, translated: result.text,
                displayed, detected: result.detected, target: row.target! };
            if (Object.values(entry).every(value => typeof value !== "string" || redact(value, rt.config) === value)
                && local({ ...raw, content: displayed })) {
                row.replaced = displayed;
                row.replacing = true;
                row.collapsed = !row.expanded && collapsible(result.text);
                recovery.put(raw.id, entry);
                redraw(raw.id);
                return;
            }
        }
        if (!restore(row)) {
            row.shown = true;
            rt.notify("localError");
        }
        recovery.flush();
        redraw(raw.id);
    }

    function drop(id: string) {
        const row = rows.get(id);
        if (row) held.delete(row);
        row?.ticket?.cancel();
        row?.cancelEdit?.();
        rows.delete(id);
        lookups.delete(id);
    }
    function remove(id: string) {
        drop(id);
        recovery.forget(id);
        deleted.add(id);
        if (deleted.size > retainedMessages) deleted.delete(deleted.values().next().value!);
        redraw(id);
    }

    async function run(row: Row, manual: boolean, refresh = false, visibleOnly = false) {
        const { id, content, channel_id: channel } = row.raw;
        const epoch = rt.generation;
        if (!rt.account || !manual && (!rt.mayReceive || row.attempted || row.cancelEdit || !acceptAuthor(rt.rules, rt.account, row.author))) return;
        if (rt.needsGuild(channel)) {
            const resolved = await rt.resolveGuild(channel);
            if (!rt.valid(epoch) || rows.get(id) !== row || !manual && (row.attempted || !resolved)) return;
        }
        if (!manual && ((visibleOnly && rt.active !== channel) || !rt.autoReceive(channel) || rt.ignored(channel, row.author?.id))) return;
        const { inFrom, inTo } = rt.preferences(channel);
        row.attempted = true;
        function explain(reason: string) {
            if (!rt.config.showFailureReasons) return;
            row.reason = reason;
            redraw(id);
        }
        const masked = prepare(content);
        const skip = skipReason(content, masked, inTo, rt.rules, manual);
        if (skip) {
            if (manual) rt.notify("nothing");
            else if (skip !== "nothing") explain(t(skip));
            return;
        }
        row.cancelEdit?.();
        let ticket: Ticket<Translation> | undefined;
        try {
            ticket = rt.request(channel, content, masked, inFrom, inTo, manual, refresh);
            row.ticket?.cancel();
            row.ticket = ticket;
            const result = await ticket.promise;
            if (!rt.valid(epoch) || rows.get(id) !== row || row.ticket !== ticket) return;
            if (!displayable(result, content, inTo, rt.rules, manual)) {
                if (lowConfidence(result, rt.rules)) explain(t("lowConfidence"));
                return;
            }
            row.reason = undefined;
            row.result = result;
            row.target = inTo;
            row.shown = manual || rt.config.display !== "toggle";
            present(row);
        } catch (error) {
            if (rt.valid(epoch) && rows.get(id) === row && (!ticket || ticket === row.ticket)) {
                if (manual) phoenix.ui.toast(rt.error(error));
                else explain(rt.error(error));
            }
        } finally {
            if (row.ticket === ticket) row.ticket = undefined;
        }
    }

    function remember(message: Message, mode: "history" | "edit" | "live" | "lookup") {
        const { id, channel_id: channel, guild_id: guild, content } = message;
        if (!id || !channel || typeof content !== "string" || deleted.has(id)) return;
        if (guild) rt.recordGuild(channel, guild);
        const old = rows.get(id);
        const previous = old?.raw.edited_timestamp ?? null;
        const edited = message.edited_timestamp ?? null;
        const revisionChanged = edited !== previous;
        if (old && revisionChanged && previous && (!edited || Date.parse(edited) < Date.parse(previous))) return old;
        // A desktop restore can land in one signed-in store but expire in another.
        const recovered = recovery.observe(message, mode !== "lookup", rt.mobile && !old?.replacing);
        if (old && !revisionChanged && (mode === "lookup" || content === old.raw.content || content === old.replaced || recovered)) {
            if (content === old.replaced) old.replacing = false;
            if (content === old.raw.content && !old.replacing && !recovered) old.replaced = undefined;
            const upgrade = !complete(old.raw) && complete(message);
            if (content === old.raw.content && (mode !== "lookup" || upgrade)) {
                old.raw = complete(message) ? message : { ...old.raw, ...message };
                old.author = old.raw.author ?? old.author;
                if (old.shown && complete(message) && (old.replaced !== undefined || upgrade)) present(old);
            }
            if (mode === "history") void run(old, false, false, true);
            return old;
        }
        drop(id);
        const row: Row = {
            raw: recovered ? { ...message, content: recovered.original } : message,
            author: message.author ?? old?.author,
            attempted: false, expanded: false, shown: false
        };
        rows.set(id, row);
        if (rows.size > retainedMessages) {
            const first = rows.values().next().value!;
            restore(first);
            drop(first.raw.id);
        }
        if (recovered) {
            row.attempted = true;
            row.replaced = content;
            row.result = { text: recovered.translated, detected: recovered.detected ?? "auto", service: rt.config.service };
            row.target = recovered.target ?? rt.preferences(channel).inTo;
            row.collapsed = content !== recovered.translated && content !== format(recovered.translated, false, 0);
            row.expanded = !row.collapsed && collapsible(recovered.translated);
            row.shown = rt.config.display !== "toggle";
            if (!row.shown || !rt.config.replaceMessageContent || rt.config.display === "dual") present(row);
            else redraw(id);
            return row;
        }
        if (mode === "edit") row.cancelEdit = rt.scheduler.after(editDelayMs, () => {
            row.cancelEdit = undefined;
            void run(row, false);
        });
        else if (mode !== "lookup") void run(row, false, false, mode === "history");
        if (old?.result || old?.reason) redraw(id);
        return row;
    }

    function lookup(ctx: Phoenix.MessageContext) {
        const id = ctx.messageId;
        const known = rows.get(id);
        if (deleted.has(id)) return Promise.resolve(undefined);
        if (ctx.message?.id === id) return Promise.resolve(remember(ctx.message, "lookup"));
        if (known) return Promise.resolve(known);
        const existing = lookups.get(id);
        if (existing) return existing;
        const epoch = rt.generation;
        const task: Promise<Row | undefined> = phoenix.stores.sql<{ v: string }>(
            "SELECT CAST(v AS TEXT) AS v FROM messages WHERE k LIKE ? LIMIT 1", "%:" + id.padStart(20, "0")
        ).then(data => {
            if (!rt.valid(epoch) || !data.length || lookups.get(id) !== task) return;
            const message = JSON.parse(data[0].v) as Message;
            if (message.id === id) return remember(message, "lookup");
        }).catch(() => {
            if (rt.valid(epoch)) phoenix.log.warn(t("noMessage"));
            return undefined;
        }).finally(() => { if (lookups.get(id) === task) lookups.delete(id); });
        lookups.set(id, task);
        return task;
    }

    function releaseHeld(channel: string) {
        for (const row of held) {
            if (row.raw.channel_id === channel && rows.get(row.raw.id) === row) void run(row, false, false, true);
        }
        held.clear();
    }

    const accessory = phoenix.ui.addMessageAccessory({
        placement: "content", priority: 10,
        render(ctx) {
            if (rt.disposed) return;
            rt.observeUser(ctx.currentUserId);
            let row = rows.get(ctx.messageId);
            const channel = ctx.channelId || row?.raw.channel_id || ctx.message?.channel_id;
            if (channel) rt.track(channel);
            if (!row) {
                if (!rt.account || !rt.mayReceive && !recovery.has(ctx.messageId) || deleted.has(ctx.messageId)) return;
                const epoch = rt.generation;
                // Render order owns the view, even when multiple renders share one query.
                const view = channel ? undefined : rt.reserveView(releaseHeld);
                void lookup(ctx).then(found => {
                    if (!rt.valid(epoch)) return;
                    const current = found && rows.get(ctx.messageId) === found ? found : undefined;
                    if (rt.viewPending) {
                        if (current) held.add(current);
                        if (view === rt.activeEpoch) rt.track(current?.raw.channel_id ?? "");
                    } else if (current && current.raw.channel_id === rt.active) {
                        void run(current, false, false, true);
                    }
                });
                return;
            }
            if (ctx.message?.id === ctx.messageId) row = remember(ctx.message, "lookup") ?? row;
            if (!row.attempted) void run(row, false, false, true);
            if (row.reason) return { markup: !rt.mobile, text: (rt.mobile ? "" : "-# ") + row.reason };
            if (!row.result || !row.shown) return;
            const { detected } = row.result;
            const { display, simpleMode } = rt.config;
            const pair = display === "compact" || simpleMode ? "" :
                `${languageName(detected, rt.locale)} → ${languageName(row.target!, rt.locale)}`;
            const original = showsOriginal(row);
            if (row.replaced !== undefined && !original) {
                if (!pair) return;
                return { text: `${rt.mobile ? "" : "-# "}${pair}${row.collapsed ? ` · ${t("folded")}` : ""}`, markup: !rt.mobile };
            }
            const text = accessoryText(original ? row.raw.content : row.result.text);
            const collapsed = !row.expanded && collapsible(text);
            const footer = original && simpleMode ? "" : collapsed || original && row.collapsed ? t("collapsed") : pair;
            const formatted = rt.mobile ? (collapsed ? text.slice(0, rt.collapseAt).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + "…" : text)
                .replace(/^/gm, "│ ") : format(text, true, row.expanded ? 0 : rt.collapseAt);
            return {
                text: formatted + (footer ? `\n${rt.mobile ? "" : "-# "}${footer}` : ""), markup: !rt.mobile,
                ...(!original && display === "translated" && !rt.mobile ? { textColor: 0x99787878 } : {})
            };
        }
    });
    rt.handles.push(accessory);
    rt.redrawOriginals = () => {
        for (const [id, row] of rows) if (row.replaced !== undefined && row.shown) redraw(id);
    };
    rt.onReset(() => {
        for (const [id, row] of rows) {
            restore(row);
            drop(id);
        }
        recovery.flush();
        lookups.clear();
        held.clear();
        deleted.clear();
        if (!rt.disposed) accessory.update?.();
    });

    on("messageCreate", message => { remember(message, "live"); });
    on("messageUpdate", message => {
        if (typeof message.content === "string") remember(message, "edit");
        else {
            const row = rows.get(message.id);
            if (!row) return;
            if (message.edited_timestamp && message.edited_timestamp !== row.raw.edited_timestamp) {
                if (row.raw.edited_timestamp && Date.parse(message.edited_timestamp) < Date.parse(row.raw.edited_timestamp)) return;
                drop(message.id);
                recovery.forget(message.id);
                redraw(message.id);
            } else row.raw = { ...row.raw, ...message, content: row.raw.content };
        }
    });
    on("messageDelete", event => remove(event.id));
    on("messageDeleteBulk", event => event.ids.forEach(remove));
    if (phoenix.discord.onResponse) rt.handles.push(phoenix.discord.onResponse({ method: "GET", ...messagesFilter }, response => {
        const channel = channelOf(response.path);
        if (!channel || response.status !== 200) return;
        if (!rt.mobile && !rt.account) void rt.ensureAccount();
        rt.track(channel);
        const epoch = rt.generation;
        const list = response.json<Message[]>();
        if (!Array.isArray(list)) return;
        const batch = list.slice(0, historyLimit);
        rt.scheduler.after(0, () => {
            if (rt.valid(epoch)) for (const message of batch) if (message?.channel_id === channel) remember(message, "history");
        });
    }));

    function action(key: "translate" | "copyTranslation" | "hide" | "showTranslation" | "menu", icon: string,
        visible: (row?: Row) => boolean, press: (row: Row) => void) {
        rt.localized(() => phoenix.ui.addMessageAction({
            label: t(key), icon,
            visible: ctx => visible(rows.get(ctx.messageId)),
            async onPress(ctx) {
                rt.context(ctx);
                const epoch = rt.generation;
                const view = rt.activeEpoch;
                const row = await lookup(ctx);
                if (!rt.valid(epoch)) return;
                if (!row || rows.get(ctx.messageId) !== row) return rt.notify("noMessage");
                if (!ctx.channelId && view === rt.activeEpoch) rt.track(row.raw.channel_id);
                press(row);
            }
        }));
    }
    action("translate", "res://ic_mana_language", row => !row?.result, row => void run(row, true));
    action("copyTranslation", "message.actions.copy", row => !!row?.shown, row => {
        if (!row.result) return;
        phoenix.ui.copy(row.result.text);
        rt.notify("copied");
    });
    function flip(row: Row) { row.shown = !row.shown; present(row); }
    action("hide", "res://ic_mana_eye_slash", row => !!row?.shown, flip);
    action("showTranslation", "res://ic_mana_eye", row => !!row?.result && !row.shown, flip);
    action("menu", "res://ic_mana_settings", () => true, row => {
        const { channel_id: channel, id } = row.raw;
        const guild = rt.guilds.get(channel);
        const longTranslation = row.result && (row.collapsed ||
            collapsible(row.replaced === undefined ? accessoryText(row.result.text) : row.result.text));
        const longOriginal = showsOriginal(row) && collapsible(accessoryText(row.raw.content));
        const options = [
            { label: t("retranslate"), icon: "res://ic_mana_refresh", run: () => void run(row, true, true) },
            ...(longTranslation || longOriginal ? [{
                label: t(row.expanded ? "collapse" : "expand"),
                icon: row.expanded ? "res://ic_mana_chevron_up" : "res://ic_mana_chevron_down",
                run() {
                    row.expanded = !row.expanded;
                    row.shown = true;
                    if (longTranslation) present(row);
                    else redraw(id);
                }
            }] : []),
            controls.toggleOption("channel", channel, "incoming", t("channelAuto")),
            { label: t("thisLanguages"), icon: "res://ic_mana_language", run: () => controls.languages("channel", channel) },
            controls.korean(channel),
            ...(row.author ? [controls.ignore("user", row.author.id)] : []),
            controls.ignore("channel", channel)
        ];
        if (guild) options.push(controls.ignore("guild", guild));
        void controls.choose(options, () => rows.get(id) === row);
    });
}
