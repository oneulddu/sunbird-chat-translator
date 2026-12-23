import { test } from "node:test";
import assert from "node:assert/strict";
import { start, drain, launch, mock } from "./mock.mjs";

const buttonsOn = h => h.hooks.page.sections.flatMap(section => section.buttons ?? []);
const button = (h, label) => buttonsOn(h).find(item => item.label === label);
const row = (h, title) => h.hooks.page.sections.find(section => section.title === title);

const stableMac = settings => start("macos", { locale: "ko", ...settings }, { richPage: false });

const labels = h => h.sheets.at(-1).options.map(item => item.label ?? item);
function mobileMenu(h) {
    h.api.ui.openPage = () => { throw Error("no active navigator"); };
    let answer = Promise.withResolvers();
    h.answers.push(answer.promise);
    return async label => {
        const index = labels(h).indexOf(label);
        assert.notEqual(index, -1, label);
        answer.resolve(index);
        answer = Promise.withResolvers();
        h.answers.push(answer.promise);
        await drain();
    };
}

test("stable macOS Quick settings reopens after a nested channel language choice", async () => {
    const h = await stableMac({ locale: "en" });
    h.view("10");
    h.hooks.schema.status.onPress();
    await drain();
    const before = h.hooks.page;
    h.api.ui.choose = async ({ options }) => options.findIndex(item =>
        item.label.endsWith(" · Korean") || item.label === "Japanese");
    button(h, "Change channel languages…").onPress();
    await drain();
    assert.equal(before.closed, true);
    assert.equal(h.hooks.page.closed, false);
    assert.equal(h.hooks.page.title, "Quick settings and status");
    assert.match(row(h, "Google Translate").text, /Detect language → Japanese/);
    h.hooks.unload();
});

test("late server choices cannot replace All settings after navigation", async () => {
    const h = await stableMac();
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    h.hooks.composer.onPress({ channelId: "10" });
    h.answers.push(0);
    button(h, "서버 설정").onPress();
    button(h, "전체 설정").onPress();
    await drain();
    assert.equal(h.hooks.page.closed, false);
    assert.equal(h.hooks.page.title, "전체 설정");
    assert.equal(h.disk.has("ct:overrides:100"), false);
    h.hooks.unload();
});

for (const title of ["Quick settings and status", "All settings"]) {
    test(`cache clear reopens ${title} with refreshed statistics`, async () => {
        const h = await stableMac({ locale: "en" });
        h.view("10");
        h.hooks.messageCreate(h.message("1", "Hello"));
        await drain();
        h.hooks.schema.status.onPress();
        await drain();
        if (title === "All settings") button(h, title).onPress();
        const before = h.hooks.page;
        const stats = () => h.hooks.page.sections.find(section => section.type === "code").text;
        assert.match(stats(), /Entries: 1/);
        h.answers.push(0);
        button(h, "Clear cache").onPress();
        await drain();
        assert.equal(before.closed, true);
        assert.equal(h.hooks.page.closed, false);
        assert.equal(h.hooks.page.title, title);
        assert.match(stats(), /Entries: 0/);
        h.hooks.unload();
    });
}

test("stable macOS Quick settings persists channel overrides and refreshes active buttons", async () => {
    const h = await stableMac({ outgoing: false });
    h.channels.set("10", "11");
    h.view("10");
    h.hooks.schema.status.onPress();
    await drain();
    for (const label of ["다음 1회 번역 (1×)", "한국어로 설정", "채널 언어 설정…", "전체 설정", "서버 설정",
        "무시 목록 관리", "연결 테스트", "캐시 삭제"]) assert.ok(button(h, label), label);
    for (const label of ["채널 설정 초기화", "이 채널 무시"]) assert.ok(button(h, label).danger);
    assert.ok(h.hooks.page.sections.some(section => section.type === "code"));
    button(h, "이 채널 수신 자동 번역 · 켜짐").onPress();
    button(h, "이 채널 발신 자동 번역 · 꺼짐").onPress();
    assert.equal(button(h, "이 채널 수신 자동 번역 · 꺼짐").primary, false);
    assert.equal(button(h, "이 채널 발신 자동 번역 · 켜짐").primary, true);
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "channel:10": { incoming: false, outgoing: true } });
    assert.equal(button(h, "전체 수신 자동 번역 · 켜짐").primary, true);
    assert.equal(button(h, "전체 발신 자동 번역 · 꺼짐").primary, false);
    h.hooks.unload();
});

test("stable macOS without a channel shows a text hint and writable global controls", async () => {
    const h = await stableMac();
    h.hooks.composer.onPress({ channelId: null });
    assert.match(row(h, "일반").text, /채널을 열면/);
    assert.ok(h.hooks.page.sections.some(section => section.type === "code"));
    for (const label of ["전체 설정", "무시 목록 관리", "연결 테스트", "캐시 삭제"]) assert.ok(button(h, label), label);
    button(h, "전체 수신 자동 번역 · 켜짐").onPress();
    button(h, "전체 발신 자동 번역 · 켜짐").onPress();
    button(h, "전송 전 미리보기 · 꺼짐").onPress();
    assert.equal(button(h, "전송 전 미리보기 · 켜짐").primary, true);
    assert.deepEqual([h.values.incoming, h.values.outgoing, h.values.preview], [false, false, true]);
    h.hooks.unload();
});

test("stable macOS All settings persists hidden filters and converts languages via provider choice", async () => {
    const h = await stableMac({ inFrom: "no", inTo: "ja", outFrom: "iw", outTo: "zh-TW" });
    h.hooks.schema.status.onPress();
    button(h, "전체 설정").onPress();
    button(h, "코드 블록 제외 · 켜짐").onPress();
    assert.equal(button(h, "코드 블록 제외 · 꺼짐").primary, false);
    assert.equal(h.hooks.schema.skipCode, undefined);
    h.answers.push(1);
    button(h, "번역 서비스 · Google Translate").onPress();
    await drain();
    assert.ok(button(h, "번역 서비스 · DeepL Free"));
    assert.ok(button(h, "DeepL 사용량"));
    h.hooks.unload();
    launch(h);
    await drain();
    h.change("showAdvanced", true);
    await drain();
    assert.equal(h.values.skipCode, false);
    assert.equal(h.values.service, "deepl");
    assert.deepEqual([h.values.inFrom, h.values.inTo, h.values.outFrom, h.values.outTo], ["NB", "JA", "HE", "ZH-HANT"]);
    h.hooks.unload();
});

test("stable macOS Ignore list shows command help and supports remove and clear", async () => {
    const h = await stableMac({ locale: "en" });
    for (const id of ["200", "201"]) h.hooks.command.execute(`ignore user ${id}`, { channelId: "10" });
    h.hooks.schema.ignoreList.onPress();
    await drain();
    assert.ok(h.hooks.page.sections.some(section => section.text?.includes("/ct ignore")));
    button(h, "Stop ignoring").onPress();
    await drain();
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "user:201": { ignored: true } });
    button(h, "Clear all ignores for this account").onPress();
    await drain();
    assert.deepEqual(h.disk.get("ct:overrides:100"), {});
    h.hooks.unload();
});

