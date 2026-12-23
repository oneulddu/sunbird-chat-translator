import { Cache, identity } from "../core/cache.ts";
import { failure, label, localeOf, type Label } from "../core/i18n.ts";
import type { Locale } from "../core/languages.ts";
import { Queue, Scheduler, type Ticket } from "../core/queue.ts";
import { translate, type Http, type Translation, type Provider } from "../core/providers.ts";
import { displayable, ignored, resolve, type Overrides, type Preferences, type Scope, type prepare } from "../core/text.ts";
import { settings, type Panel, type SettingKey } from "./settings.ts";
import { Recovery } from "./recovery.ts";

export const http: Http = (url, init) => init === undefined ? phoenix.fetch(url) : phoenix.fetch(url, init);
http.warn = message => phoenix.log.warn(message);
const firstAccountRetryMs = 250;
const maxAccountRetryMs = 8000;
export const messagesFilter = { pathPrefix: "/channels/", pathSuffix: "/messages" };
export const channelOf = (path: string) => /^\/channels\/(\d+)\/messages(?:\?|$)/.exec(path)?.[1];
export function on<E extends keyof Phoenix.GatewayPayloads>(event: E, run: (data: Phoenix.GatewayPayloads[E]) => void) {
    const signal = phoenix.gateway[event] as Phoenix.Sig<Phoenix.GatewayPayloads[E]> | undefined;
    if (signal) phoenix.on(signal, run);
}

export class Runtime {
    readonly mobile = phoenix.platform === "ios" || phoenix.platform === "android";
    readonly scheduler = new Scheduler(ms => phoenix.sleep(ms));
    readonly queue = new Queue<Translation, string>(this.scheduler);
    readonly cache = new Cache(phoenix.storage, this.scheduler, Date.now, () => phoenix.log.warn(this.t("storageError")));
    readonly recovery = new Recovery(this.scheduler, () => phoenix.log.warn(this.t("storageError")));
    readonly once = new Set<string>();
    readonly handles: (() => void)[] = [];
    readonly guilds = new Map<string, string | undefined>();
    private guildLookups = new Map<string, Promise<boolean>>();
    private guildRules = false;
    private incomingOverride = false;
    private guildOutgoing = false;
    account = "";
    active = "";
    activeEpoch = 0;
    channelEpoch = 0;
    private viewResolution?: (channel: string) => void;
    generation = 0;
    disposed = false;
    locale: Locale = "en";
    overrides: Overrides = {};
    private overridesLoaded = false;
    private userLocale?: string;
    private accountProbe?: symbol;
    private retryAccount?: () => void;
    private retryDelayMs = firstAccountRetryMs;
    private schema = this.define("google");
    private reset: (() => void)[] = [];
    private relabel = new Set<() => void>();
    private uiRefresh = () => {};
    redrawOriginals = () => {};
    private panel: (key: Panel) => void = () => {};

    get config() { return this.schema.values; }
    get controls() { return this.schema.controls; }
    setSetting(key: SettingKey, value: string | boolean) {
        const { hidden, write, service } = this.schema;
        try {
            write(key, value);
        } finally {
            if (hidden.has(key)) this.schema = this.define(service);
        }
        if (key === "showOriginal") this.redrawOriginals();
        else this.configure();
    }
    get rules() {
        const { limit, values: { skipBots, skipOwn, skipCode, skipSame, skipTranslated } } = this.schema;
        const confidence = Number(this.config.confidence);
        return { skipBots, skipOwn, skipCode, skipSame, skipTranslated, maxChars: limit("maxChars"), maxLines: limit("maxLines"),
            confidence: Number.isFinite(confidence) && confidence >= 0 && confidence <= 1 ? confidence : 0 };
    }
    get collapseAt() { return this.schema.limit("collapseAt"); }
    exportConfig() { return this.schema.exportConfig(); }
    t = (key: Label) => label(this.locale, key);
    error(error: unknown) { return failure(this.locale, error); }
    notify(key: Label) { phoenix.ui.toast(this.t(key)); }
    valid(epoch: number) { return !this.disposed && epoch === this.generation; }
    onReset(callback: () => void) { this.reset.push(callback); }
    localized(register: () => () => void) {
        let remove = register();
        this.relabel.add(() => { remove(); remove = register(); });
        this.handles.push(() => remove());
    }
    private define(service: Provider["service"], previous?: Preferences) {
        const afterChange = (apply: () => void) => () => {
            void Promise.resolve().then(() => {
                if (!this.disposed) apply();
            });
        };
        return settings(this.locale, service, this.mobile, afterChange(() => this.configure()),
            afterChange(() => this.redrawOriginals()), key => this.panel(key), previous);
    }

