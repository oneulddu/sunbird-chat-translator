import { googleCode, languageName, languageOptionCode, languageOptions, services } from "../core/languages.ts";
import { translate, usage, type Usage } from "../core/providers.ts";
import type { Scope } from "../core/text.ts";
import { http, type Runtime } from "./runtime.ts";
import type { Panel, SettingKey } from "./settings.ts";

type Target = "channel" | "guild";
type Direction = "incoming" | "outgoing";
type PageOrigin = { current(): boolean; refresh(): void; pending: number };
type Option = { label: string; icon?: string; danger?: boolean; run(origin?: PageOrigin): void };
const icon = "res://ic_mana_language";
const svg = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2 5h13M8 2v3m4 0c-1 6-5 10-10 12m3-9c1 3 4 6 7 7m0 7 5-13 5 13m-8-5h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const enabledTint = 0xff23a55a;
const oneShotTint = 0xfff0b232;
const scopes = ["guild", "channel", "user"] as const;
const validId = /^[1-9]\d{0,19}$/;

async function displayName(scope: Scope, id: string) {
    const table = { guild: "guilds", channel: "channels", user: "users" }[scope];
    const padded = id.padStart(20, "0");
    try {
        const [row] = await phoenix.stores.sql<{ v: string }>(
            `SELECT CAST(v AS TEXT) AS v FROM ${table} WHERE k = ? OR k = ? OR k LIKE ? LIMIT 1`, id, padded, "%:" + padded);
        if (!row) return id;
        const data = JSON.parse(row.v);
        const name = scope === "user" ? data.global_name || data.username : data.name;
        return typeof name === "string" && name.trim() ? `${name} · ${id}` : id;
    } catch {
        return id;
    }
}

export class Controls {
    private rt: Runtime;
    private get richPage() {
        return !this.rt.mobile && typeof phoenix.ui.showFloatingPanel === "function";
    }
    private header: Phoenix.ButtonRemover;
    private composer: Phoenix.ButtonRemover;
    private buttonState = new Map<Phoenix.ButtonRemover, Phoenix.ButtonPatch>();
    private sheet?: PageOrigin;
    private page?: Phoenix.PageHandle;
    private awaitingAccount = false;
    private shortcuts: Phoenix.Remover[] = [];
    constructor(rt: Runtime) {
        this.rt = rt;
        this.header = phoenix.ui.addHeaderButton({
            icon, label: rt.t("incoming"),
            onPress: ctx => {
                const channel = rt.context(ctx);
                if (!channel) return rt.notify("noChannel");
                this.toggle("channel", channel, "incoming");
            }
        });
        this.composer = phoenix.ui.addComposerButton({
            icon: rt.mobile ? icon : svg, label: rt.t("menu"),
            onPress: ctx => this.quick(rt.context(ctx))
        });
        rt.handles.push(this.header, this.composer);
        rt.handles.push(() => this.removeShortcuts());
        rt.onReset(() => {
            const pending = this.awaitingAccount;
            this.awaitingAccount = false;
            if (pending && rt.account && !rt.disposed) return;
            this.sheet = undefined;
            this.page?.close();
            this.page = undefined;
        });
        if (!rt.mobile) for (const target of ["user", "channel", "guild"] as const) {
            const remove = phoenix.ui.addMenuAction?.({
                target, label: "ChatTranslator",
                onPress: ctx => {
                    rt.context({ channelId: ctx.channelId ?? null, currentUserId: ctx.currentUserId });
                    if (target === "user") return this.ignore(target, ctx.id).run();
                    if (target === "channel" && ctx.guildId) rt.recordGuild(ctx.id, ctx.guildId);
                    void this.choose(this.scopeOptions(target, ctx.id));
                }
            });
            if (remove) rt.handles.push(remove);
        }
    }