test("desktop All settings converts global language choices and refreshes provider controls", async () => {
    const h = await start("macos", { locale: "ko", inFrom: "no", inTo: "ja", outFrom: "iw", outTo: "zh-TW" });
    h.hooks.composer.onPress({ channelId: null });
    button(h, "전체 설정").onPress();
    assert.equal(h.hooks.page.title, "전체 설정");
    row(h, "번역 서비스").onChange("deepl");
    const languages = () => [h.values.inFrom, h.values.inTo, h.values.outFrom, h.values.outTo];
    assert.deepEqual(languages(), ["NB", "JA", "HE", "ZH-HANT"]);
    assert.equal(row(h, "발신 번역 언어").value, "ZH-HANT");
    assert.ok(button(h, "DeepL 사용량"));
    assert.equal(row(h, "Google 최소 신뢰도"), undefined);
    row(h, "DeepL 할당량 소진 시 Google 사용").onToggle(true);
    row(h, "Google 최소 신뢰도").onChange("0.8");
    assert.equal(row(h, "Google 최소 신뢰도").value, "0.8");
    row(h, "번역 서비스").onChange("azure");
    assert.deepEqual(languages(), ["no", "ja", "iw", "zh-TW"]);
    assert.equal(button(h, "DeepL 사용량"), undefined);
    h.actions.length = 0;
    row(h, "화면 언어").onChange("en");
    assert.equal(h.hooks.page.title, "All settings");
    assert.equal(h.hooks.schema.service.title, "Translation service");
    assert.ok(h.actions.some(action => action.label === "Translate"));
    button(h, "Back to quick settings").onPress();
    assert.equal(h.hooks.page.title, "Quick settings and status");
    h.hooks.unload();
});

test("All settings persists hidden filters without exposing advanced rows or saved secrets", async () => {
    const deepKey = "dummy/deep+", azureKey = "dummy:azure?";
    const h = await start("macos", { deepKey, azureKey, endpoint: encodeURIComponent(azureKey), maxChars: 1234 });
    h.hooks.schema.status.onPress();
    button(h, "All settings").onPress();
    row(h, "Skip code blocks").onToggle(false);
    row(h, "Show automatic translation failure and skip reasons").onToggle(true);
    assert.equal(row(h, "Skip code blocks").value, false);
    assert.equal(h.values.showAdvanced, false);
    assert.equal(h.hooks.schema.skipCode, undefined);
    assert.equal(h.hooks.schema.showFailureReasons, undefined);
    assert.deepEqual(h.hostSecrets().sort(), ["azureKey", "deepKey"]);
    const details = row(h, "API keys and limits").text;
    assert.match(details, /DeepL API key: Configured\nAzure subscription key: Configured/);
    assert.match(details, /: 1234\n/);
    for (const key of [deepKey, azureKey]) {
        assert.ok(!JSON.stringify(h.hooks.page).includes(key));
        assert.ok(!JSON.stringify(h.hooks.page).includes(encodeURIComponent(key)));
    }
    h.hooks.unload();
    launch(h);
    await drain();
    h.change("showAdvanced", true);
    await drain();
    assert.deepEqual([h.values.skipCode, h.values.showFailureReasons], [false, true]);
    h.hooks.unload();
});

test("All settings redraws originals without replacing the body again or requesting translation", async () => {
    const h = await start("macos", { maxEntries: 0 });
    h.view("10");
    h.hooks.messageCreate(h.fullMessage());
    await drain();
    h.hooks.schema.status.onPress();
    await drain();
    button(h, "All settings").onPress();
    row(h, "Show original below replaced text").onToggle(true);
    await drain();
    assert.equal(h.render("1").text, "> Hello\n-# English → Korean");
    assert.deepEqual(h.updates.map(update => update.content), ["안녕"]);
    assert.equal(h.requests.length, 1);
    row(h, "Replace message body locally").onToggle(false);
    assert.equal(row(h, "Show original below replaced text"), undefined);
    h.hooks.unload();
});

test("mobile All settings edits global options, exports without keys and returns to quick settings", async () => {
    const h = await start("ios", { locale: "ko", azureKey: "fixture" });
    const tap = mobileMenu(h);
    h.hooks.schema.status.onPress();
    await tap("전체 설정");
    assert.equal(h.sheets.at(-1).title, "전체 설정");
    assert.match(h.sheets.at(-1).text, /DeepL API 키: 미설정/);
    assert.doesNotMatch(h.sheets.at(-1).text, /fixture/);
    await tap("전체 수신 자동 번역 · 켜짐");
    assert.equal(h.values.incoming, false);
    await tap("모바일 전송 방식 · 답장·첨부 유지");
    await tap("텍스트만 전송 (답장·첨부 손실)");
    assert.ok(labels(h).includes("모바일 전송 방식 · 텍스트만 전송 (답장·첨부 손실)"));
    await tap("번역 서비스 · Google Translate");
    await tap("DeepL Free");
    assert.ok(labels(h).includes("DeepL 사용량"));
    await tap("코드 블록 제외 · 켜짐");
    await tap("키를 제외한 설정 복사");
    assert.doesNotMatch(h.copies[0], /fixture/);
    const saved = JSON.parse(h.copies[0]);
    assert.equal(saved.skipCode, false);
    assert.equal(saved.mobileMode, "send");
    await tap("빠른 설정으로 돌아가기");
    assert.equal(h.sheets.at(-1).title, "빠른 설정 및 상태");
    h.hooks.unload();
});

for (const operation of ["add", "remove", "clear"]) {
    test(`failed ignore ${operation} preserves policy, shows a sanitized error and can be retried`, async () => {
        const h = await start();
        const ctx = { channelId: "10" };
        if (operation !== "add") h.hooks.command.execute("ignore user 200", ctx);
        h.hooks.schema.ignoreList.onPress();
        await drain();
        if (operation === "add") h.hooks.page.sections.find(item => item.type === "field").onInput("200");
        const action = button(h, { add: "Add", remove: "Stop ignoring", clear: "Clear all ignores for this account" }[operation]);
        const write = h.api.storage.set;
        h.api.storage.set = () => { throw Error("sensitive failure details"); };
        action.onPress();
        assert.equal(h.notices.at(-1), "Could not access translator storage.");
        assert.doesNotMatch(JSON.stringify([h.logs, h.notices]), /sensitive/);
        h.api.storage.set = write;
        h.view("10");
        h.hooks.messageCreate(h.message("1", "Hello"));
        await drain();
        assert.equal(h.render("1")?.text, operation === "add" ? "> 안녕\n-# English → Korean" : undefined);
        action.onPress();
        await drain();
        assert.deepEqual(h.disk.get("ct:overrides:100"), operation === "add" ? { "user:200": { ignored: true } } : {});
        h.hooks.unload();
    });
}

test("desktop ignore manager resolves labels and preserves other overrides on remove and clear", async () => {
    const h = await start("macos", { incoming: false });
    h.guilds.set("11", { name: "Server Eleven" });
    h.channelNames.set("10", { name: "lounge" });
    h.users.set("200", { username: "guest", global_name: "Reader" });
    const ctx = { channelId: "10" };
    h.hooks.header.onPress(ctx);
    h.hooks.command.execute("ignore guild 11", ctx);
    h.hooks.command.execute("ignore user 200", ctx);
    h.hooks.schema.ignoreList.onPress();
    await drain();
    const fields = h.hooks.page.sections;
    fields.find(s => s.type === "select").onChange("channel");
    fields.find(s => s.type === "field").onInput(" 10 ");
    button(h, "Add").onPress();
    await drain();
    assert.deepEqual(h.hooks.page.sections.filter(s => s.type === "text").map(s => s.text),
        ["Server Eleven · 11", "lounge · 10", "Reader · 200"]);
    button(h, "Stop ignoring").onPress();
    await drain();
    const key = "ct:overrides:100";
    assert.deepEqual(h.disk.get(key), { "channel:10": { incoming: true, ignored: true }, "user:200": { ignored: true } });
    button(h, "Clear all ignores for this account").onPress();
    await drain();
    assert.deepEqual(h.disk.get(key), { "channel:10": { incoming: true } });
    h.hooks.unload();
});