    start(panel: (key: Panel) => void, refresh: () => void) {
        this.panel = panel;
        this.uiRefresh = refresh;
        this.configure(true);
        on("ready", event => {
            if (this.mobile || this.account === event.user.id) this.identify(event.user);
            else if (!this.account) void this.ensureAccount();
        });
        on("userUpdate", user => {
            if (user.id === this.account) this.identify(user);
        });
        on("guildCreate", guild => {
            for (const channel of guild.channels ?? []) this.recordGuild(channel.id, guild.id);
        });
        if (!this.mobile) phoenix.onAccountSwitch?.(id => {
            this.cancelDiscovery();
            this.identify({ id });
            void this.ensureAccount(true);
        });
        void this.ensureAccount();
        phoenix.onUnload(() => {
            this.disposed = true;
            this.cancelDiscovery();
            this.viewResolution = undefined;
            this.queue.dispose();
            for (const clear of this.reset) clear();
            this.once.clear();
            this.guilds.clear();
            this.guildLookups.clear();
            this.overrides = {};
            this.scheduler.dispose();
            this.relabel.clear();
            for (const remove of this.handles.splice(0).reverse()) remove();
            this.cache.configure("");
        });
    }

    private cancelDiscovery() {
        this.accountProbe = undefined;
        this.retryAccount?.();
        this.retryAccount = undefined;
        this.retryDelayMs = firstAccountRetryMs;
    }

    async ensureAccount(refresh = false) {
        if (this.disposed || this.accountProbe || (this.account && !refresh)) return;
        this.retryAccount?.();
        this.retryAccount = undefined;
        const probe = this.accountProbe = Symbol();
        let user: Phoenix.CurrentUser | null;
        try {
            user = await phoenix.discord.me();
        } catch {
            if (this.accountProbe === probe && this.retryDelayMs === firstAccountRetryMs)
                phoenix.log.warn(this.t("noAccount"));
            user = null;
        }
        if (this.disposed || this.accountProbe !== probe) return;
        this.accountProbe = undefined;
        if (user && (!this.account || user.id === this.account)) this.identify(user);
        if (this.account) return;
        // READY precedes the foreground cache update, so a probe there can still return null.
        this.retryAccount = this.scheduler.after(this.retryDelayMs, () => void this.ensureAccount());
        this.retryDelayMs = Math.min(maxAccountRetryMs, this.retryDelayMs * 2);
    }

    private identify(user: { id: string; locale?: string }) {
        if (!user.id || this.disposed) return;
        const changed = user.id !== this.account;
        if (changed) {
            this.cancelDiscovery();
            if (this.account) {
                this.guilds.clear();
                if (this.active) this.channelEpoch++;
                this.active = "";
                this.activeEpoch++;
            }
            this.once.clear();
            this.userLocale = user.locale;
        } else if (user.locale) this.userLocale = user.locale;
        if (changed || localeOf(this.config.locale, this.userLocale) !== this.locale) this.configure(false, user.id);
    }