    refresh() {
        const { active, once, t } = this.rt;
        if (!this.rt.mobile) {
            if (!this.rt.config.shortcuts) this.removeShortcuts();
            else if (!this.shortcuts.length) {
                for (const modifiers of [{ shift: true }, { alt: true }]) {
                    const remove = phoenix.ui.addShortcut?.({
                        key: "t", ctrl: true, ...modifiers,
                        run: () => {
                            const { active, account } = this.rt;
                            if (!account || !active) return this.rt.notify(!account ? "noAccount" : "noChannel");
                            if (modifiers.shift) this.toggle("channel", active, "incoming");
                            else this.shot(active).run();
                        }
                    });
                    if (remove) this.shortcuts.push(remove);
                }
            }
        }
        const { incoming, outgoing } = this.rt.preferences(active);
        this.updateButton(this.header, { label: `${t("incoming")} · ${t(incoming ? "on" : "off")}`, tint: incoming ? enabledTint : null });
        this.updateButton(this.composer, {
            label: `${t("menu")}${once.has(active) ? " · 1×" : ""}`,
            tint: once.has(active) ? oneShotTint : outgoing ? enabledTint : null
        });
    }
    private updateButton(button: Phoenix.ButtonRemover, patch: Phoenix.ButtonPatch) {
        const previous = this.buttonState.get(button);
        if (previous && previous.label === patch.label && previous.tint === patch.tint) return;
        button.update?.(patch);
        this.buttonState.set(button, patch);
    }
    private removeShortcuts() {
        for (const remove of this.shortcuts.splice(0)) remove();
    }
    async choose(options: Option[], current = () => true, origin?: PageOrigin, sheet?: { title: string; text: string }) {
        const epoch = this.rt.generation;
        const valid = () => origin && this.rt.mobile ? origin.current() : this.rt.valid(epoch) && (!origin || origin.current());
        let index: number;
        if (origin) origin.pending++;
        try {
            const items = options.map(({ run, ...item }) => item);
            index = await (sheet ? phoenix.ui.showSheet({ ...sheet, monospace: false, options: items }) :
                phoenix.ui.choose({ title: "ChatTranslator", options: items }));
        } catch {
            if (valid()) this.rt.notify("choiceFailed");
            return;
        } finally {
            if (origin) origin.pending--;
        }
        if (!valid() || !current() || !options[index]) return;
        const before = this.rt.generation;
        options[index].run(origin);
        if (origin && this.rt.generation !== before && !this.rt.disposed && !this.page) origin.refresh();
    }
    private mobileSheet(title: string, text: string, options: Option[], refresh: () => void, channelEpoch?: number) {
        this.awaitingAccount = !this.rt.account;
        const current = () => this.sheet === origin && (channelEpoch === undefined || channelEpoch === this.rt.channelEpoch);
        const origin: PageOrigin = { current, refresh, pending: 0 };
        this.sheet = origin;
        void this.choose(options, undefined, origin, { title, text });
    }
    ignore(scope: Scope, id: string): Option {
        const { overrides, t } = this.rt;
        const ignored = !!overrides[`${scope}:${id}`]?.ignored;
        return {
            label: ignored ? `${t("unignore")} · ${t(scope)}` :
                t(scope === "channel" ? "ignoreChannel" : scope === "guild" ? "ignoreGuild" : "ignoreUser"),
            icon: "res://ic_mana_block", danger: !ignored,
            run: () => this.rt.set(scope, id, { ignored: ignored ? undefined : true })
        };
    }
    editIgnore(scope: string, id: string, ignored: boolean) {
        if (!this.rt.account) return this.rt.notify("noAccount");
        const target = scopes.find(item => item === scope);
        if (!target || !validId.test(id)) return this.rt.notify("ignoreHelp");
        if (this.rt.set(target, id, { ignored: ignored || undefined })) this.rt.notify(ignored ? "ignored" : "unignore");
    }
    private async ignoreList() {
        if (!this.rt.ensureOverrides()) return;
        if (this.rt.mobile) this.sheet = undefined;
        const { generation, t, overrides } = this.rt;
        const entries = scopes.flatMap(scope => Object.keys(overrides)
            .filter(key => key.startsWith(`${scope}:`) && overrides[key].ignored)
            .map(key => ({ scope, id: key.slice(scope.length + 1) })));
        const names = await Promise.all(entries.map(({ scope, id }) => displayName(scope, id)));
        if (!this.rt.valid(generation)) return;
        if (this.rt.mobile) {
            if (this.sheet) return;
            const options: Option[] = entries.map(({ scope, id }, i) => ({
                label: `${t("unignore")} · ${t(scope)} · ${names[i]}`,
                run: () => this.editIgnore(scope, id, false)
            }));
            if (entries.length) options.push({ label: t("clearIgnores"), danger: true, run: () => this.rt.clearIgnores() });
            this.mobileSheet(t("ignoreList"), t("ignoreHelp") + (entries.length ? "" : `\n\n${t("noIgnores")}`),
                options, () => this.ignoreList());
            return;
        }
        const change = (run: () => void) => {
            if (!this.rt.valid(generation) || this.page !== page) return;
            run();
            if (!this.rt.valid(generation)) void this.ignoreList();
        };
        const sections: Phoenix.PageSection[] = [];
        if (!this.richPage) sections.push({ type: "text", text: t("ignoreHelp") });
        else {
            let scope = "user", id = "";
            sections.push(
                { type: "select", title: t("ignoreScope"), value: scope,
                    options: scopes.map(value => ({ value, label: t(value) })), onChange: value => { scope = value; } },
                { type: "field", title: "Discord ID", onInput: text => { id = text.trim(); } },
                { type: "buttons", buttons: [{ label: t("add"), primary: true,
                    onPress: () => change(() => this.editIgnore(scope, id, true)) }] }
            );
        }
        if (!entries.length) sections.push({ type: "text", text: t("noIgnores") });
        entries.forEach(({ scope, id }, i) => sections.push(
            { type: "text", title: t(scope), text: names[i] },
            { type: "buttons", buttons: [{ label: t("unignore"), onPress: () => change(() => this.editIgnore(scope, id, false)) }] }
        ));
        if (entries.length) sections.push({ type: "buttons", buttons: [
            { label: t("clearIgnores"), danger: true, onPress: () => change(() => this.rt.clearIgnores()) }
        ] });
        this.page?.close();
        const page = this.page = phoenix.ui.openPage({ title: t("ignoreList"), sections });
    }
    private values(scope: Target, id: string) {
        return scope === "channel" ? this.rt.preferences(id) : this.rt.preferences("", id);
    }
    toggle(scope: Target, id: string, key: Direction, displayed?: boolean) {
        if (!this.rt.ensureOverrides()) return;
        const enabled = !(displayed ?? this.values(scope, id)[key]);
        if (this.rt.set(scope, id, { [key]: enabled }))
            phoenix.ui.toast(`${this.rt.t(key)} · ${this.rt.t(enabled ? "on" : "off")}`);
    }
    toggleOption(scope: Target, id: string, key: Direction, title?: string): Option {
        const { t } = this.rt;
        const name = title ?? `${t(scope)} ${t(key === "incoming" ? "autoIn" : "autoOut")}`;
        const displayed = this.values(scope, id)[key];
        return {
            label: `${name} · ${t(displayed ? "on" : "off")}`,
            icon: key === "incoming" ? "res://ic_mana_download" : "res://ic_mana_send",
            run: () => this.toggle(scope, id, key, displayed)
        };
    }
    korean(channel: string): Option {
        return { label: this.rt.t("setKorean"), icon, run: () =>
            this.rt.set("channel", channel, { inTo: languageOptionCode("ko", this.rt.config.service) }) };
    }
    async languages(scope: Target, id: string, origin?: PageOrigin) {
        const { t, locale, config } = this.rt;
        const values = this.values(scope, id);
        const options: Option[] = (["inFrom", "inTo", "outFrom", "outTo"] as const).map(key => ({
            label: `${t(key)} · ${languageName(values[key], locale)}`, icon,
            run: () => {
                const options = languageOptions(locale, config.service, key.endsWith("From"));
                void this.choose([
                    { label: t("reset"), run: () => this.rt.set(scope, id, { [key]: undefined }) },
                    ...options.map(({ value, label }) => ({ label, run: () => this.rt.set(scope, id, { [key]: value }) }))
                ], undefined, origin);
            }
        }));
        if (scope === "channel") options.push(this.korean(id));
        await this.choose(options, undefined, origin);
    }
    private resetOption(scope: Target, id: string): Option {
        return {
            label: this.rt.t(scope === "channel" ? "resetChannel" : "resetGuild"),
            icon: "res://ic_mana_refresh", danger: true,
            run: () => this.rt.set(scope, id, {
                incoming: undefined, outgoing: undefined, inFrom: undefined, inTo: undefined, outFrom: undefined, outTo: undefined
            })
        };
    }
    private scopeOptions(scope: Target, id: string): Option[] {
        const { t } = this.rt;
        return [
            this.toggleOption(scope, id, "incoming"),
            this.toggleOption(scope, id, "outgoing"),
            { label: t(scope === "channel" ? "languages" : "guildLanguages"), icon, run: origin => this.languages(scope, id, origin) },
            this.ignore(scope, id),
            this.resetOption(scope, id),
            ...(scope === "channel" ? [this.korean(id)] : [])
        ];
    }
    private summary(channel?: string) {
        const { t, locale, config } = this.rt;
        const prefs = channel === undefined ? config : this.rt.preferences(channel);
        const pair = (enabled: boolean, from: string, to: string) =>
            `${t(enabled ? "on" : "off")} · ${languageName(from, locale)} → ${languageName(to, locale)}`;
        return { type: "text" as const, title: services[config.service], text: (channel === undefined ? "" : `${t("channel")}: ${channel || "—"}\n`) +
            `${t("receive")}: ${pair(prefs.incoming, prefs.inFrom, prefs.inTo)}\n` +
            `${t("sendLabel")}: ${pair(prefs.outgoing, prefs.outFrom, prefs.outTo)}` };
    }
    private quick(channel: string) {
        if (this.rt.mobile) this.quickSheet(channel);
        else this.statusPage(channel);
        if (!this.rt.account) void this.rt.ensureAccount();
    }
    private shot(channel: string): Option {
        const { t, once } = this.rt;
        return {
            label: `${t("oncePanel")} · ${t(once.has(channel) ? "on" : "off")}`,
            icon: "res://ic_mana_send",
            run: origin => {
                if (!this.rt.ensureOverrides()) return;
                if (!once.delete(channel)) once.add(channel);
                this.refresh();
                origin?.refresh();
            }
        };
    }
    private cacheSummary() {
        const { t, cache } = this.rt;
        const stats = cache.stats();
        return `${t("entries")}: ${stats.entries} · ${t("expired")}: ${stats.expired}\n${t("hits")}: ${stats.hits} · ${t("misses")}: ${stats.misses}`;
    }
    private mobileTool(panel: Exclude<Panel, "status">): Option {
        return {
            label: this.rt.t(panel === "cache" ? "clear" : panel),
            run: async origin => {
                await this.open(panel, origin);
                if (origin?.current() && (panel === "connection" || panel === "export")) origin.refresh();
            }
        };
    }
    private settingOption(key: SettingKey): Option {
        const { t, config, controls } = this.rt;
        const spec = controls[key]!;
        const title = key === "incoming" ? t("globalIn") : key === "outgoing" ? t("globalOut") : spec.title;
        const value = config[key];
        if (spec.type === "switch") return {
            label: `${title} · ${t(value ? "on" : "off")}`,
            run: origin => {
                this.rt.setSetting(key, !value);
                if (origin?.current()) origin.refresh();
            }
        };
        return {
            label: `${title} · ${spec.options.find(item => item.value === value)?.label}`,
            run: origin => this.choose(spec.options.map(item => ({
                label: item.label, run: () => this.rt.setSetting(key, item.value)
            })), undefined, origin)
        };
    }
    private quickSheet(requestedChannel: string) {
        const { t, overridesReady, guilds } = this.rt;
        const channel = overridesReady && requestedChannel;
        const summary = this.summary(channel || undefined);
        const lines = [summary.title, summary.text];
        const options: Option[] = [];
        if (channel) {
            options.push(
                this.toggleOption("channel", channel, "incoming", t("channelIn")),
                this.toggleOption("channel", channel, "outgoing", t("channelOut")),
                this.shot(channel),
                { label: t("languages"), icon, run: origin => this.languages("channel", channel, origin) },
                this.korean(channel)
            );
            if (!guilds.has(channel) || guilds.get(channel)) options.push({
                label: t("serverSettings"), run: async origin => {
                    if (!guilds.has(channel)) await this.rt.resolveGuild(channel);
                    if (!origin?.current()) return;
                    const guild = guilds.get(channel);
                    if (guild) await this.choose(this.scopeOptions("guild", guild), undefined, origin);
                    else {
                        this.rt.notify("noGuild");
                        origin.refresh();
                    }
                }
            });
            options.push(this.ignore("channel", channel), this.resetOption("channel", channel));
        } else {
            lines.push(t(overridesReady ? "channelHint" : this.rt.account ? "storageError" : "noAccount"));
            if (!overridesReady) options.push({
                label: t("loadChannelSettings"), run: async origin => {
                    if (!this.rt.account) await this.rt.ensureAccount();
                    if (origin?.current() && this.rt.ensureOverrides()) origin.refresh();
                }
            });
            options.push(this.settingOption("incoming"), this.settingOption("outgoing"));
        }
        lines.push("", t("cache"), this.cacheSummary());
        options.push({ label: t("allSettings"), run: () => this.settingsSheet() },
            this.mobileTool("connection"), this.mobileTool("cache"), this.mobileTool("ignoreList"));
        this.mobileSheet(t("status"), lines.join("\n"), options, () => this.quickSheet(this.rt.active),
            channel ? this.rt.channelEpoch : undefined);
    }
    private settingsSheet() {
        const { t, config, controls } = this.rt;
        const summary = this.summary();
        const options = (Object.keys(controls) as SettingKey[]).map(key => this.settingOption(key));
        options.push(this.mobileTool("connection"));
        if (config.service.startsWith("deepl")) options.push(this.mobileTool("usage"));
        options.push(this.mobileTool("ignoreList"), this.mobileTool("cache"), this.mobileTool("export"),
            { label: t("backToQuick"), run: () => this.quick(this.rt.active) });
        const text = [summary.title, summary.text, "", t("limits"), this.settingsDetails(), t("editLimits"),
            "", t("cache"), this.cacheSummary()].join("\n");
        this.mobileSheet(t("allSettings"), text, options, () => this.settingsSheet());
    }
    private settingsDetails() {
        const { t, config } = this.rt;
        return [
            ...(["deepKey", "azureKey"] as const).map(key => `${t(key)}: ${t(config[key] ? "configured" : "notConfigured")}`),
            ...(["maxChars", "maxLines", "collapseAt", "concurrency", "maxEntries", "ttlDays"] as const)
                .map(key => `${t(key)}: ${config[key]}`)
        ].join("\n");
    }
    private switchButton(title: string, value: boolean, change: (next: boolean) => void): Phoenix.PageButton {
        return { label: `${title} · ${this.rt.t(value ? "on" : "off")}`, primary: value, onPress: () => change(!value) };
    }
    private statusPage(requestedChannel: string) {
        const { t, config, guilds, generation, activeEpoch, overridesReady } = this.rt;
        const rich = this.richPage;
        const channel = overridesReady ? requestedChannel : undefined;
        const guild = channel && guilds.get(channel);
        const current = () => this.page === page;
        const origin = { current, refresh: () => this.statusPage(channel ?? this.rt.active), pending: 0 };
        const change = (run: () => void) => {
            if (!current()) return;
            run();
            origin.refresh();
        };
        const button = ({ run, ...spec }: Option): Phoenix.PageButton => ({ ...spec, onPress: () => change(run) });
        const sections: Phoenix.PageSection[] = [this.summary(channel)];
        const directions = ["incoming", "outgoing"] as const;
        if (!channel) sections.push({
            type: rich ? "notice" : "text", title: t("general"),
            text: t(overridesReady ? "channelHint" : this.rt.account ? "storageError" : "noAccount")
        });
        if (!overridesReady) sections.push({ type: "buttons", buttons: [{
            label: t("loadChannelSettings"), onPress: () => {
                if (!current()) return;
                if (!this.rt.account) void this.rt.ensureAccount();
                if (this.rt.ensureOverrides()) origin.refresh();
            }
        }] });
        if (channel) {
            const prefs = this.rt.preferences(channel);
            const buttons: Phoenix.PageButton[] = [];
            for (const key of directions) {
                const title = t(key === "incoming" ? "channelIn" : "channelOut");
                if (!rich) buttons.push({ ...button(this.toggleOption("channel", channel, key, title)), primary: prefs[key] });
                else sections.push({
                    type: "switch", title, value: prefs[key],
                    onToggle: value => change(() => this.rt.set("channel", channel, { [key]: value }))
                });
            }
            if (!rich) sections.push({ type: "buttons", buttons });
        }
        const globals: Phoenix.PageButton[] = [];
        const globalSwitch = (key: Direction | "preview", title: string) => {
            const onToggle = (value: boolean) => change(() => this.rt.setSetting(key, value));
            if (!rich) globals.push(this.switchButton(title, config[key], onToggle));
            else sections.push({ type: "switch", title, value: config[key], onToggle });
        };
        globalSwitch("incoming", t("globalIn"));
        globalSwitch("outgoing", t("globalOut"));
        globalSwitch("preview", t("preview"));
        if (!rich) sections.push({ type: "buttons", buttons: globals });
        const clear = { label: t("clear"), onPress: () => { if (current()) void this.open("cache", origin); } };
        const ignoreList = { label: t("ignoreList"), onPress: () => { if (current()) void this.open("ignoreList"); } };
        const connection = { label: t("connection"), onPress: () => { if (current()) void this.open("connection"); } };
        if (channel) {
            if (rich) sections.push(...this.channelTargets(channel, change));
            const shot = button(this.shot(channel));
            sections.push({ type: "buttons", buttons: [
                rich ? { ...shot, primary: true, size: "medium" } :
                    { ...shot, label: t("oncePanel"), primary: this.rt.once.has(channel) },
                button(this.korean(channel)),
                { label: t("languages"), icon, onPress: () => { if (current()) void this.languages("channel", channel, origin); } }
            ] });
            sections.push({ type: "buttons", align: "spread", buttons: [
                button(this.resetOption("channel", channel)), ignoreList, button(this.ignore("channel", channel))
            ] });
        }
        const allSettings = { label: t("allSettings"), onPress: () => { if (current()) this.settingsPage(); } };
        sections.push(
            { type: "code", title: t("cache"), text: this.cacheSummary() },
            { type: "buttons", buttons: [
                allSettings,
                ...(guild ? [{ label: t("serverSettings"), onPress: () => { if (current()) void this.choose(this.scopeOptions("guild", guild), undefined, origin); } }] : []),
                ...(channel ? [] : [ignoreList]), connection, clear
            ] }
        );
        this.page?.close();
        const page = this.page = phoenix.ui.openPage({ title: t("status"), sections });
        this.awaitingAccount = !this.rt.account;
        if (channel && !guilds.has(channel)) {
            void this.rt.resolveGuild(channel).then(resolved => {
                if (resolved && guilds.get(channel) && this.rt.valid(generation) && current() && !origin.pending &&
                    this.rt.active === channel && this.rt.activeEpoch === activeEpoch) origin.refresh();
            });
        }
    }
    private settingsPage() {
        const { t, config, controls } = this.rt;
        const rich = this.richPage;
        const current = () => this.page === page;
        const sections: Phoenix.PageSection[] = [];
        const group = (heading: string, keys: SettingKey[], text = "") => {
            sections.push({ type: "text", title: heading, text });
            for (const key of keys) {
                const spec = controls[key];
                if (!spec) continue;
                const title = key === "incoming" ? t("globalIn") : key === "outgoing" ? t("globalOut") : spec.title;
                const description = "description" in spec ? spec.description : undefined;
                const value = config[key];
                const change = (next: string | boolean) => {
                    if (!current()) return;
                    this.rt.setSetting(key, next);
                    this.settingsPage();
                };
                if (spec.type === "switch") {
                    if (!rich) sections.push({ type: "buttons", buttons: [this.switchButton(title, !!value, change)] });
                    else sections.push({ type: "switch", title, description, value: !!value, onToggle: change });
                } else {
                    const { options } = spec;
                    if (!rich) sections.push({ type: "buttons", buttons: [{
                        label: `${title} · ${options.find(item => item.value === value)?.label}`,
                        onPress: () => {
                            if (current()) void this.choose(options.map(item => ({
                                label: item.label, run: () => change(item.value)
                            })), current);
                        }
                    }] });
                    else sections.push({ type: "select", title, description, value: String(value), options, onChange: change });
                }
            }
        };
        group(t("general"), ["locale", "service", "fallback", "confidence", "showAdvanced"], t("privacy"));
        group(t("receive"), ["incoming", "inFrom", "inTo"]);
        group(t("sendLabel"), ["outgoing", "outFrom", "outTo", "preview", "mobileMode", "shortcuts"]);
        group(t("appearance"), ["replaceMessageContent", "showOriginal", "display", "simpleMode"]);
        group(t("filters"), ["skipCode", "skipBots", "skipOwn", "skipSame", "skipTranslated", "showFailureReasons"]);
        const tool = (panel: Panel): Phoenix.PageButton => ({
            label: t(panel === "cache" ? "clear" : panel),
            onPress: () => { if (current()) void this.open(panel, { current, refresh: () => this.settingsPage(), pending: 0 }); }
        });
        sections.push(
            { type: "buttons", buttons: [tool("connection"), ...(config.service.startsWith("deepl") ? [tool("usage")] : [])] },
            { type: "buttons", buttons: [tool("ignoreList"), tool("cache"), tool("export")] },
            { type: "code", title: t("cache"), text: this.cacheSummary() },
            { type: "text", title: t("limits"), text: this.settingsDetails() },
            { type: "text", text: t("editLimits") },
            { type: "buttons", buttons: [{ label: t("backToQuick"), onPress: () => { if (current()) void this.open("status"); } }] }
        );
        this.page?.close();
        const page = this.page = phoenix.ui.openPage({ title: t("allSettings"), sections });
        this.awaitingAccount = !this.rt.account;
    }
    private channelTargets(channel: string, change: (run: () => void) => void) {
        const { t, config } = this.rt;
        const guild = this.rt.guilds.get(channel);
        const sections: Phoenix.PageSection[] = [];
        const options = [{ value: "default", label: t("reset") }, ...languageOptions(this.rt.locale, config.service, false)];
        for (const key of ["inTo", "outTo"] as const) {
            const override = this.rt.overrides[`channel:${channel}`]?.[key] ??
                (guild ? this.rt.overrides[`guild:${guild}`]?.[key] : undefined);
            const value = override ? languageOptionCode(override, config.service) : "default";
            const unsupported = override !== undefined && !options.some(option => option.value === value);
            sections.push({
                type: "select", title: t(key), value: unsupported ? override : value,
                options: unsupported ? [...options, { value: override, label: `${languageName(override, this.rt.locale)} · ${t("language")}` }] : options,
                onChange: value => change(() => this.rt.set("channel", channel, { [key]: value === "default" ? undefined : value }))
            });
        }
        return sections;
    }
    private usageSummary(data: Usage) {
        const { t } = this.rt;
        function quota(used?: number, limit?: number) {
            let text = `${used ?? "—"} / ${limit ?? "—"}`;
            if (used !== undefined && limit !== undefined) {
                if (limit > 0) text += ` (${(100 * used / limit).toFixed(1)}%)`;
                text += `\n${t("remaining")}: ${Math.max(0, limit - used)}`;
            }
            return text;
        }
        const lines = [`${t("used")}: ${quota(data.character_count, data.character_limit)}`];
        if (data.api_key_character_count !== undefined || data.api_key_character_limit !== undefined)
            lines.push(`${t("keyQuota")}: ${quota(data.api_key_character_count, data.api_key_character_limit)}`);
        if (data.start_time || data.end_time) {
            const time = (value?: string) => value ? value.replace("T", " ").replace(/\.000Z$/, " UTC") : "—";
            lines.push(`${t("billing")}\n${time(data.start_time)} → ${time(data.end_time)}`);
        }
        return lines.join("\n\n");
    }
    async open(panel: Panel, origin?: PageOrigin) {
        if (panel === "ignoreList") return this.ignoreList();
        const { t, config, active, cache, generation } = this.rt;
        if (panel === "status") return this.quick(active);
        if (panel === "export") {
            phoenix.ui.copy(this.rt.exportConfig());
            return this.rt.notify("copied");
        }
        if (panel === "cache") {
            const prefs = this.rt.preferences(active);
            let index: number;
            if (origin) origin.pending++;
            try {
                index = await phoenix.ui.showSheet({
                    title: t("clear"), text: this.cacheSummary(),
                    options: [t("channel"), t("currentLanguage"), t("expired"), t("account"), t("all")]
                });
            } catch {
                if (this.rt.valid(generation)) this.rt.notify("choiceFailed");
                return;
            } finally {
                if (origin) origin.pending--;
            }
            const scope = (["channel", "language", "expired", "account", "all"] as const)[index];
            if (!scope || !this.rt.valid(generation) || (origin && !origin.current())) return;
            if (!this.rt.account && scope !== "all") return this.rt.notify("noAccount");
            if (scope === "channel" && !active) return this.rt.notify("noChannel");
            try {
                cache.clear(scope, scope === "language" ? googleCode(prefs.inTo) : active);
                this.rt.invalidate();
                if (scope === "all") this.rt.recovery.clear();
            } catch {
                return this.rt.notify("clearFailed");
            }
            if (origin && !this.rt.disposed && !this.page) origin.refresh();
            return this.rt.notify("cleared");
        }
        if (panel === "usage" || panel === "connection") {
            try {
                const message = await this.rt.queue.request(null, "interactive", active => panel === "usage" ?
                    usage(http, config).then(data => this.usageSummary(data)) :
                    translate(http, {
                        service: config.service, deepKey: config.deepKey, azureKey: config.azureKey,
                        endpoint: config.endpoint, region: config.region, fallback: false
                    }, "Hello", "en", "ko", active).then(() => t("connected"))).promise;
                if (!this.rt.valid(generation) || (this.rt.mobile && origin && !origin.current())) return;
                if (panel === "connection") return phoenix.ui.toast(message);
                let choice: number;
                try {
                    choice = await phoenix.ui.showSheet({
                        title: t("usage"), text: message, monospace: false, options: [t("close"), t("copy")]
                    });
                } catch {
                    if (this.rt.valid(generation)) this.rt.notify("choiceFailed");
                    return;
                }
                if (choice === 1 && this.rt.valid(generation)) {
                    phoenix.ui.copy(message);
                    this.rt.notify("copied");
                }
                if (choice >= 0 && this.rt.mobile && origin?.current()) origin.refresh();
            } catch (error) {
                if (this.rt.valid(generation)) phoenix.ui.toast(this.rt.error(error));
            }
            return;
        }
    }
}