test("mobile quick settings and slash commands manage ignores, using IDs when SQL fails", async () => {
    const h = await start("ios");
    const ctx = { channelId: "10" };
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    h.hooks.command.execute("ignore user 200", ctx);
    h.hooks.messageCreate(h.message("1", "Hello"));
    h.api.stores.sql = async () => { throw Error("no table"); };
    const tap = mobileMenu(h);
    h.hooks.composer.onPress(ctx);
    await tap("Ignore list");
    assert.ok(labels(h).some(label => label.endsWith(" · 200")));
    assert.deepEqual(h.requests, []);
    h.hooks.command.execute("unignore user 200", ctx);
    h.hooks.messageCreate(h.message("2", "Hello"));
    await drain();
    assert.equal(h.render("2").text, "│ 안녕\nEnglish → Korean");
    h.hooks.unload();
});

test("invalid ignore commands never fall through to a provider or an outgoing message", async () => {
    const h = await start();
    for (const args of ["ignore", "ignore role 8", "unignore user abc", "ignore channel 5 extra"]) {
        h.hooks.command.execute(args, { channelId: "10" });
    }
    await drain();
    assert.equal(h.disk.has("ct:overrides:100"), false);
    assert.deepEqual(h.requests, []);
    assert.deepEqual(h.posts, []);
    h.hooks.unload();
});

test("stale ignore controls cannot clear the next account's entries", async () => {
    const h = await start();
    h.hooks.command.execute("ignore guild 11", { channelId: "10" });
    h.hooks.schema.ignoreList.onPress();
    await drain();
    const clear = button(h, "Clear all ignores for this account");
    h.hooks.switch("300");
    h.hooks.command.execute("ignore user 200", { channelId: "10" });
    clear.onPress();
    assert.deepEqual(h.disk.get("ct:overrides:300"), { "user:200": { ignored: true } });
    h.hooks.unload();
});

test("desktop shortcuts follow the active channel and unregister when disabled and on unload", async () => {
    const h = await start("macos", { incoming: false, outgoing: false });
    assert.deepEqual(h.shortcuts.map(({ run, ...keys }) => keys),
        [{ key: "t", ctrl: true, shift: true }, { key: "t", ctrl: true, alt: true }]);
    h.view("10");
    h.shortcuts[0].run();
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "channel:10": { incoming: true } });
    h.view("20");
    h.shortcuts[1].run();
    assert.deepEqual(await h.send({ content: "Hello" }, "20"), { body: { content: "안녕" } });
    assert.equal(h.send({ content: "Hello" }, "20"), undefined);
    h.change("shortcuts", false);
    await drain();
    assert.deepEqual(h.shortcuts, []);
    h.change("shortcuts", true);
    await drain();
    assert.equal(h.shortcuts.length, 2);
    h.hooks.unload();
    assert.deepEqual(h.shortcuts, []);
});

test("mobile never exposes or registers desktop shortcuts", async () => {
    const h = await start("ios", { showAdvanced: true });
    assert.equal(h.hooks.schema.shortcuts, undefined);
    assert.deepEqual(h.shortcuts, []);
    h.hooks.unload();
});

test("Korean actions apply provider-specific channel targets from the quick panel, language menu and message", async () => {
    const h = await start("macos", { inTo: "ja", incoming: false });
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    h.hooks.composer.onPress({ channelId: "10" });
    button(h, "Set Korean").onPress();
    button(h, "Ignore list").onPress();
    await drain();
    assert.equal(h.hooks.page.title, "Ignore list");
    h.change("service", "deepl");
    await drain();
    h.api.ui.choose = async ({ options }) => options.findIndex(item => item.label === "Set Korean");
    await h.hooks.command.execute("lang", { channelId: "20" });
    h.hooks.messageCreate(h.message("1", "Hello", "30"));
    await h.actions.find(item => item.label === "Translator options…").onPress({ messageId: "1" });
    await drain();
    assert.deepEqual(h.disk.get("ct:overrides:100"), {
        "channel:10": { inTo: "ko" }, "channel:20": { inTo: "KO" }, "channel:30": { inTo: "KO" }
    });
    h.hooks.unload();
});

test("DeepL usage sheet copies account and key quotas with the billing period", async () => {
    const h = await start("ios", { service: "deepl", deepKey: "fixture" });
    h.api.fetch = async () => ({ ok: true, json: () => ({
        character_count: 250, character_limit: 1000, api_key_character_count: 30, api_key_character_limit: 50,
        start_time: "2026-01-01T00:00:00Z", end_time: "2026-02-01T00:00:00Z"
    }) });
    h.answers.push(1, 0);
    await h.hooks.command.execute("usage", { channelId: "10" });
    assert.deepEqual(h.sheets[0].options, ["Close", "Copy"]);
    assert.equal(h.sheets[0].text, "Characters used: 250 / 1000 (25.0%)\nRemaining: 750\n\nAPI key quota: 30 / 50 (60.0%)\nRemaining: 20\n\nBilling period\n2026-01-01 00:00:00 UTC → 2026-02-01 00:00:00 UTC");
    h.hooks.schema.usage.onPress();
    await drain();
    assert.deepEqual(h.copies, [h.sheets[0].text]);
    h.hooks.unload();
});

test("desktop status resolves the active server and saves channel switches alongside cache stats", async () => {
    const h = await start("macos", { locale: "ko" });
    h.channels.set("10", "11");
    h.view("10");
    h.hooks.schema.status.onPress();
    await drain();
    const toggle = title => h.hooks.page.sections.find(row => row.type === "switch" && row.title === title);
    assert.ok(button(h, "서버 설정"));
    assert.ok(button(h, "캐시 삭제"));
    assert.match(h.hooks.page.sections.find(row => row.type === "code").text, /항목: 0 · 만료됨: 0\n적중: 0 · 미적중: 0/);
    toggle("이 채널 수신 자동 번역").onToggle(false);
    toggle("이 채널 발신 자동 번역").onToggle(false);
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "channel:10": { incoming: false, outgoing: false } });
    assert.equal(h.values.incoming, true);
    assert.equal(h.values.outgoing, true);
    h.hooks.unload();
});

test("desktop global switches refresh inherited channel settings and clear stale translations", async () => {
    const h = await start("macos", { locale: "ko" });
    h.view("10");
    h.hooks.messageCreate(h.message("1", "Hello"));
    await drain();
    assert.match(h.render("1").text, /안녕/);
    h.hooks.schema.status.onPress();
    await drain();
    const toggle = title => h.hooks.page.sections.find(row => row.type === "switch" && row.title === title);
    assert.ok(toggle("전송 전 미리보기"));
    h.draws.length = 0;
    toggle("전체 수신 자동 번역").onToggle(false);
    assert.equal(h.values.incoming, false);
    assert.equal(h.render("1"), undefined);
    assert.ok(h.draws.some(update => update?.label?.endsWith(" · 꺼짐") && update.tint === 0xff38bdf8));
    assert.equal(toggle("이 채널 수신 자동 번역").value, false);
    assert.equal(toggle("이 채널 발신 자동 번역").value, true);
    toggle("전체 발신 자동 번역").onToggle(false);
    assert.equal(h.values.outgoing, false);
    assert.equal(toggle("이 채널 발신 자동 번역").value, false);
    assert.match(h.hooks.page.sections.find(row => row.type === "text").text, /수신: 꺼짐.*\n발신: 꺼짐/);
    assert.equal(h.disk.has("ct:overrides:100"), false);
    h.hooks.unload();
});