    private configure(initial = false, account = this.account) {
        this.invalidate(account);
        const locale = localeOf(this.config.locale, this.userLocale);
        const changed = locale !== this.locale;
        this.locale = locale;
        const switching = this.schema.service !== this.config.service;
        if (changed || switching || this.schema.needsRefresh())
            this.schema = this.define(this.config.service, switching && !initial ? this.config : undefined);
        if (changed) for (const relabel of this.relabel) relabel();
        const { limit } = this.schema;
        this.cache.configure(this.account, limit("maxEntries"), limit("ttlDays"));
        this.queue.setConcurrency(Math.max(1, Math.floor(limit("concurrency"))));
        this.uiRefresh();
    }

    invalidate(account = this.account) {
        this.generation++;
        this.viewResolution = undefined;
        this.queue.invalidate();
        this.guildLookups.clear();
        if (account !== this.account) {
            this.loadOverrides(account);
            this.recovery.load();
            this.account = account;
        }
        for (const clear of this.reset) clear();
    }

    private applyOverrides(overrides: Overrides) {
        this.overrides = overrides;
        this.guildRules = Object.keys(this.overrides).some(key => key.startsWith("guild:"));
        this.incomingOverride = Object.entries(this.overrides).some(([key, rule]) =>
            (key.startsWith("channel:") || key.startsWith("guild:")) && rule.incoming === true);
        this.guildOutgoing = Object.entries(this.overrides).some(([key, rule]) =>
            key.startsWith("guild:") && rule.outgoing === true);
    }

    observeUser(currentUserId: string | null) {
        if (currentUserId && this.mobile) this.identify({ id: currentUserId });
        if (!this.account) void this.ensureAccount();
    }

    context(ctx: Pick<Phoenix.UiContext, "channelId" | "currentUserId">) {
        this.observeUser(ctx.currentUserId);
        this.track(ctx.channelId || this.active);
        return this.active;
    }

    get viewPending() { return this.viewResolution !== undefined; }

    reserveView(resolve: (channel: string) => void) {
        this.viewResolution = resolve;
        this.changeView("");
        return this.activeEpoch;
    }

    track(channel: string) {
        const resolve = this.viewResolution;
        this.viewResolution = undefined;
        this.changeView(channel);
        resolve?.(channel);
    }

    private changeView(channel: string) {
        this.activeEpoch++;
        if (this.active !== channel) {
            this.channelEpoch++;
            this.active = channel;
            this.uiRefresh();
        }
    }

    recordGuild(channel: string, guild?: string) {
        const changed = this.guilds.get(channel) !== guild;
        this.guilds.set(channel, guild);
        if (changed && channel === this.active) this.uiRefresh();
    }
    get mayReceive() { return this.overridesLoaded && (this.config.incoming || this.incomingOverride); }
    maySend(channel: string) {
        if (!this.overridesLoaded) return false;
        if (!this.needsGuild(channel)) return this.preferences(channel).outgoing && !this.ignored(channel);
        const rule = this.overrides[`channel:${channel}`];
        return !rule?.ignored && (rule?.outgoing ?? (this.config.outgoing || this.guildOutgoing));
    }
    needsGuild(channel: string) { return this.guildRules && !this.guilds.has(channel); }
    resolveGuild(channel: string) {
        const pending = this.guildLookups.get(channel);
        if (pending) return pending;
        const epoch = this.generation;
        // Phoenix keys channels by padded guild:channel; a zero guild is a DM.
        const task = phoenix.stores.sql<{ k: string }>(
            "SELECT k FROM channels WHERE k LIKE ? LIMIT 1", "%:" + channel.padStart(20, "0")
        ).then(rows => {
            if (!this.valid(epoch)) return false;
            if (this.guilds.has(channel)) return true;
            const key = rows[0]?.k;
            if (!key || !/^\d+:\d+$/.test(key)) return false;
            this.recordGuild(channel, key.split(":")[0].replace(/^0+/, "") || undefined);
            return true;
        }, () => {
            if (this.valid(epoch)) phoenix.log.warn(this.t("noGuild"));
            return false;
        }).finally(() => { if (this.valid(epoch)) this.guildLookups.delete(channel); });
        this.guildLookups.set(channel, task);
        return task;
    }
    autoReceive(channel: string) {
        if (!this.overridesLoaded) return false;
        const guild = this.guilds.get(channel);
        return this.overrides[`channel:${channel}`]?.incoming
            ?? (guild ? this.overrides[`guild:${guild}`]?.incoming : undefined)
            ?? (this.config.incoming && this.active === channel);
    }

