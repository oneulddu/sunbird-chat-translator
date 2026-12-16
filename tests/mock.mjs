import { readFileSync } from "node:fs";
import { clock } from "./clock.mjs";

export const source = readFileSync(new URL("../dist/chatTranslator.js", import.meta.url), "utf8");
export const drain = () => new Promise(resolve => setImmediate(resolve));

export function mock(platform, preset = {}, { richPage = true } = {}) {
    const time = clock();
    const hooks = {}, actions = [], draws = [], sheets = [], answers = [], posts = [], copies = [];
    const stored = { incoming: true, outgoing: true, preview: false, ...preset };
    let foreground = "100";
    const channels = new Map(), queries = [];
    const guilds = new Map(), users = new Map(), channelNames = new Map(), updates = [], shortcuts = [];
    const disk = new Map(), stores = new Map(), notices = [], logs = [], requests = [];
    const pendingUpdates = [];
    function store(account = foreground) {
        if (!stores.has(account)) stores.set(account, new Map());
        return stores.get(account);
    }
    const messageKey = id => "%:" + id.padStart(20, "0");
    function cacheMessage(raw, account) {
        store(account).set(messageKey(raw.id), raw);
    }
    function cached(id) {
        return store().get(messageKey(id));
    }
    function deliverUpdates() {
        for (const { raw, expires } of pendingUpdates.splice(0)) {
            if (time.now() >= expires) continue;
            const key = messageKey(raw.id);
            for (const sql of stores.values()) if (sql.has(key)) sql.set(key, raw);
        }
    }
    let removed = 0, reentered = 0;
    function handle() {
        const remove = () => { removed++; };
        remove.update = id => draws.push(id);
        return remove;
    }
    function register(name) {
        return (...args) => {
            hooks[name] = args.at(-1);
            return handle();
        };
    }
    function message(id, content, channel = "10") {
        return { id, channel_id: channel, guild_id: "11", content, author: { id: "200" } };
    }
    function fullMessage(id = "1", content = "Hello", channel = "10") {
        return {
            ...message(id, content, channel), timestamp: "2026-01-01T00:00:00Z", edited_timestamp: null,
            author: { id: "200", username: "guest" }, mentions: [], mention_roles: [],
            attachments: [], embeds: [], components: [], flags: 0, type: 0,
            pinned: false, tts: false, mention_everyone: false
        };
    }
    function send(body, channel = "10") {
        return hooks.request({ path: `/channels/${channel}/messages`, json: () => body });
    }
    async function deliver(body, channel) {
        const result = send(body, channel);
        const decision = platform === "ios" ? result : await result;
        if (decision !== false) posts.push(decision?.body ?? body);
        return decision;
    }
    function view(channel, messages = []) {
        return hooks.response({ path: `/channels/${channel}/messages`, status: 200, json: () => messages });
    }
    function change(key, value) {
        stored[key] = value;
        hooks.schema[key].onChange?.(hooks.settings[key]);
    }
    function choose(sheet) {
        sheets.push(sheet);
        return Promise.resolve(answers.shift() ?? -1);
    }
    function hostSecrets() {
        return Object.keys(hooks.schema).filter(key => hooks.schema[key].type === "secret" && stored[key]);
    }
    const api = {
        platform, sleep: time.sleep,
        gateway: Object.fromEntries(["messageCreate", "messageUpdate", "messageDelete", "messageDeleteBulk", "guildCreate", "ready", "userUpdate"].map(key => [key, key])),
        on: (name, listener) => { hooks[name] = listener; },
        onAccountSwitch: platform === "ios" ? undefined : callback => {
            hooks.switch = id => { foreground = id; callback(id); };
        },
        onUnload: register("unload"),
        storage: {
            get: key => disk.get(key), set: (key, value) => disk.set(key, JSON.parse(JSON.stringify(value))),
            keys: () => [...disk.keys()], delete: key => disk.delete(key)
        },
        stores: { async sql(query, pattern) {
            queries.push([query, pattern]);
            const table = /FROM (guilds|channels|users)/.exec(query)?.[1];
            if (table && query.includes("CAST(v AS TEXT)")) {
                const value = { guilds, channels: channelNames, users }[table].get(pattern);
                return value ? [{ v: JSON.stringify(value) }] : [];
            }
            if (/FROM channels/.test(query)) {
                const channel = pattern.slice(2).replace(/^0+/, "");
                if (!channels.has(channel) || !/^%:\d{20}$/.test(pattern)) return [];
                return [{ k: `${channels.get(channel).padStart(20, "0")}:${pattern.slice(2)}` }];
            }
            const sql = store();
            return sql.has(pattern) ? [{ v: JSON.stringify(sql.get(pattern)) }] : [];
        } },
        settings: {
            define(schema) {
                hooks.schema = schema;
                const values = {};
                for (const [name, spec] of Object.entries(schema)) {
                    if (["notice", "button"].includes(spec.type)) continue;
                    const valid = value => spec.type === "select" ? spec.options.some(option => option.value === value)
                        : typeof value === (spec.type === "switch" ? "boolean" : spec.type === "number" ? "number" : "string");
                    Object.defineProperty(values, name, {
                        enumerable: true,
                        get: () => !hooks.schema[name] ? undefined : valid(stored[name]) ? stored[name] : spec.default ?? spec.options?.[0].value,
                        set: ["switch", "select"].includes(spec.type) ? value => {
                            if (!valid(value)) throw TypeError(`Invalid choice for ${name}`);
                            stored[name] = value;
                        } : undefined
                    });
                }
                hooks.settings = values;
                return values;
            }
        },
        log: { warn: (...args) => logs.push(args) },
        ui: {
            addHeaderButton: register("header"),
            addComposerButton: register("composer"),
            addMessageAccessory: register("accessory"),
            addMessageAction(action) { actions.push(action); return handle(); },
            addShortcut(spec) {
                shortcuts.push(spec);
                return () => shortcuts.splice(shortcuts.indexOf(spec), 1);
            },
            choose, showSheet: choose,
            ...(platform === "macos" && richPage ? { showFloatingPanel() {} } : {}),
            openPage(page) {
                if (platform !== "macos" || typeof api.ui.showFloatingPanel !== "function") {
                    for (const { type } of page.sections)
                        if (!["text", "code", "buttons"].includes(type)) throw Error(`Unsupported page section: ${type}`);
                }
                const opened = hooks.page = { ...page, closed: false };
                return { close() { opened.closed = true; } };
            },
            copy: text => copies.push(text), toast: text => notices.push(text)
        },
        messages: { onSend: register("send"), updateLocal(message) {
            const raw = JSON.parse(JSON.stringify(message));
            updates.push(raw);
            pendingUpdates.push({ raw, expires: time.now() + 60000 });
            return true;
        } },
        commands: { register: register("command") },
        discord: {
            me: async () => ({ id: foreground, locale: "en-US" }),
            onRequest: register("request"), onResponse: register("response"),
            async post(path, body) {
                reentered++;
                if (hooks.request({ path, json: () => body }) !== undefined) throw Error("blocked re-entry");
                posts.push(body);
                return { ok: true };
            }
        },
        fetch(url, init) {
            if (arguments.length > 1 && (init === null || typeof init !== "object"))
                throw new TypeError("expected object");
            requests.push(url);
            const text = decodeURIComponent(url.split("&q=")[1]);
            const trans = text.replaceAll("Hello", "안녕").replaceAll("Goodbye", "잘 가");
            return Promise.resolve({ ok: true, status: 200, json: () => ({ src: "en", sentences: [{ trans }] }) });
        }
    };
    return { api, hooks, actions, draws, sheets, answers, posts, copies, disk, get sql() { return store(); }, channels, queries, notices, logs, requests, time,
        fullMessage, cacheMessage, cached, deliverUpdates,
        guilds, users, channelNames, updates, shortcuts,
        message, send, deliver, view, change, hostSecrets, get values() { return hooks.settings; },
        render: id => hooks.accessory.render({ messageId: id, channelId: null, currentUserId: null }),
        removed: () => removed, reentered: () => reentered };
}

export function launch(host) {
    new Function("phoenix", "Date", source)(host.api, class extends Date {
        static now() { return host.time.now(); }
    });
}

export async function start(platform = "macos", settings, capabilities) {
    const host = mock(platform, settings, capabilities);
    launch(host);
    await drain();
    return host;
}