for (const entry of ["status", "composer"]) test(`desktop ${entry} before the first channel edits global settings`, async () => {
    const h = await start();
    if (entry === "composer") h.hooks.composer.onPress({ channelId: null });
    else h.hooks.schema.status.onPress();
    assert.match(h.hooks.page.sections.find(row => row.type === "notice").text, /Open a channel/);
    assert.match(h.hooks.page.sections.find(row => row.type === "code").text, /Entries: 0 · Expired: 0/);
    for (const label of ["Clear cache", "Ignore list", "Test connection"]) assert.ok(button(h, label));
    for (const title of ["Global received auto-translate", "Global sent auto-translate", "Preview before sending"]) {
        const row = h.hooks.page.sections.find(section => section.type === "switch" && section.title === title);
        row.onToggle(title === "Preview before sending");
    }
    assert.deepEqual([h.values.incoming, h.values.outgoing, h.values.preview], [false, false, true]);
    assert.equal(h.disk.has("ct:overrides:100"), false);
    h.hooks.unload();
});

test("mobile status without a channel shows a hint, cache stats and global toggles", async () => {
    const h = await start("ios", { locale: "ko", outgoing: false });
    const tap = mobileMenu(h);
    h.hooks.schema.status.onPress();
    assert.equal(h.sheets[0].monospace, false);
    assert.match(h.sheets[0].text, /채널을 열면/);
    assert.match(h.sheets[0].text, /항목: 0 · 만료됨: 0/);
    await tap("전체 수신 자동 번역 · 켜짐");
    await tap("전체 발신 자동 번역 · 꺼짐");
    assert.deepEqual([h.values.incoming, h.values.outgoing], [false, true]);
    assert.ok(labels(h).includes("전체 수신 자동 번역 · 꺼짐"));
    assert.ok(labels(h).includes("전체 발신 자동 번역 · 켜짐"));
    h.hooks.unload();
});

test("mobile status offers direct channel toggles and refreshes their labels", async () => {
    const h = await start("ios", { locale: "ko", outgoing: false });
    h.view("10");
    const tap = mobileMenu(h);
    h.hooks.schema.status.onPress();
    await tap("이 채널 수신 자동 번역 · 켜짐");
    await tap("이 채널 발신 자동 번역 · 꺼짐");
    assert.ok(labels(h).includes("이 채널 수신 자동 번역 · 꺼짐"));
    assert.ok(labels(h).includes("이 채널 발신 자동 번역 · 켜짐"));
    assert.ok(labels(h).includes("전체 설정"));
    assert.ok(labels(h).includes("캐시 삭제"));
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "channel:10": { incoming: false, outgoing: true } });
    h.hooks.unload();
});

test("quick menu applies guild defaults, channel language and toggle overrides to actual sends", async () => {
    const h = await start("macos", { outgoing: false });
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }, { id: "20" }] });
    const rows = type => h.hooks.page.sections.filter(section => section.type === type);
    h.hooks.composer.onPress({ channelId: "10" });
    assert.match(rows("text")[0].text, /Detect language → Korean/);
    const buttons = rows("buttons").flatMap(row => row.buttons);
    assert.match(buttons.find(button => button.primary).label, /1×/);
    assert.deepEqual(buttons.filter(button => button.danger).map(button => button.label), ["Reset channel settings", "Ignore this channel"]);
    h.answers.push(1);
    buttons.find(button => button.label === "Server settings").onPress();
    await drain();
    assert.equal(h.hooks.page.closed, false);
    assert.equal(h.hooks.page.title, "Quick settings and status");
    assert.deepEqual(rows("switch").map(row => row.value), [true, true, true, false, false]);
    assert.equal(rows("select")[1].options[0].label, "Use defaults");
    rows("select")[1].onChange("ja");
    assert.match(rows("text")[0].text, /Detect language → Japanese/);
    const preview = () => rows("switch").find(row => row.title === "Preview before sending");
    preview().onToggle(true);
    assert.equal(h.values.preview, true);
    preview().onToggle(false);
    await h.send({ content: "Hello" }, "10");
    await h.send({ content: "Hello" }, "20");
    assert.match(h.requests[0], /tl=ja&/);
    assert.match(h.requests[1], /tl=en&/);
    rows("switch")[1].onToggle(false);
    assert.equal(rows("switch")[1].value, false);
    assert.equal(h.send({ content: "Goodbye" }, "10"), undefined);
    h.hooks.unload();
});
test("iOS composer opens immediately and looks up the guild only on Server settings", async () => {
    const h = await start("ios");
    const tap = mobileMenu(h);
    const lookup = Promise.withResolvers();
    let queried = false;
    h.api.stores.sql = () => { queried = true; return lookup.promise; };
    h.hooks.composer.onPress({ channelId: "10" });
    assert.equal(h.sheets[0].title, "Quick settings and status");
    assert.equal(queried, false);
    h.view("10");
    await tap("Server settings");
    assert.equal(queried, true);
    lookup.resolve([{ k: "11:10" }]);
    await drain();
    await tap("Server Auto-translate incoming · On");
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "guild:11": { incoming: false } });
    assert.ok(labels(h).includes("Auto-translate incoming in this channel · Off"));
    h.hooks.unload();
});

test("iOS outgoing action disables the displayed On state despite late inherited server settings", async () => {
    const h = mock("ios");
    h.disk.set("ct:overrides:100", { "guild:11": { outgoing: false } });
    launch(h);
    await drain();
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    await tap("Auto-translate outgoing in this channel · On");
    assert.equal(h.disk.get("ct:overrides:100")["channel:10"].outgoing, false);
    h.hooks.unload();
});

test("iOS switching channels invalidates a pending server action", async () => {
    const h = await start("ios");
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    await tap("Server settings");
    h.view("20");
    await tap("Server Auto-translate incoming · On");
    assert.equal(h.disk.has("ct:overrides:100"), false);
    assert.equal(h.sheets.length, 2);
    h.hooks.unload();
});

test("iOS connection completion cannot reopen Quick after switching channels", async () => {
    const h = await start("ios");
    const response = Promise.withResolvers();
    const fetch = h.api.fetch;
    h.api.fetch = url => response.promise.then(() => fetch(url));
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    await tap("Test connection");
    h.view("20");
    response.resolve();
    await drain();
    assert.equal(h.requests.length, 1);
    assert.equal(h.sheets.length, 1);
    h.hooks.unload();
});

for (const destination of ["20", "10"]) test(`late iOS guild lookup cannot reopen an old view after switching to 20 and ending on ${destination}`, async () => {
    const h = await start("ios");
    const lookup = Promise.withResolvers();
    h.api.stores.sql = () => lookup.promise;
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    await tap("Server settings");
    h.view("20");
    if (destination === "10") h.view("10");
    lookup.resolve([{ k: "11:10" }]);
    await drain();
    assert.equal(h.sheets.length, 1);
    h.hooks.unload();
});

test("iOS nested language selection, Set Korean and clearing cache return to the channel sheet", async () => {
    const h = await start("ios");
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    await tap("Change channel languages…");
    await tap("Incoming language · Korean");
    await tap("Japanese");
    assert.match(h.sheets.at(-1).text, /Detect language → Japanese/);
    await tap("Set Korean");
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "channel:10": { inTo: "ko" } });
    await tap("Clear cache");
    await tap("Channel");
    assert.equal(h.notices.at(-1), "Cache cleared");
    assert.equal(h.sheets.at(-1).title, "Quick settings and status");
    h.hooks.unload();
});

