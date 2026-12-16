import { label, type Label } from "../core/i18n.ts";
import { keyless, languageOptionCode, languageOptions, services, type Locale, type Service } from "../core/languages.ts";
import type { Preferences } from "../core/text.ts";
import { azureDefault, redact } from "../core/providers.ts";

export type Panel = "status" | "cache" | "export" | "usage" | "connection" | "ignoreList";
export function settings(locale: Locale, service: Service, mobile: boolean, changed: () => void, redrawOriginals: () => void,
    open: (panel: Panel) => void, previous?: Preferences) {
    const t = (key: Label) => label(locale, key);
    const toggle = (key: Label, value: boolean, hint?: Label) => ({
        type: "switch", title: t(key), default: value, onChange: changed, ...(hint && { description: t(hint) })
    } as const);
    const number = (key: Label, value: number) => ({ type: "number", title: t(key), default: value, onChange: changed } as const);
    const button = (key: Panel) => ({ type: "button", title: t(key), onPress: () => open(key) } as const);
    const select = <V extends string>(key: Label, options: { value: V; label: string }[], value: V) =>
        ({ type: "select", title: t(key), options, default: value, onChange: changed } as const);
    const choice = <V extends Label>(key: Label, values: V[], value: V) =>
        select(key, values.map(value => ({ value, label: t(value) })), value);
    const languages = (key: Label, source: boolean, value: string) =>
        select(key, languageOptions(locale, service, source), value);
    const deep = {
        deepKey: { type: "secret", title: t("deepKey"), default: "", onChange: changed },
        fallback: toggle("fallback", false, "fallbackHint"),
        usage: button("usage")
    } as const;
    const azure = {
        azureKey: { type: "secret", title: t("azureKey"), default: "", onChange: changed },
        region: { type: "text", title: t("region"), default: "", onChange: changed },
        endpoint: { type: "text", title: t("endpointLabel"), default: azureDefault, onChange: changed }
    } as const;
    const main = {
        general: { type: "notice", title: t("general"), description: t("privacy") },
        locale: select("locale", [
            { value: "auto", label: t("auto") }, { value: "ko", label: "한국어" }, { value: "en", label: "English" }
        ] as const, "auto"),
        service: select("service", (Object.keys(services) as Service[]).map(value => ({ value, label: services[value] })), "google"),
        credentials: { type: "notice", title: t("credentials") },
        ...deep, ...azure,
        incoming: toggle("incoming", false, "incomingHint"),
        inFrom: languages("inFrom", true, "auto"),
        inTo: languages("inTo", false, service.startsWith("deepl") ? "KO" : "ko"),
        outgoing: toggle("outgoing", false, "outgoingHint"),
        outFrom: languages("outFrom", true, "auto"),
        outTo: languages("outTo", false, service.startsWith("deepl") ? "EN-US" : "en"),
        preview: toggle("preview", true, "previewHint"),
        replaceMessageContent: toggle("replaceMessageContent", true, "replaceHint"),
        showOriginal: { ...toggle("showOriginal", false, "showOriginalHint"), onChange: redrawOriginals },
        display: { ...choice("display", ["translated", "dual", "toggle", "compact"], "translated"), description: t("displayHint") },
        status: button("status"),
        ignoreList: button("ignoreList"),
        shortcuts: toggle("shortcuts", true, "shortcutHint"),
        connection: button("connection"),
        showAdvanced: toggle("showAdvanced", false, "advancedHint")
    } as const;
    // Select getters reject numeric values saved by the former number field.
    const legacy = phoenix.settings.define({ ...main, confidence: number("confidence", 0) }).confidence;
    const thresholds = [
        { value: "0", label: t("off") }, { value: "0.5", label: t("loose") },
        { value: "0.8", label: t("balanced") }, { value: "0.9", label: t("strict") }
    ];
    const custom = Number.isFinite(legacy) && legacy > 0 && legacy <= 1 && !thresholds.some(item => item.value === String(legacy));
    if (custom) thresholds.push({ value: String(legacy), label: String(legacy) });
    const advanced = {
        simpleMode: toggle("simpleMode", false),
        mobileMode: { ...choice("mobileMode", ["request", "send"], "request"), description: t("mobileHint") },
        skipCode: toggle("skipCode", true),
        skipBots: toggle("skipBots", true),
        skipOwn: toggle("skipOwn", true),
        skipSame: toggle("skipSame", true),
        skipTranslated: toggle("skipTranslated", true),
        showFailureReasons: toggle("showFailureReasons", false),
        maxChars: number("maxChars", 2000),
        maxLines: number("maxLines", 20),
        collapseAt: number("collapseAt", 480),
        confidence: select("confidence", thresholds, custom ? String(legacy) : "0"),
        concurrency: number("concurrency", 4),
        maxEntries: number("maxEntries", 1500),
        ttlDays: number("ttlDays", 30),
        cache: button("cache"),
        export: button("export")
    } as const;
    const schema = { ...main, ...advanced };
    const converted: Partial<Record<"inFrom" | "inTo" | "outFrom" | "outTo", string>> = {};
    if (previous) for (const field of ["inFrom", "inTo", "outFrom", "outTo"] as const) {
        const next = languageOptionCode(previous[field], service);
        if (next && schema[field].options.some(option => option.value === next)) converted[field] = next;
        else phoenix.ui.toast(t("language"));
    }
    const full = phoenix.settings.define(schema);
    if (legacy > 0 && legacy <= 1 && !custom) full.confidence = String(legacy);
    const { showAdvanced, fallback, replaceMessageContent } = full;
    const hidden = new Set<string>();
    if (!replaceMessageContent) hidden.add("showOriginal");
    if (keyless(service) && !full.deepKey && !full.azureKey) hidden.add("credentials");
    if (!service.startsWith("deepl")) for (const key of Object.keys(deep)) hidden.add(key);
    if (service !== "azure") for (const key of Object.keys(azure)) hidden.add(key);
    // The host redacts logs and excludes exports only for registered secrets.
    const inactiveSecrets = (["deepKey", "azureKey"] as const).filter(key => hidden.has(key) && full[key]);
    for (const key of inactiveSecrets) hidden.delete(key);
    if (!(service === "google" || service.startsWith("deepl") && fallback)) hidden.add("confidence");
    hidden.add(mobile ? "preview" : "mobileMode");
    if (mobile) hidden.add("shortcuts");
    type Writable = { [K in keyof typeof schema]: typeof schema[K]["type"] extends "switch" | "select" ? K : never }[keyof typeof schema];
    const controls = Object.fromEntries(Object.entries(schema).filter(([key, spec]) =>
        !hidden.has(key) && (spec.type === "switch" || spec.type === "select")
    )) as Partial<Pick<typeof schema, Writable>>;
    if (!showAdvanced) for (const key of Object.keys(advanced)) hidden.add(key);
    // Sunbird getters stop reading a key as soon as it leaves the schema.
    const snapshot: PropertyDescriptorMap = {};
    for (const key of hidden) {
        if (["button", "notice"].includes(schema[key as keyof typeof schema].type)) continue;
        snapshot[key] = { value: full[key as keyof typeof full], enumerable: true };
    }
    const visible = Object.fromEntries(Object.entries(schema).filter(([key]) => !hidden.has(key)));
    const live = phoenix.settings.define(visible);
    Object.assign(live, converted);
    const values: typeof full = Object.create(live, snapshot);
    function write(key: Writable, value: string | boolean) {
        const spec = schema[key];
        if (spec.type === "switch" ? typeof value !== "boolean" : !spec.options.some(item => item.value === value))
            throw new TypeError(`Invalid choice for ${key}`);
        const target = hidden.has(key) ? phoenix.settings.define(schema) : values;
        Object.assign(target, { [key]: value });
    }
    function limit(key: "concurrency" | "maxEntries" | "ttlDays" | "maxChars" | "maxLines" | "collapseAt") {
        const value = values[key];
        return Number.isFinite(value) ? value : schema[key].default;
    }
    function exportConfig() {
        const output: Record<string, unknown> = {};
        for (const key of Object.keys(schema) as (keyof typeof schema)[]) {
            if (["secret", "button", "notice"].includes(schema[key].type)) continue;
            const value = values[key as keyof typeof values];
            output[key] = typeof value === "string" ? redact(value, values) : value;
        }
        return JSON.stringify(output, null, 2);
    }
    const needsRefresh = () => showAdvanced !== values.showAdvanced || fallback !== values.fallback ||
        replaceMessageContent !== values.replaceMessageContent || inactiveSecrets.some(key => !values[key]);
    return { service, needsRefresh, values, controls, write, hidden, exportConfig, limit };
}
export type SettingKey = keyof ReturnType<typeof settings>["controls"];