    private overrideKey(account: string) { return `ct:overrides:${account}`; }
    private loadOverrides(account: string) {
        let overrides: Overrides = {};
        try {
            overrides = phoenix.storage.get<Overrides>(this.overrideKey(account)) ?? {};
            this.overridesLoaded = true;
        } catch {
            this.overridesLoaded = false;
            phoenix.log.warn(this.t("storageError"));
        }
        this.applyOverrides(overrides);
    }
    get overridesReady() { return !!this.account && this.overridesLoaded; }
    ensureOverrides() {
        if (!this.account) {
            this.notify("noAccount");
            return false;
        }
        if (!this.overridesLoaded) {
            this.loadOverrides(this.account);
            if (this.overridesLoaded) this.uiRefresh();
            else this.notify("storageError");
        }
        return this.overridesLoaded;
    }
    set(scope: Scope, id: string, update: Overrides[string]) {
        if (!this.ensureOverrides()) return false;
        const key = `${scope}:${id}`;
        const next = { ...this.overrides, [key]: { ...this.overrides[key], ...update } };
        for (const field of Object.keys(next[key]) as (keyof Overrides[string])[]) {
            if (next[key][field] === undefined) delete next[key][field];
        }
        if (!Object.keys(next[key]).length) delete next[key];
        return this.saveOverrides(next);
    }
    clearIgnores() {
        if (!this.ensureOverrides()) return;
        const next: Overrides = {};
        for (const [key, { ignored, ...prefs }] of Object.entries(this.overrides)) {
            if (Object.keys(prefs).length) next[key] = prefs;
        }
        this.saveOverrides(next);
    }
    private saveOverrides(next: Overrides) {
        try {
            phoenix.storage.set(this.overrideKey(this.account), next);
        } catch {
            this.notify("storageError");
            return false;
        }
        this.applyOverrides(next);
        this.invalidate();
        this.uiRefresh();
        return true;
    }
    preferences(channel: string, guild = this.guilds.get(channel)): Preferences {
        const { incoming, outgoing, inFrom, inTo, outFrom, outTo } = this.config;
        return resolve({ incoming, outgoing, inFrom, inTo, outFrom, outTo }, this.overrides, channel, guild);
    }
    ignored(channel: string, user?: string) { return ignored(this.overrides, channel, this.guilds.get(channel), user); }
    refresh() { this.uiRefresh(); }

    request(channel: string, text: string, masked: ReturnType<typeof prepare>, from: string, to: string,
        interactive: boolean, refresh = false): Ticket<Translation> {
        const { service, deepKey, azureKey, region, endpoint, fallback } = this.config;
        const provider = { service, deepKey, azureKey, region, endpoint, fallback };
        const id = identity(provider, this.account, channel, from, to, text);
        const hit = !refresh && this.cache.get(id);
        if (hit) return { promise: Promise.resolve(hit), cancel() {} };
        return this.queue.request(id.key, interactive ? "interactive" : "background", async (active, context) => {
            const result = await translate(http, provider, masked.body, from, to, active, context);
            result.text = masked.restore(result.text);
            if (active()) {
                if (service !== result.service) this.notify("fallbackUsed");
                if (displayable(result, text, to, this.rules, interactive)) this.cache.put(id, result, provider);
            }
            return result;
        });
    }
}