test("late iOS guild resolution leaves All settings open", async () => {
    const h = await start("ios");
    const lookup = Promise.withResolvers();
    h.api.stores.sql = () => lookup.promise;
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    await tap("Server settings");
    h.hooks.schema.status.onPress();
    await tap("All settings");
    lookup.resolve([{ k: "11:10" }]);
    await drain();
    assert.equal(h.sheets.at(-1).title, "All settings");
    h.hooks.unload();
});

test("iOS /ct and /ct status open quick sheets once and respect dismissal", async () => {
    const h = await start("ios");
    h.api.ui.openPage = () => {};
    for (const command of ["", "status"]) {
        await h.hooks.command.execute(command, { channelId: "10" });
        await drain();
    }
    assert.deepEqual(h.sheets.map(item => item.title), ["Quick settings and status", "Quick settings and status"]);
    h.hooks.unload();
});

test("iOS Ignore list resolves names and allows removing one or clearing the rest", async () => {
    const h = await start("ios");
    const tap = mobileMenu(h);
    h.users.set("200", { global_name: "Reader" });
    for (const id of ["200", "201"]) h.hooks.command.execute(`ignore user ${id}`, { channelId: "10" });
    h.hooks.schema.ignoreList.onPress();
    await drain();
    assert.match(h.sheets[0].text, /\/ct ignore/);
    assert.equal(h.sheets[0].monospace, false);
    await tap("Stop ignoring · Author · Reader · 200");
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "user:201": { ignored: true } });
    await tap("Clear all ignores for this account");
    assert.deepEqual(h.disk.get("ct:overrides:100"), {});
    assert.match(h.sheets.at(-1).text, /No ignored entries/);
    h.hooks.unload();
});

test("iOS buttons share all five tints without redrawing unchanged views", async () => {
    const h = await start("ios");
    const tints = () => h.draws.filter(item => item?.label).map(item => item.tint);
    assert.deepEqual(tints(), [0xffa855f7, 0xffa855f7]);
    h.draws.length = 0;
    h.view("10");
    h.view("20");
    h.hooks.guildCreate({ id: "11", channels: [{ id: "20" }] });
    await drain();
    const buttons = () => h.draws.filter(item => item?.label);
    assert.deepEqual(buttons(), []);
    const tap = mobileMenu(h);
    h.hooks.schema.status.onPress();
    await tap("Auto-translate incoming in this channel · On");
    assert.deepEqual(tints(), [0xff38bdf8, 0xff38bdf8]);
    h.draws.length = 0;
    await tap("Auto-translate outgoing in this channel · On");
    assert.deepEqual(tints(), [null, null]);
    h.draws.length = 0;
    await tap("Auto-translate incoming in this channel · Off");
    assert.deepEqual(tints(), [0xff23a559, 0xff23a559]);
    await tap("Auto-translate outgoing in this channel · Off");
    h.draws.length = 0;
    await tap("Translate next (1×) · Off");
    assert.deepEqual(tints(), [0xfff0b232, 0xfff0b232]);
    assert.equal(buttons()[1].label, "Translator options… · 1×");
    h.hooks.unload();
});

test("iOS quick settings waits for saved channel overrides before showing outgoing state", async () => {
    const h = mock("ios", { outgoing: true });
    h.disk.set("ct:overrides:300", { "channel:10": { outgoing: false } });
    h.api.discord.me = async () => null;
    launch(h);
    await drain();
    const tap = mobileMenu(h);
    h.view("10");
    h.hooks.schema.status.onPress();
    assert.equal(h.sheets[0].title, "Quick settings and status");
    assert.match(h.sheets[0].text, /Waiting for Discord account/);
    assert.doesNotMatch(h.sheets[0].text, /Channel: 10/);
    assert.deepEqual(labels(h).sort(), [
        "Load channel settings", "Global received auto-translate · On", "Global sent auto-translate · On",
        "All settings", "Ignore list", "Test connection", "Clear cache"
    ].sort());
    await tap("Load channel settings");
    assert.equal(h.notices.at(-1), "Waiting for Discord account.");
    assert.deepEqual(h.queries, []);
    h.hooks.schema.status.onPress();
    await drain();
    h.api.discord.me = async () => ({ id: "300" });
    h.time.advance(500);
    await drain();
    assert.equal(h.sheets.length, 2);
    await tap("Load channel settings");
    assert.ok(labels(h).includes("Auto-translate outgoing in this channel · Off"));
    await tap("Auto-translate incoming in this channel · On");
    assert.deepEqual(h.disk.get("ct:overrides:300"), { "channel:10": { incoming: false, outgoing: false } });
    h.hooks.unload();
});

test("iOS retries unread overrides before exposing saved channel settings", async () => {
    const h = mock("ios", { locale: "ko" });
    h.disk.set("ct:overrides:100", { "channel:10": { outgoing: false } });
    const read = h.api.storage.get;
    h.api.storage.get = key => {
        if (key === "ct:overrides:100") throw Error("unavailable");
        return read(key);
    };
    launch(h);
    await drain();
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    assert.match(h.sheets[0].text, /번역기 저장소에 접근하지 못했습니다/);
    assert.ok(!labels(h).includes("서버 설정"));
    await tap("채널 설정 불러오기");
    assert.equal(h.notices.at(-1), "번역기 저장소에 접근하지 못했습니다.");
    h.hooks.schema.status.onPress();
    h.api.storage.get = read;
    h.draws.length = 0;
    await tap("채널 설정 불러오기");
    assert.ok(labels(h).includes("서버 설정"));
    assert.ok(labels(h).includes("이 채널 발신 자동 번역 · 꺼짐"));
    assert.deepEqual(h.draws.filter(item => item?.label).map(item => item.tint), [0xff23a559, 0xff23a559]);
    h.hooks.unload();
});

test("iOS All settings remains open and interactive after initial account discovery", async () => {
    const h = mock("ios");
    const me = Promise.withResolvers();
    h.api.discord.me = () => me.promise;
    launch(h);
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10", currentUserId: null });
    await tap("All settings");
    const settings = h.sheets.at(-1);
    me.resolve({ id: "300" });
    await drain();
    assert.equal(h.sheets.at(-1), settings);
    await tap("Global received auto-translate · On");
    assert.equal(h.values.incoming, false);
    h.hooks.unload();
});

test("iOS account recovery after a channel switch does not reopen old quick settings", async () => {
    const h = mock("ios");
    const me = Promise.withResolvers();
    h.api.discord.me = () => me.promise;
    launch(h);
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10", currentUserId: null });
    h.view("20");
    me.resolve({ id: "300" });
    await drain();
    assert.equal(h.sheets.length, 1);
    await tap("Load channel settings");
    await tap("Ignore this channel");
    assert.deepEqual(h.disk.get("ct:overrides:300"), { "channel:20": { ignored: true } });
    h.hooks.unload();
});

test("iOS pending channel actions cannot change the next account", async () => {
    const h = await start("ios");
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    h.hooks.ready({ user: { id: "300" } });
    await tap("Ignore this channel");
    assert.equal(h.disk.has("ct:overrides:300"), false);
    assert.equal(h.sheets.length, 1);
    h.hooks.unload();
});

for (const method of ["showSheet", "choose"]) test(`iOS ${method} rejection reports a safe error`, async () => {
    const h = await start("ios");
    const tap = mobileMenu(h);
    h.api.ui[method] = async () => { throw Error("host details"); };
    h.hooks.composer.onPress({ channelId: "10" });
    if (method === "choose") await tap("Change channel languages…");
    await drain();
    assert.deepEqual(h.notices, ["Could not open the selection menu."]);
    h.hooks.unload();
});

test("iOS groups channel and server controls with localized effective languages", async () => {
    const h = await start("ios", { locale: "ko", service: "deepl", outTo: "EN-GB" });
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    const tap = mobileMenu(h);
    h.hooks.composer.onPress({ channelId: "10" });
    assert.equal(h.sheets[0].title, "빠른 설정 및 상태");
    assert.ok(h.sheets[0].options.find(item => item.label === "이 채널 무시").danger);
    await tap("채널 언어 설정…");
    assert.ok(labels(h).includes("수신 번역 언어 · 한국어"));
    await tap("한국어로 설정");
    await tap("서버 설정");
    assert.ok(h.sheets.at(-1).options.every(item => item.icon.startsWith("res://ic_mana_")));
    await tap("서버 언어 변경…");
    assert.ok(labels(h).includes("발신 번역 언어 · 영어 (영국)"));
    h.hooks.unload();
});

test("provider controls follow the active service while credentials survive switching", async () => {
    const h = await start("macos", { showAdvanced: true });
    const fields = () => ["deepKey", "fallback", "usage", "azureKey", "region", "endpoint", "confidence"]
        .filter(key => key in h.hooks.schema);
    assert.deepEqual(fields(), ["confidence"]);
    assert.equal(h.hooks.schema.confidence.type, "select");
    assert.deepEqual(h.hooks.schema.confidence.options.map(o => o.value), ["0", "0.5", "0.8", "0.9"]);
    assert.ok(h.hooks.schema.preview && !h.hooks.schema.mobileMode);
    assert.ok(h.hooks.schema.service.options.some(o => o.value === "bing" && o.label === "Bing Translator"));
    h.change("service", "bing");
    await drain();
    assert.deepEqual(fields(), []);
    assert.equal(h.hooks.schema.credentials, undefined);
    h.hooks.schema.status.onPress();
    await drain();
    assert.ok(h.hooks.page.sections.some(section => section.title === "Bing Translator"));
    h.change("service", "deepl");
    await drain();
    assert.deepEqual(fields(), ["deepKey", "fallback", "usage"]);
    h.change("deepKey", "fixture");
    h.change("fallback", true);
    await drain();
    assert.ok(h.hooks.schema.confidence);
    h.change("service", "azure");
    await drain();
    assert.deepEqual(fields(), ["deepKey", "azureKey", "region", "endpoint"]);
    h.change("service", "deepl-pro");
    await drain();
    assert.deepEqual(fields(), ["deepKey", "fallback", "usage", "confidence"]);
    h.change("service", "bing");
    await drain();
    assert.deepEqual(fields(), ["deepKey"]);
    assert.ok(h.hooks.schema.credentials);
    assert.equal(h.values.deepKey, "fixture");
    h.hooks.unload();
});

test("host secret registry retains inactive saved keys and hides only empty ones", async () => {
    const h = await start("macos", { service: "deepl" });
    h.change("deepKey", "fixture");
    h.change("service", "google");
    await drain();
    assert.deepEqual(h.hostSecrets(), ["deepKey"]);
    assert.equal(h.hooks.schema.azureKey, undefined);
    h.change("service", "azure");
    await drain();
    h.change("azureKey", "other");
    h.change("service", "google");
    await drain();
    assert.deepEqual(h.hostSecrets().sort(), ["azureKey", "deepKey"]);
    h.change("deepKey", "");
    await drain();
    assert.equal(h.hooks.schema.deepKey, undefined);
    assert.deepEqual(h.hostSecrets(), ["azureKey"]);
    h.hooks.unload();
});

test("desktop target selects match channel and inherited server overrides after a provider switch", async () => {
    const h = await start("macos");
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    const open = () => h.hooks.composer.onPress({ channelId: "10" });
    const targets = () => h.hooks.page.sections.filter(item => item.type === "select");
    open();
    targets()[0].onChange("ja");
    const buttons = h.hooks.page.sections.flatMap(row => row.buttons ?? []);
    h.api.ui.choose = async ({ options }) => {
        const label = ["Change server languages…", "Outgoing language · English", "Chinese (Traditional)"];
        return options.findIndex(item => label.includes(item.label));
    };
    buttons.find(item => item.label === "Server settings").onPress();
    await drain();
    h.change("service", "deepl");
    await drain();
    open();
    assert.deepEqual(targets().map(section => section.value), ["JA", "ZH-HANT"]);
    for (const section of targets()) assert.ok(section.options.some(option => option.value === section.value));
    h.hooks.unload();
});

test("original accessory preference survives hiding, export and re-enabling replacement", async () => {
    const h = await start("macos", { showAdvanced: true });
    assert.equal(h.values.showOriginal, false);
    h.change("showOriginal", true);
    h.change("replaceMessageContent", false);
    await drain();
    assert.equal(h.hooks.schema.showOriginal, undefined);
    h.hooks.schema.export.onPress();
    assert.equal(JSON.parse(h.copies[0]).showOriginal, true);
    h.change("replaceMessageContent", true);
    await drain();
    assert.equal(h.hooks.schema.showOriginal.type, "switch");
    assert.equal(h.values.showOriginal, true);
    h.hooks.unload();
});

test("collapsed filters survive restart and export includes hidden non-secret settings", async () => {
    const h = await start("ios", { region: "eastus", preview: true, deepKey: "fixture", azureKey: "other" });
    assert.equal(h.values.showAdvanced, false);
    h.change("showAdvanced", true);
    await drain();
    assert.ok(h.hooks.schema.mobileMode && !h.hooks.schema.preview);
    h.change("maxChars", 8);
    h.change("showAdvanced", false);
    await drain();
    h.hooks.unload();
    launch(h);
    await drain();
    assert.equal(h.values.maxChars, undefined);
    h.view("10");
    h.hooks.messageCreate(h.message("1", "Hello world"));
    h.hooks.messageCreate(h.message("2", "Hello"));
    await drain();
    assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Hello"]);
    h.change("showAdvanced", true);
    await drain();
    h.hooks.schema.export.onPress();
    const config = JSON.parse(h.copies[0]);
    assert.deepEqual([config.region, config.preview, config.maxChars, config.showAdvanced], ["eastus", true, 8, true]);
    assert.doesNotMatch(h.copies[0], /deepKey|azureKey|fixture|other/);
    h.hooks.unload();
});
test("provider test button exercises all services without a quota fallback", async () => {
    for (const [service, host] of [["google", "translate.googleapis.com"], ["bing", "www.bing.com"], ["azure", "api.cognitive.microsofttranslator.com"],
        ["deepl", "api-free.deepl.com"], ["deepl-pro", "api.deepl.com"]]) {
        const h = await start("ios", { service, deepKey: "fixture", azureKey: "fixture" });
        let target, arity, body;
        h.api.fetch = async function (url, init) {
            arity = arguments.length;
            target = new URL(url).host;
            if (url === "https://www.bing.com/translator")
                return { ok: true, text: () => 'IG:"x" data-iid="y" params_AbusePreventionHelper=[1,"fixture"]' };
            body = init?.body;
            return { ok: true, json: () => service === "google" ? { sentences: [{ trans: "안녕" }] } :
                service === "azure" || service === "bing" ? [{ translations: [{ text: "안녕" }] }] : { translations: [{ text: "안녕" }] } };
        };
        h.hooks.schema.connection.onPress();
        await drain();
        assert.equal(target, host);
        if (service === "google") assert.equal(arity, 1);
        if (service === "bing") assert.match(body, /^fromLang=en&text=Hello&.*&to=ko&/);
        assert.deepEqual(h.notices, ["Connection successful"]);
        h.hooks.unload();
    }
});
test("Korean account locale updates portable settings and message actions", async () => {
    const h = await start("ios");
    h.hooks.userUpdate({ id: "100", locale: "ko-KR" });
    h.hooks.schema.status.onPress();
    assert.equal(h.hooks.schema.incoming.title, "받은 메시지 자동 번역");
    assert.ok(h.actions.some(item => item.label === "번역하기"));
    assert.match(h.sheets.at(-1).text, /채널을 열면/);
    h.hooks.unload();
});

test("all four language selections survive real select validation on provider changes", async () => {
    const h = await start("macos", { showAdvanced: true, inFrom: "no", inTo: "ja", outFrom: "iw", outTo: "zh-TW" });
    const selections = () => [h.values.inFrom, h.values.inTo, h.values.outFrom, h.values.outTo];
    assert.throws(() => { h.values.inTo = "JA"; }, TypeError);
    assert.throws(() => { h.values.maxEntries = 1; }, TypeError);
    h.change("service", "deepl");
    await drain();
    assert.deepEqual(selections(), ["NB", "JA", "HE", "ZH-HANT"]);
    assert.throws(() => { h.values.deepKey = "fixture"; }, TypeError);
    h.change("inTo", "EN-GB");
    h.change("outTo", "PT-PT");
    h.change("service", "deepl-pro");
    await drain();
    assert.deepEqual(selections(), ["NB", "EN-GB", "HE", "PT-PT"]);
    h.change("service", "google");
    await drain();
    assert.deepEqual(selections(), ["no", "en", "iw", "pt"]);
    h.change("service", "azure");
    await drain();
    assert.deepEqual(selections(), ["no", "en", "iw", "pt"]);
    h.hooks.unload();
});

test("stored DeepL dialects survive plugin startup with validated option lists", async () => {
    const h = await start("macos", { service: "deepl", inTo: "EN-GB", outTo: "PT-PT" });
    assert.deepEqual([h.values.inTo, h.values.outTo], ["EN-GB", "PT-PT"]);
    h.hooks.unload();
});

test("connection and usage checks proceed after a timeout before the old fetch settles", async () => {
    const h = await start("macos", { service: "deepl", deepKey: "fixture", concurrency: 1 });
    const gate = Promise.withResolvers();
    const calls = [];
    let running = 0, peak = 0;
    h.api.fetch = async url => {
        calls.push(url.split("/").at(-1));
        peak = Math.max(peak, ++running);
        if (calls.length === 1) await gate.promise;
        running--;
        return { ok: true, json: () => url.endsWith("usage")
            ? { character_count: 2, character_limit: 10 }
            : { translations: [{ text: "안녕" }] } };
    };
    h.view("10");
    h.hooks.messageCreate(h.message("1", "Hello"));
    await drain();
    h.time.advance(15000);
    await drain();
    h.hooks.messageCreate(h.message("2", "Goodbye"));
    h.hooks.schema.connection.onPress();
    h.hooks.schema.usage.onPress();
    h.hooks.schema.usage.onPress();
    await drain();
    assert.deepEqual(calls, ["translate", "translate", "translate", "usage", "usage"]);
    gate.resolve();
    await drain();
    assert.equal(peak, 2);
    assert.deepEqual(h.notices, ["Connection successful"]);
    assert.deepEqual(h.sheets.map(item => item.text), [
        "Characters used: 2 / 10 (20.0%)\nRemaining: 8", "Characters used: 2 / 10 (20.0%)\nRemaining: 8"
    ]);
    h.hooks.unload();
});

test("non-finite settings use finite request and filter defaults", async () => {
    for (const concurrency of [NaN, Infinity, -Infinity]) {
        const h = await start("macos", { concurrency, maxChars: Infinity, maxLines: NaN });
        h.view("10");
        const gate = Promise.withResolvers();
        const original = h.api.fetch;
        let running = 0;
        h.api.fetch = async url => { running++; await gate.promise; return original(url); };
        h.hooks.messageCreate(h.message("8", "Hello".repeat(500)));
        h.hooks.messageCreate(h.message("9", "Hello\n".repeat(22)));
        for (let i = 0; i < 5; i++) h.hooks.messageCreate(h.message(String(i), `Hello ${i}`));
        await drain();
        assert.equal(running, 4);
        gate.resolve();
        await drain();
        assert.equal(h.requests.length, 5);
        h.hooks.unload();
    }
});

for (const [index, scope] of ["channel", "language", "expired", "account", "all"].entries()) {
    test(`failed ${scope} cache clear reports failure, preserves state and permits retry`, async () => {
        const h = await start("macos", { ttlDays: 1, showAdvanced: true });
        h.view("10");
        h.hooks.messageCreate(h.message("1", "Hello"));
        h.view("20");
        h.hooks.messageCreate(h.message("2", "Goodbye", "20"));
        await drain();
        h.time.advance(3000);
        await drain();
        if (scope === "expired") h.time.advance(86400000);
        if (scope === "all") h.disk.set("ct:cache:300", []);
        const key = "ct:cache:100";
        assert.equal(h.disk.get(key).length, 2);
        const method = scope === "channel" ? "set" : "delete";
        const persist = h.api.storage[method];
        h.api.storage[method] = () => { throw Error("fake disk error"); };
        h.answers.push(index, index);
        h.hooks.schema.cache.onPress();
        await drain();
        assert.deepEqual(h.notices, ["Could not finish clearing the cache. Try again."]);
        assert.equal(h.disk.get(key).length, 2);
        h.api.storage[method] = persist;
        h.hooks.schema.cache.onPress();
        await drain();
        assert.match(h.sheets.at(-1).text, /Entries: 2/);
        assert.equal(h.notices.at(-1), "Cache cleared");
        if (scope === "channel") assert.deepEqual(h.disk.get(key).map(entry => entry.channel), ["10"]);
        else assert.equal(h.disk.has(key), false);
        if (scope === "all") assert.equal(h.disk.has("ct:cache:300"), false);
        h.hooks.unload();
    });
}

function named(h) {
    h.channels.set("10", "11");
    h.channelNames.set("10", { name: "lounge" });
    h.guilds.set("11", { name: "Server Eleven" });
}
const summary = h => h.hooks.page.sections[0].text;

const known = h => h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }, { id: "20" }] });
const openQuick = (h, channelId = "10") => h.hooks.composer.onPress({ channelId });
function countPages(h) {
    const { openPage } = h.api.ui;
    let count = 0;
    h.api.ui.openPage = page => { count++; return openPage(page); };
    return () => count;
}

for (const richPage of [true, false]) test(`desktop ${richPage ? "rich" : "fallback"} status opens immediately and shows resolved names when redrawn`, async () => {
    const h = await start("macos", {}, { richPage });
    named(h);
    known(h);
    openQuick(h);
    assert.match(summary(h), /^Channel: 10\nServer: 11\nIncoming:/);
    await drain();
    openQuick(h);
    assert.match(summary(h), /^Channel: #lounge\nServer: Server Eleven\nIncoming:/);
    h.hooks.unload();
});

test("desktop names keep a known server ID when its name is unavailable", async () => {
    const h = await start();
    named(h);
    known(h);
    h.guilds.clear();
    openQuick(h);
    await drain();
    openQuick(h);
    assert.match(summary(h), /^Channel: #lounge\nServer: 11\n/);
    h.hooks.unload();
});

test("channel navigation and guild discovery never query names; Quick settings caches them", async () => {
    const h = mock("macos");
    h.disk.set("ct:overrides:100", { "guild:11": { outgoing: true } });
    launch(h);
    await drain();
    named(h);
    h.view("10");
    h.view("20");
    h.hooks.guildCreate({ id: "11", channels: [{ id: "20" }] });
    h.view("10");
    await drain();
    assert.deepEqual(h.queries, []);
    await h.send({ content: "Hello" });
    assert.deepEqual(h.queries.map(([query]) => query), ["SELECT k FROM channels WHERE k LIKE ? LIMIT 1"]);
    h.queries.length = 0;
    openQuick(h);
    await drain();
    assert.deepEqual(h.queries.map(([query, id]) => [/FROM (\w+)/.exec(query)[1], id]), [["channels", "10"], ["guilds", "11"]]);
    h.queries.length = 0;
    h.view("20");
    h.view("10");
    openQuick(h);
    await drain();
    assert.match(summary(h), /^Channel: #lounge\nServer: Server Eleven\n/);
    assert.deepEqual(h.queries, []);
    h.hooks.unload();
});

test("a deferred name from the previous account cannot replace the next account's name", async () => {
    const h = await start();
    const sql = h.api.stores.sql, late = Promise.withResolvers();
    h.api.stores.sql = () => late.promise;
    known(h);
    openQuick(h);
    await drain();
    h.api.stores.sql = sql;
    h.hooks.switch("300");
    await drain();
    known(h);
    h.channelNames.set("10", { name: "beta" });
    openQuick(h);
    await drain();
    late.resolve([{ v: JSON.stringify({ name: "alpha" }) }]);
    await drain();
    openQuick(h);
    assert.match(summary(h), /^Channel: #beta\nServer: 11\n/);
    h.hooks.switch("100");
    await drain();
    openQuick(h);
    assert.match(summary(h), /^Channel: 10\n/);
    h.hooks.unload();
});

test("late names never reopen Quick settings after native Back", async () => {
    const h = await start();
    const late = Promise.withResolvers();
    h.api.stores.sql = () => late.promise;
    known(h);
    const pages = countPages(h);
    openQuick(h);
    await drain();
    assert.equal(pages(), 1);
    // Native Back dismisses the page without notifying the plugin.
    late.resolve([{ v: JSON.stringify({ name: "lounge" }) }]);
    await drain();
    assert.equal(pages(), 1);
    openQuick(h);
    assert.match(summary(h), /^Channel: #lounge\n/);
    h.hooks.unload();
});

test("iOS quick settings separates sections and shows cached names without reopening", async () => {
    const h = await start("ios");
    named(h);
    known(h);
    openQuick(h);
    assert.match(h.sheets[0].text, /Channel: 10\nServer: 11\n/);
    await drain();
    assert.equal(h.sheets.length, 1);
    const tap = mobileMenu(h);
    openQuick(h);
    assert.equal(h.sheets[1].text, "── Google Translate ──\nChannel: #lounge\nServer: Server Eleven\n" +
        "Incoming: On · Detect language → Korean\nOutgoing: On · Detect language → English\n\n" +
        "── Cache status ──\nEntries: 0 · Expired: 0\nHits: 0 · Misses: 0");
    assert.ok(h.sheets[1].options.every(item => item.icon));
    await tap("All settings");
    assert.ok(h.sheets[2].options.every(item => item.icon));
    h.hooks.unload();
});

test("language pickers mark the effective channel and server choice", async () => {
    const h = await start("ios", { service: "deepl", outTo: "EN-GB" });
    h.hooks.guildCreate({ id: "11", channels: [{ id: "10" }] });
    const tap = mobileMenu(h);
    const marked = () => labels(h).filter(label => label.startsWith("✓"));
    h.hooks.composer.onPress({ channelId: "10" });
    await tap("Change channel languages…");
    await tap("Received · source · Detect language");
    assert.equal(labels(h)[0], "Use defaults");
    assert.deepEqual(marked(), ["✓ Detect language"]);
    await tap("Use defaults");
    await tap("Server settings");
    await tap("Change server languages…");
    await tap("Outgoing language · English (UK)");
    assert.deepEqual(marked(), ["✓ English (UK)"]);
    await tap("Japanese");
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "guild:11": { outTo: "JA" } });
    h.hooks.unload();
});

test("setting pickers mark the current value on mobile and fallback desktop", async () => {
    const marked = h => labels(h).filter(label => label.startsWith("✓"));
    const phone = await start("ios");
    const tap = mobileMenu(phone);
    phone.hooks.schema.status.onPress();
    await tap("All settings");
    await tap("Translation service · Google Translate");
    assert.deepEqual(marked(phone), ["✓ Google Translate"]);
    await tap("Bing Translator");
    await tap("Translation service · Bing Translator");
    assert.deepEqual(marked(phone), ["✓ Bing Translator"]);
    phone.hooks.unload();

    const mac = await start("macos", { display: "dual" }, { richPage: false });
    mac.hooks.schema.status.onPress();
    button(mac, "All settings").onPress();
    button(mac, "Display mode · Original and translation").onPress();
    assert.deepEqual(marked(mac), ["✓ Original and translation"]);
    mac.hooks.unload();
});

test("Azure details show region and endpoint without leaking a misplaced key", async () => {
    const h = await start("macos", { locale: "ko", service: "azure", azureKey: "fixture" });
    const details = () => {
        h.hooks.schema.status.onPress();
        button(h, "전체 설정").onPress();
        return row(h, "API 키 및 제한").text;
    };
    assert.match(details(), /Azure 구독 키: 설정됨\nAzure 지역: 미설정\nAzure 엔드포인트 \(HTTPS\): https:\/\/api\.cognitive\.microsofttranslator\.com\n/);
    h.change("region", "koreacentral");
    h.change("endpoint", "https://fixture.cognitiveservices.azure.com");
    await drain();
    assert.match(details(), /Azure 지역: koreacentral\n/);
    assert.doesNotMatch(details(), /fixture/);
    h.change("service", "google");
    await drain();
    assert.doesNotMatch(details(), /Azure 지역|엔드포인트/);
    h.hooks.unload();

    const phone = await start("ios", { service: "azure", region: "eastus" });
    const tap = mobileMenu(phone);
    phone.hooks.schema.status.onPress();
    await tap("All settings");
    assert.match(phone.sheets.at(-1).text, /── API keys and limits ──\nDeepL API key: Not configured\nAzure subscription key: Not configured\nAzure region: eastus\nAzure endpoint/);
    phone.hooks.unload();
});

test("rich desktop pages separate channel, global and tool sections with clear emphasis", async () => {
    const h = await start();
    h.hooks.composer.onPress({ channelId: "10" });
    const titles = () => h.hooks.page.sections.map(section => section.title).filter(Boolean);
    assert.deepEqual(titles(), ["Google Translate", "This channel", "Auto-translate incoming in this channel",
        "Auto-translate outgoing in this channel", "Incoming language", "Outgoing language", "Global settings",
        "Global received auto-translate", "Global sent auto-translate", "Preview before sending", "Cache status", "Tools"]);
    const danger = h.hooks.page.sections.find(section => section.buttons?.some(item => item.danger));
    assert.equal(danger.align, "spread");
    assert.ok(danger.buttons.every(item => item.danger));
    button(h, "All settings").onPress();
    assert.equal(row(h, "General").type, "notice");
    assert.match(row(h, "General").text, /shared with the selected provider/);
    assert.equal(button(h, "Test connection").primary, true);
    assert.equal(button(h, "Back to quick settings").primary, true);
    h.hooks.unload();
});

test("rich desktop flags unreadable storage and emphasizes reloading", async () => {
    const h = mock("macos");
    h.api.storage.get = () => { throw Error("unavailable"); };
    launch(h);
    await drain();
    h.hooks.composer.onPress({ channelId: "10" });
    assert.equal(row(h, "General").variant, "danger");
    assert.equal(button(h, "Load channel settings").primary, true);
    h.hooks.unload();
});
