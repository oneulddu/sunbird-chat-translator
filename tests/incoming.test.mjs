import { test } from "node:test";
import assert from "node:assert/strict";
import { start, drain, launch, mock } from "./mock.mjs";

function full(h, id = "1", content = "Hello") {
    return {
        ...h.fullMessage(id, content), edited_timestamp: "2026-01-01T00:01:00Z",
        mentions: [{ id: "777" }], mention_roles: ["88"],
        attachments: [{ id: "456" }], embeds: [{ title: "Embed" }], reactions: [{ count: 1 }],
        referenced_message: { id: "20", content: "quoted" }, components: [{ type: 1 }], flags: 4, type: 19,
        extra: "opaque"
    };
}

function press(h, label, messageId = "1") {
    return h.actions.find(action => action.label === label).onPress({ messageId });
}

async function tick(h) {
    h.time.advance(0);
    await drain();
}

for (const source of ["SQL", "context"]) {
    test(`a delayed restore survives reset and a stale ${source} render`, async () => {
        const h = await start("macos", { maxEntries: 0 });
        const original = h.fullMessage();
        h.cacheMessage(original);
        h.view("10");
        h.hooks.messageCreate(original);
        await drain();
        h.hooks.accessory.render({ messageId: "1", message: h.cached("1") });
        h.deliverUpdates();
        h.change("incoming", false);
        await drain();
        assert.equal(h.cached("1").content, "안녕");
        if (source === "SQL") h.render("1");
        else h.hooks.accessory.render({ messageId: "1", message: h.cached("1") });
        await drain();
        assert.equal(h.render("1").text, "-# English → Korean");
        await press(h, "Translate");
        await drain();
        await press(h, "Hide translation");
        h.hooks.unload();
        assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Hello", "Hello"]);
        assert.deepEqual(h.updates.map(raw => raw.content), ["안녕", "Hello", "안녕", "Hello"]);
        h.deliverUpdates();
        assert.deepEqual(h.cached("1"), original);
    });
}

test("an expired iOS restore remains recoverable after the plugin unloads", async () => {
    const h = await start("ios");
    const original = h.fullMessage();
    h.cacheMessage(original);
    h.view("10");
    h.hooks.messageCreate(original);
    await drain();
    h.deliverUpdates();
    h.hooks.unload();
    h.time.advance(60000);
    h.deliverUpdates();
    assert.equal(h.cached("1").content, "안녕");
    const restarted = mock("ios", { incoming: false });
    restarted.disk.set("ct:replaced", h.disk.get("ct:replaced"));
    restarted.cacheMessage(h.cached("1"));
    launch(restarted);
    await drain();
    restarted.render("1");
    await drain();
    await press(restarted, "Hide translation");
    restarted.deliverUpdates();
    assert.deepEqual(restarted.cached("1"), original);
    restarted.hooks.accessory.render({ messageId: "1", message: restarted.cached("1") });
    restarted.hooks.unload();
    assert.equal(restarted.disk.has("ct:replaced"), false);
});

test("a delivered collapsed body survives expired expansion and restore, with full copy after restart", async () => {
    const h = await start("ios", { collapseAt: 2 });
    const original = h.fullMessage();
    h.api.fetch = async () => ({ ok: true, json: () => ({ src: "en", sentences: [{ trans: "안녕 전체" }] }) });
    h.cacheMessage(original);
    h.view("10");
    h.hooks.messageCreate(original);
    await drain();
    h.deliverUpdates();
    assert.equal(h.cached("1").content, "안녕…");
    h.answers.push(1);
    await press(h, "Translator options…");
    await drain();
    h.hooks.unload();
    assert.deepEqual(h.updates.map(raw => raw.content), ["안녕…", "안녕 전체", "Hello"]);
    h.time.advance(60000);
    h.deliverUpdates();
    assert.equal(h.cached("1").content, "안녕…");

    const restarted = mock("ios", { incoming: false, collapseAt: 2 });
    restarted.disk.set("ct:replaced", h.disk.get("ct:replaced"));
    restarted.cacheMessage(h.cached("1"));
    launch(restarted);
    await drain();
    restarted.render("1");
    await drain();
    assert.equal(restarted.render("1").text, "English → Korean · Collapsed");
    await press(restarted, "Copy translation");
    assert.deepEqual(restarted.copies, ["안녕 전체"]);
    await press(restarted, "Hide translation");
    restarted.deliverUpdates();
    assert.deepEqual(restarted.cached("1"), original);
    assert.deepEqual(restarted.requests, []);
    restarted.hooks.unload();
});

for (const source of ["newer history", "same-revision history", "newer context", "same-revision context"]) {
    test(`${source} supersedes a replacement before Hide and unload`, async () => {
        const h = await start();
        h.view("10");
        h.hooks.messageCreate(full(h));
        await drain();
        const edit = full(h, "1", "Goodbye");
        if (source.startsWith("newer")) edit.edited_timestamp = "2026-01-02T19:00:00Z";
        if (source.endsWith("context")) {
            assert.equal(h.hooks.accessory.render({ messageId: "1", message: edit }), undefined);
        } else {
            h.view("10", [edit]);
            h.render("1");
        }
        await tick(h);
        await press(h, "Hide translation");
        h.hooks.unload();
        assert.deepEqual(h.updates, [{ ...full(h), content: "안녕" }, { ...edit, content: "잘 가" }, edit]);
    });
}

test("a live rewrite clears manual translation and recovery without enabling automatic translation", async () => {
    const h = await start("macos", { incoming: false });
    h.view("10");
    h.hooks.messageCreate(full(h));
    await press(h, "Translate");
    await drain();
    const translated = h.updates[0];
    assert.equal(translated.content, "안녕");
    assert.equal(h.hooks.accessory.render({ messageId: "1", message: full(h, "1", "Goodbye") }), undefined);
    await tick(h);
    assert.equal(h.render("1"), undefined);
    assert.equal(h.hooks.accessory.render({ messageId: "1", message: translated }), undefined);
    h.hooks.unload();
    assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Hello"]);
    assert.deepEqual(h.updates, [translated]);
    assert.equal(h.disk.has("ct:replaced"), false);
});

test("manual lookup translates the current context instead of the remembered same-revision body", async () => {
    const h = await start("macos", { incoming: false });
    h.hooks.messageCreate(full(h));
    const message = full(h, "1", "Goodbye");
    await h.actions.find(action => action.label === "Translate").onPress({ messageId: "1", message });
    await drain();
    h.hooks.unload();
    assert.deepEqual(h.updates, [{ ...message, content: "잘 가" }, message]);
});

test("a newer edit identical to the translation is never mistaken for the old replacement", async () => {
    const h = await start();
    h.view("10");
    h.hooks.messageCreate(full(h));
    await drain();
    const edit = { ...h.updates[0], edited_timestamp: "2026-02-01T00:00:00Z" };
    h.view("10", [edit]);
    h.time.advance(0);
    await drain();
    assert.equal(h.render("1"), undefined);
    h.hooks.unload();
    assert.equal(h.disk.has("ct:replaced"), false);
    assert.equal(h.updates.length, 1);
});

test("account B recovers a shared guild message from its own store, not an ID alone", async () => {
    const h = await start("macos", { incoming: false });
    const original = full(h);
    h.cacheMessage(original);
    h.cacheMessage(original, "300");
    h.hooks.header.onPress({ channelId: "10" });
    h.hooks.messageCreate(original);
    await drain();
    h.deliverUpdates();
    h.hooks.switch("300");
    await drain();
    assert.equal(h.cached("1").content, "안녕");
    h.render("1");
    await drain();
    assert.equal(h.render("1").text, "-# English → Korean");
    await press(h, "Hide translation");
    assert.deepEqual(h.updates.at(-1), original);
    assert.equal(h.requests.length, 1);
    h.hooks.unload();
});

test("account B refreshing the original cannot strand account A's translated store after restore expiry", async () => {
    const h = await start("macos", { incoming: false });
    const original = h.fullMessage();
    h.cacheMessage(original, "100");
    h.cacheMessage(original, "300");
    h.hooks.messageCreate(original);
    await press(h, "Translate");
    await drain();
    h.deliverUpdates();
    assert.equal(h.cached("1").content, "안녕");
    h.hooks.switch("300");
    await drain();
    assert.equal(h.updates.at(-1).content, "Hello");
    h.time.advance(60000);
    h.deliverUpdates();
    assert.equal(h.cached("1").content, "안녕");
    h.cacheMessage(original);
    h.view("10", [original]);
    h.time.advance(0);
    await drain();
    assert.equal(h.render("1"), undefined);
    h.hooks.switch("100");
    await drain();
    assert.equal(h.cached("1").content, "안녕");
    h.render("1");
    await drain();
    assert.equal(h.render("1").text, "-# English → Korean");
    await press(h, "Hide translation");
    h.deliverUpdates();
    assert.deepEqual(h.cached("1"), original);
    assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Hello"]);
    h.hooks.unload();
});

for (const changed of ["id", "content", "edited_timestamp"]) {
    test(`shared recovery rejects a different ${changed} in the foreground account`, async () => {
        const h = mock("macos", { incoming: false });
        h.disk.set("ct:replaced", { "1": { original: "Hello", translated: "안녕", editedTimestamp: null } });
        const other = h.fullMessage("1", "안녕");
        other[changed] = { id: "2", content: "Unrelated", edited_timestamp: "2026-02-01T00:00:00Z" }[changed];
        h.cacheMessage(other);
        launch(h);
        await drain();
        h.render(other.id);
        await drain();
        assert.equal(h.render(other.id), undefined);
        h.hooks.unload();
        assert.deepEqual(h.updates, []);
        assert.deepEqual(h.requests, []);
        if (changed === "edited_timestamp") assert.equal(h.disk.has("ct:replaced"), false);
    });
}

test("Copy translation after recovering a collapsed body uses the full translation without a provider", async () => {
    const h = await start("macos", { collapseAt: 2 });
    h.view("10");
    h.hooks.messageCreate(full(h, "1", "Hello Goodbye"));
    await drain();
    assert.equal(h.updates[0].content, "안녕…");
    const restarted = mock("macos", { collapseAt: 2 });
    restarted.disk.set("ct:replaced", h.disk.get("ct:replaced"));
    restarted.cacheMessage(h.updates[0]);
    launch(restarted);
    await drain();
    restarted.render("1");
    await drain();
    await press(restarted, "Copy translation");
    assert.deepEqual(restarted.copies, ["안녕 잘 가"]);
    restarted.answers.push(1);
    await press(restarted, "Translator options…");
    await drain();
    assert.equal(restarted.updates.at(-1).content, "안녕 잘 가");
    assert.deepEqual(restarted.requests, []);
    restarted.hooks.unload();
    h.hooks.unload();
});

test("enabling channel translation replaces sparse SQLite messages and restores them on hide and unload", async () => {
    const h = await start("macos", { incoming: false, maxEntries: 0 });
    const sparse = {
        id: "1", channel_id: "10", content: "Hello", timestamp: "2026-01-01T00:00:00Z",
        author: { id: "200", username: "guest" }
    };
    const original = {
        ...sparse, edited_timestamp: null, tts: false, mention_everyone: false, pinned: false, type: 0, flags: 0,
        mentions: [], mention_roles: [], attachments: [], embeds: [], components: []
    };
    const translated = { ...original, content: "안녕" };
    h.cacheMessage(sparse);
    h.view("10");
    h.hooks.header.onPress({ channelId: "10" });
    h.render("1");
    await drain();
    await tick(h);
    assert.deepEqual(h.updates, [translated]);
    await press(h, "Hide translation");
    assert.equal(h.disk.get("ct:replaced")["1"].editedTimestamp, null);
    await press(h, "Show translation");
    h.hooks.unload();
    assert.deepEqual(h.updates, [translated, original, translated, original]);

    h.cacheMessage({ ...sparse, content: "안녕" });
    launch(h);
    await drain();
    h.render("1");
    await drain();
    assert.equal(h.render("1").text, "-# English → Korean");
    h.hooks.unload();
    assert.deepEqual(h.updates.at(-1), original);
    assert.equal(h.requests.length, 1);
});

test("missing required fields and invalid defaultable fields force accessory-only translation", async () => {
    const h = await start();
    h.view("10");
    const fields = ["timestamp", "edited_timestamp", "username", "attachments", "embeds", "mentions", "mention_roles",
        "components", "tts", "mention_everyone", "pinned", "type", "flags"];
    for (const [index, field] of fields.entries()) {
        const raw = h.fullMessage(String(index));
        if (field === "username") delete raw.author.username;
        else if (field === "timestamp") delete raw.timestamp;
        else raw[field] = { edited_timestamp: 42, tts: 123, type: Infinity }[field] ?? "bad";
        h.hooks.messageCreate(raw);
    }
    await drain();
    fields.forEach((field, index) => assert.equal(h.render(String(index)).text, "> 안녕\n-# English → Korean", field));
    h.hooks.unload();
    assert.deepEqual(h.updates, []);
});

test("default replacement preserves the complete payload across hide, show, metadata update and unload", async () => {
    const h = await start();
    h.view("10");
    const original = full(h);
    h.hooks.messageCreate(original);
    await drain();
    const translated = { ...original, content: "안녕" };
    assert.equal(original.content, "Hello");
    assert.deepEqual(h.render("1"), { markup: true, text: "-# English → Korean" });
    await press(h, "Hide translation");
    assert.equal(h.disk.get("ct:replaced")["1"].original, "Hello");
    assert.equal(h.render("1"), undefined);
    await press(h, "Show translation");
    h.hooks.messageUpdate({ id: "1", channel_id: "10", pinned: true });
    h.hooks.unload();
    assert.deepEqual(h.updates, [translated, original, translated, { ...original, pinned: true }]);
    assert.deepEqual(h.posts, []);
});

test("original visibility redraws without translating or rewriting the body and preserves recovery", async () => {
    const h = await start("macos", { maxEntries: 0 });
    h.view("10");
    const original = full(h);
    h.hooks.messageCreate(original);
    await drain();
    h.draws.length = 0;
    h.change("showOriginal", true);
    await drain();
    assert.ok(h.draws.includes("1"));
    assert.deepEqual(h.render("1"), { markup: true, text: "> Hello\n-# English → Korean" });
    h.change("showOriginal", false);
    await drain();
    assert.equal(h.render("1").text, "-# English → Korean");
    h.change("showOriginal", true);
    await drain();
    await press(h, "Hide translation");
    assert.equal(h.render("1"), undefined);
    await press(h, "Show translation");
    h.hooks.unload();
    const translated = { ...original, content: "안녕" };
    assert.deepEqual(h.updates, [translated, original, translated, original]);
    assert.equal(h.requests.length, 1);
});

test("a long original alone can expand and collapse without rewriting the short translation", async () => {
    const h = await start("macos", { showOriginal: true, collapseAt: 3 });
    h.view("10");
    h.hooks.messageCreate(full(h));
    await drain();
    assert.equal(h.render("1").text, "> Hel…\n-# Collapsed · Expand from the message menu");
    h.answers.push(1, 1);
    await press(h, "Translator options…");
    await drain();
    assert.equal(h.sheets[0].options[1].label, "Expand fully");
    assert.equal(h.render("1").text, "> Hello\n-# English → Korean");
    await press(h, "Translator options…");
    await drain();
    assert.equal(h.sheets[1].options[1].label, "Collapse");
    assert.deepEqual(h.updates.map(m => m.content), ["안녕"]);
    h.hooks.unload();
});

for (const platform of ["macos", "ios"]) {
    test(`${platform} simple originals conceal multiline spoilers and fenced code even with internal pipes`, async () => {
        const h = await start(platform, { showOriginal: true, simpleMode: true, skipCode: false, collapseAt: 32 });
        h.view("10");
        h.hooks.messageCreate(full(h, "1", "**Hello** ||one\ntwo||\n||```\nsecret || hidden\n```|| public"));
        await drain();
        if (platform === "macos") {
            assert.deepEqual(h.render("1"), { markup: true, text: "> **Hello** ||one||\n> ||two||\n> ||▰▰▰||…" });
            h.answers.push(1);
            await press(h, "Translator options…");
            await drain();
            assert.equal(h.render("1").text, "> **Hello** ||one||\n> ||two||\n> ||▰▰▰|| public");
        } else assert.deepEqual(h.render("1"), { markup: false, text: "│ Hello ▰▰▰\n│ ▰▰▰ public" });
        h.hooks.unload();
    });
}

test("toggle starts original and changes the body without another translation", async () => {
    const h = await start("macos", { display: "toggle" });
    h.view("10");
    h.hooks.messageCreate(full(h));
    await drain();
    assert.deepEqual(h.updates, []);
    assert.equal(h.render("1"), undefined);
    await press(h, "Show translation");
    assert.equal(h.render("1").text, "-# English → Korean");
    await press(h, "Hide translation");
    assert.deepEqual(h.updates.map(m => m.content), ["안녕", "Hello"]);
    assert.equal(h.requests.length, 1);
    h.hooks.unload();
});

for (const [name, settings] of [["compact", { display: "compact", showOriginal: true }], ["simple", { simpleMode: true }]]) {
    test(`${name} replaces complete bodies without an accessory`, async () => {
        const h = await start("macos", settings);
        h.view("10");
        h.hooks.messageCreate(full(h));
        await drain();
        assert.equal(h.updates[0].content, "안녕");
        assert.equal(h.render("1"), undefined);
        h.hooks.unload();
    });
}

for (const mode of ["dual", "disabled", "switch"]) {
    test(`${mode} restores all replaced history and context messages`, async () => {
        const h = await start();
        const messages = [full(h), full(h, "2", "Goodbye")];
        h.view("10", [messages[0]]);
        h.render("1");
        await tick(h);
        h.hooks.accessory.render({ messageId: "2", message: messages[1] });
        await drain();
        await tick(h);
        assert.deepEqual(h.updates, [{ ...messages[0], content: "안녕" }, { ...messages[1], content: "잘 가" }]);
        if (mode === "switch") h.hooks.switch("300");
        else if (mode === "dual") h.change("display", "dual");
        else h.change("replaceMessageContent", false);
        await drain();
        assert.deepEqual(h.updates.slice(2), messages);
        assert.equal(h.disk.get("ct:replaced")["2"].original, "Goodbye");
        if (mode !== "switch") {
            h.hooks.messageCreate(messages[0]);
            await drain();
            assert.equal(h.render("1").text, "> 안녕\n-# English → Korean");
            assert.equal(h.render("1").textColor, mode === "dual" ? undefined : 0x99787878);
        }
        h.hooks.unload();
        assert.equal(h.updates.length, 4);
    });
}

test("partial gateway edits retain omitted metadata for replacement and restore", async () => {
    const h = await start();
    h.view("10");
    const original = full(h);
    h.hooks.messageCreate(original);
    await drain();
    const edit = { id: "1", channel_id: "10", content: "Goodbye", edited_timestamp: "2026-01-02T12:00:00Z", attachments: [] };
    h.hooks.messageUpdate(edit);
    h.time.advance(350);
    await drain();
    await press(h, "Hide translation");
    h.hooks.unload();
    assert.deepEqual(h.updates.slice(1), [{ ...original, ...edit, content: "잘 가" }, { ...original, ...edit }]);
});

test("complete gateway edits omit old optional metadata on replacement and restore", async () => {
    const h = await start();
    h.view("10");
    h.hooks.messageCreate(full(h));
    await drain();
    const edit = { ...h.fullMessage("1", "Goodbye"), edited_timestamp: "2026-01-02T12:00:00Z" };
    h.hooks.messageUpdate(edit);
    h.time.advance(350);
    await drain();
    await press(h, "Hide translation");
    h.hooks.unload();
    assert.deepEqual(h.updates.slice(1), [{ ...edit, content: "잘 가" }, edit]);
});

test("server edits supersede translated bodies and never restore stale content on delete", async () => {
    const h = await start();
    h.view("10");
    h.hooks.messageCreate(full(h));
    await drain();
    const edit = { ...full(h, "1", "Goodbye"), edited_timestamp: "2026-01-02T12:00:00Z", attachments: [] };
    h.hooks.messageUpdate(edit);
    h.time.advance(350);
    await drain();
    await press(h, "Hide translation");
    assert.deepEqual(h.updates.slice(1), [{ ...edit, content: "잘 가" }, edit]);
    await press(h, "Show translation");
    h.hooks.messageDelete({ id: "1" });
    h.hooks.unload();
    assert.equal(h.updates.at(-1).content, "잘 가");
    assert.equal(h.disk.has("ct:replaced"), false);
});

test("crash recovery recognizes translated SQLite rows without automatic translation or a translation cache", async () => {
    const before = await start("macos", { maxEntries: 0 });
    before.view("10");
    before.hooks.messageCreate(full(before));
    await drain();
    const h = mock("macos", { incoming: false });
    h.disk.set("ct:replaced", before.disk.get("ct:replaced"));
    h.cacheMessage(before.updates[0]);
    launch(h);
    await drain();
    h.render("1");
    await drain();
    assert.equal(h.render("1").text, "-# English → Korean");
    await press(h, "Hide translation");
    assert.deepEqual(h.updates, [full(h)]);
    assert.deepEqual(h.requests, []);
    h.deliverUpdates();
    h.hooks.accessory.render({ messageId: "1", message: h.cached("1") });
    h.hooks.unload();
    assert.equal(h.disk.get("ct:replaced")["1"].original, "Hello");
});

test("only clearing all accounts removes unconfirmed shared recovery records", async () => {
    const h = mock("macos", { showAdvanced: true });
    const records = { "1": { original: "Hello", translated: "안녕", editedTimestamp: null } };
    h.disk.set("ct:replaced", records);
    launch(h);
    await drain();
    h.answers.push(3, 4);
    h.hooks.schema.cache.onPress();
    await drain();
    assert.deepEqual(h.disk.get("ct:replaced"), records);
    h.hooks.schema.cache.onPress();
    await drain();
    assert.equal(h.disk.has("ct:replaced"), false);
    h.hooks.unload();
});

test("recovery is bounded without dropping live originals", async () => {
    const h = await start();
    h.view("10");
    for (let i = 1; i <= 201; i++) h.hooks.messageCreate(full(h, String(i)));
    await drain();
    h.time.advance(1000);
    await drain();
    const entries = h.disk.get("ct:replaced");
    assert.equal(Object.keys(entries).length, 200);
    assert.equal(entries["1"], undefined);
    assert.equal(entries["201"].original, "Hello");
    h.hooks.unload();
    assert.equal(h.updates.filter(item => item.content === "Hello").length, 201);
    assert.deepEqual(h.disk.get("ct:replaced"), entries);
});

test("incomplete messages, unavailable or rejected local updates and saved-key matches stay accessory-only", async () => {
    const h = await start("macos", { deepKey: "fixture/key" });
    h.view("10");
    h.hooks.messageCreate(h.message("1", "Hello"));
    h.hooks.messageCreate(full(h, "2", "Hello fixture%2Fkey"));
    await drain();
    h.api.messages.updateLocal = undefined;
    h.hooks.messageCreate(full(h, "3"));
    await drain();
    h.api.messages.updateLocal = () => false;
    h.hooks.messageCreate(full(h, "4"));
    await drain();
    for (const id of ["1", "2", "3", "4"]) assert.equal(h.render(id).textColor, 0x99787878);
    h.hooks.unload();
    assert.deepEqual(h.updates, []);
    assert.doesNotMatch(JSON.stringify([...h.disk]), /fixture/);
});

test("inline spoiler boundaries remain closed while collapsed and expanded", async () => {
    const h = await start("macos", { collapseAt: 14 });
    h.view("10");
    h.hooks.messageCreate(full(h, "1", "Hello ||first\nsecond|| public"));
    await drain();
    assert.equal(h.updates[0].content, "안녕 ||first||\n||sec||…");
    assert.equal(h.render("1").text, "-# English → Korean · Collapsed");
    h.answers.push(1);
    await press(h, "Translator options…");
    await drain();
    assert.equal(h.updates[1].content, "안녕 ||first||\n||second|| public");
    h.hooks.unload();
});

test("inline truncation protects fenced spoilers, inline code and open code blocks", async () => {
    const h = await start("macos", { skipCode: false, collapseAt: 14 });
    h.view("10");
    h.hooks.messageCreate(full(h, "1", "Hello ||```\nsecret || hidden\n```||"));
    h.hooks.messageCreate(full(h, "2", "Hello `sensitive code` Goodbye"));
    h.hooks.messageCreate(full(h, "3", "Hello\n```js\nabcdefghi\n```"));
    await drain();
    assert.deepEqual(h.updates.map(m => m.content), ["안녕 ||▰▰▰||…", "안녕…", "안녕\n```js\nabcde\n```\n…"]);
    h.hooks.unload();
});

test("gateway edits debounce real content, ignore unrelated events; delete/bulk clean up", async () => {
    const h = await start();
    h.view("10");
    const create = h.message("1", "Hello");
    h.hooks.messageCreate(create);
    await drain();
    assert.match(h.render("1").text, /안녕/);
    h.hooks.messageUpdate({ id: "1", channel_id: "10", pinned: true });
    h.hooks.messageUpdate({ ...create, pinned: true });
    h.time.advance(500);
    await drain();
    assert.equal(h.requests.length, 1);
    h.hooks.messageUpdate({ id: "1", channel_id: "10", content: "Hello again" });
    h.hooks.messageUpdate({ id: "1", channel_id: "10", content: "Goodbye" });
    h.time.advance(500);
    await drain();
    assert.equal(h.requests.length, 2);
    assert.match(h.render("1").text, /잘 가/);
    h.hooks.messageDelete({ id: "1" });
    assert.equal(h.render("1"), undefined);
    h.hooks.messageCreate(h.message("2", "Hello"));
    h.hooks.messageCreate(h.message("3", "Hello"));
    await drain();
    h.hooks.messageDeleteBulk({ ids: ["2", "3"] });
    assert.equal(h.render("2"), undefined);
    assert.equal(h.render("3"), undefined);
    h.hooks.unload();
});

test("informative auto filters show only muted reasons and never replace the original", async () => {
    const h = await start("macos", { showFailureReasons: true, maxChars: 10, maxLines: 1 });
    h.view("10");
    h.hooks.messageCreate(full(h, "1", "Hello and Goodbye"));
    h.hooks.messageCreate(full(h, "2", "Hello\nHi"));
    h.hooks.messageCreate(full(h, "3", "```\ncode\n```"));
    assert.deepEqual(["1", "2", "3"].map(id => h.render(id).text),
        ["-# Character limit exceeded", "-# Line limit exceeded", "-# Skipped code block"]);
    assert.deepEqual(h.requests, []);
    assert.deepEqual(h.updates, []);
    h.hooks.unload();
});

test("provider details stay private in failure accessories and manual errors remain toasts", async () => {
    const h = await start("macos", { showAdvanced: true });
    h.view("10");
    h.api.fetch = async () => { throw Error("untrusted detail"); };
    h.hooks.messageCreate(full(h));
    await drain();
    assert.equal(h.render("1"), undefined);
    h.change("showFailureReasons", true);
    await drain();
    h.hooks.messageCreate(full(h, "2"));
    await drain();
    assert.equal(h.render("2").text, "-# Service unavailable");
    h.api.fetch = async () => ({ ok: false, status: 456 });
    h.hooks.messageCreate(full(h, "3"));
    await drain();
    assert.equal(h.render("3").text, "-# Quota exceeded");
    await press(h, "Translate", "2");
    await drain();
    assert.deepEqual(h.notices, ["Quota exceeded"]);
    assert.deepEqual(h.updates, []);
    h.hooks.unload();
});

test("timed out auto requests show a reason without displaying late results", async () => {
    const h = await start("macos", { showFailureReasons: true });
    h.view("10");
    const gate = Promise.withResolvers();
    h.api.fetch = () => gate.promise;
    h.hooks.messageCreate(full(h));
    h.time.advance(15000);
    await drain();
    gate.resolve({ ok: true, json: () => ({ sentences: [{ trans: "안녕" }] }) });
    await drain();
    assert.equal(h.render("1").text, "-# Request timed out");
    assert.deepEqual(h.updates, []);
    h.hooks.unload();
});

test("Google confidence presets and legacy numeric settings gate low-confidence results", async () => {
    for (const [confidence, accepted] of [["0", true], ["0.5", true], ["0.8", true], ["0.9", false], [.85, false], [.9, false]]) {
        const h = await start("macos", { showAdvanced: true, confidence, showFailureReasons: true });
        h.view("10");
        h.api.fetch = async () => ({ ok: true, json: () => ({ src: "en", confidence: .8, sentences: [{ trans: "안녕" }] }) });
        h.hooks.messageCreate(full(h));
        await drain();
        assert.equal(h.render("1").text, accepted ? "-# English → Korean" : "-# Low Google confidence");
        assert.equal(h.updates.length, accepted ? 1 : 0);
        h.hooks.unload();
    }
});

test("marker filtering defaults on and can be disabled independently", async () => {
    const h = await start("macos", { showAdvanced: true });
    h.view("10");
    h.hooks.messageCreate(full(h, "1", "Hello\n-# (translated)"));
    await drain();
    assert.deepEqual(h.requests, []);
    h.change("skipTranslated", false);
    await drain();
    h.hooks.messageCreate(full(h, "2", "Hello\n-# (translated)"));
    await drain();
    assert.equal(h.updates[0].content, "안녕\n-# (translated)");
    h.hooks.unload();
});
test("history waits for visibility and drains decimal snowflakes newest first, one per tick", async () => {
    const h = await start();
    const ids = ["999", "1000000000000000001", "1000", "1000000000000000002"];
    const rows = Array.from({ length: 40 }, (_, i) => h.message(String(i), "Hidden"));
    h.view("10", rows.concat(ids.map(id => h.message(id, "Hello" + id))));
    await tick(h);
    assert.deepEqual(h.requests, []);
    for (const id of [...ids, ids[1], "3"]) h.render(id);
    h.hooks.messageDelete({ id: "3" });
    assert.deepEqual(h.requests, []);
    for (const [i, id] of [ids[3], ids[1], ids[2], ids[0]].entries()) {
        await tick(h);
        assert.equal(h.requests.length, i + 1);
        assert.equal(h.requests[i].split("&q=")[1], "Hello" + id);
    }
    h.render("4");
    h.hooks.switch("300");
    await tick(h);
    assert.equal(h.requests.length, 4);
    assert.deepEqual(h.queries, []);
    h.hooks.unload();
});

test("history arriving during a visible SQL lookup translates the current row once without a second render", async () => {
    const h = await start();
    const sql = Promise.withResolvers();
    h.api.stores.sql = () => sql.promise;
    assert.equal(h.render("4"), undefined);
    const current = full(h, "4", "Goodbye");
    h.view("10", [current]);
    sql.resolve([{ v: JSON.stringify(full(h, "4", "Hello")) }]);
    await drain();
    await tick(h);
    await tick(h);
    assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Goodbye"]);
    assert.ok(h.draws.includes("4"));
    h.hooks.unload();
    assert.deepEqual(h.updates, [{ ...current, content: "잘 가" }, current]);
});

test("history returns immediately; missing mobile context loads SQLite and redraws", async () => {
    const h = await start("ios");
    assert.equal(h.hooks.response({ path: "/channels/10/messages?limit=50", status: 200, json: () => [h.message("4", "Hello")] }), undefined);
    assert.equal(h.requests.length, 0);
    assert.equal(h.render("4"), undefined);
    await tick(h);
    assert.deepEqual(h.render("4"), { markup: false, text: "│ 안녕\nEnglish → Korean" });
    h.sql.set("%:00000000000000000005", h.message("5", "Goodbye"));
    assert.equal(h.render("5"), undefined);
    await drain();
    await tick(h);
    assert.match(h.render("5").text, /잘 가/);
    assert.ok(h.draws.includes("5"));
    h.hooks.unload();
});
test("manual translation, toggle, copy use synchronous visibility", async () => {
    const h = await start("macos", { incoming: false, display: "dual" });
    h.hooks.messageCreate(h.message("7", "Hello"));
    const ctx = { messageId: "7" };
    const action = name => h.actions.find(action => action.label === name);
    const visible = () => h.actions.filter(item => item.visible(ctx)).map(item => item.label);
    for (const item of h.actions) assert.equal(typeof item.visible(ctx), "boolean");
    assert.deepEqual(visible(), ["Translate", "Translator options…"]);
    await action("Translate").onPress(ctx);
    await drain();
    assert.deepEqual(h.render("7"), { markup: true, text: "> 안녕\n-# English → Korean" });
    assert.deepEqual(visible(), ["Copy translation", "Hide translation", "Translator options…"]);
    await action("Translator options…").onPress(ctx);
    const options = h.sheets[0].options;
    assert.ok(options.every(item => item.icon && !/expand|collapse|hide/i.test(item.label)));
    assert.equal(options.filter(item => item.danger).length, 3);
    await action("Copy translation").onPress(ctx);
    assert.deepEqual(h.copies, ["안녕"]);
    assert.equal(h.notices.at(-1), "Copied");
    await action("Hide translation").onPress(ctx);
    assert.deepEqual(visible(), ["Show translation", "Translator options…"]);
    assert.equal(h.render("7"), undefined);
    await action("Show translation").onPress(ctx);
    assert.match(h.render("7").text, /안녕/);
    h.hooks.unload();
});
test("long translations expand and collapse without quoting fenced code or breaking the footer", async () => {
    const h = await start("macos", { display: "translated", collapseAt: 2, skipCode: false });
    h.view("10");
    h.hooks.messageCreate(h.message("7", "Hello\n\n```js\nx\n```\nGoodbye"));
    await drain();
    assert.deepEqual(h.render("7"), { markup: true, textColor: 0x99787878,
        text: "> 안녕…\n-# Collapsed · Expand from the message menu" });
    const menu = h.actions.find(item => item.label === "Translator options…");
    h.answers.push(1);
    await menu.onPress({ messageId: "7" });
    await drain();
    assert.equal(h.sheets[0].options[1].label, "Expand fully");
    assert.equal(h.render("7").text, "> 안녕\n> \n```js\nx\n```\n> 잘 가\n-# English → Korean");
    await menu.onPress({ messageId: "7" });
    assert.equal(h.sheets[1].options[1].label, "Collapse");
    h.hooks.unload();
});
test("desktop spoilers close on every line, including a truncated continuation", async () => {
    const h = await start("macos", { collapseAt: 14, simpleMode: true });
    h.view("10");
    h.hooks.messageCreate(h.message("1", "Hello ||first\nsecond|| public"));
    await drain();
    assert.equal(h.render("1").text, "> 안녕 ||first||\n> ||sec||…\n-# Collapsed · Expand from the message menu");
    h.answers.push(1);
    await h.actions.find(item => item.label === "Translator options…").onPress({ messageId: "1" });
    await drain();
    assert.equal(h.render("1").text, "> 안녕 ||first||\n> ||second|| public");
    h.hooks.unload();
});

test("desktop conceals fenced spoiler code before block parsing, collapsed and expanded", async () => {
    const h = await start("macos", { collapseAt: 24, simpleMode: true, skipCode: false });
    h.view("10");
    h.hooks.messageCreate(h.message("1", "Hello ||```\nsecret || hidden\n```|| public"));
    await drain();
    assert.equal(h.render("1").text, "> 안녕 ||▰▰▰||…\n-# Collapsed · Expand from the message menu");
    h.answers.push(1);
    await h.actions.find(item => item.label === "Translator options…").onPress({ messageId: "1" });
    await drain();
    assert.equal(h.render("1").text, "> 안녕 ||▰▰▰|| public");
    h.hooks.unload();
});

test("mobile prose tildes do not expose the following spoiler", async () => {
    const h = await start("ios", { showOriginal: true, simpleMode: true });
    h.view("10");
    h.hooks.messageCreate(full(h, "1", "Hello~~~ ||secret||"));
    await drain();
    assert.equal(h.render("1").text, "│ Hello~~~ ▰▰▰");
    h.hooks.unload();
});

for (const display of ["translated", "dual"]) {
    test(`mobile ${display} preserves code pipes without exposing subsequent spoilers`, async () => {
        const h = await start("ios", { showOriginal: true, simpleMode: true, display, skipCode: false });
        h.view("10");
        h.hooks.messageCreate(full(h, "1", "Hello `a || b` ||secret||\n```\nc || d\n```\n||hidden||"));
        await drain();
        assert.equal(h.render("1").text, display === "translated"
            ? "│ Hello a || b ▰▰▰\n│ c || d\n│ ▰▰▰"
            : "│ 안녕 a || b ▰▰▰\n│ c || d\n│ ▰▰▰");
        h.hooks.unload();
    });
}

test("mobile plain cards keep literal symbols and code, mask trailing spoilers and copy full markdown", async () => {
    const h = await start("ios", { simpleMode: true, skipCode: false });
    h.view("10");
    const raw = "Hello foo__bar 2 ** 3 ***both* bold** [link](https://e.org) `**raw**`\n```js\n**x**\n``` ||secret|| end";
    h.hooks.messageCreate(h.message("1", raw));
    await drain();
    assert.equal(h.render("1").text, "│ 안녕 foo__bar 2 ** 3 both bold link **raw**\n│ **x** ▰▰▰ end");
    await press(h, "Copy translation");
    assert.deepEqual(h.copies, [raw.replace("Hello", "안녕")]);
    h.hooks.unload();
});

test("mobile simple mode removes markup and language detail while preserving spoiler privacy", async () => {
    const h = await start("ios", { simpleMode: true });
    h.view("10");
    h.hooks.messageCreate(h.message("1", "**Hello**\n||Goodbye||"));
    await drain();
    assert.equal(h.render("1").text, "│ 안녕\n│ ▰▰▰");
    h.hooks.unload();
});
test("channel override and cache are account isolated across switches and restart", async () => {
    const h = await start("macos", { incoming: false });
    h.hooks.header.onPress({ channelId: "10" });
    h.hooks.messageCreate(h.message("1", "Hello"));
    await drain();
    assert.match(h.render("1").text, /안녕/);
    h.hooks.switch("300");
    await drain();
    h.hooks.messageCreate(h.message("2", "Hello"));
    await drain();
    assert.equal(h.render("2"), undefined);
    h.hooks.switch("100");
    await drain();
    h.hooks.unload();
    assert.ok(h.removed() > 0);
    launch(h);
    await drain();
    h.hooks.messageCreate(h.message("3", "Hello"));
    await drain();
    assert.match(h.render("3").text, /안녕/);
    assert.equal(h.requests.length, 1);
    h.hooks.unload();
});
test("secret settings are excluded from export, logs, errors and persisted data", async () => {
    const h = await start("ios", { showAdvanced: true, service: "deepl", deepKey: "  fixture/AB  ", azureKey: "fixture/CD", region: "fixture%2FAB" });
    const sensitive = "fixture/AB fixture%2FAB fixture/CD fixture%2fCD";
    assert.equal(h.hooks.schema.deepKey.type, "secret");
    h.hooks.schema.export.onPress();
    for (const [fetch, warning] of [
        [() => { throw new TypeError(sensitive); }, /fetch.*TypeError/],
        [async () => { throw Error(sensitive); }, /fetch/],
        [async () => ({ ok: false, status: 403, statusText: sensitive }), /HTTP 403/],
        [async () => ({ ok: true, json() { throw new SyntaxError(sensitive); } }), /invalid JSON/]
    ]) {
        h.api.fetch = fetch;
        const next = h.logs.length;
        h.hooks.schema.connection.onPress();
        await drain();
        assert.match(h.logs[next]?.[0], warning);
    }
    assert.equal(JSON.parse(h.copies[0]).service, "deepl");
    h.hooks.unload();
    assert.doesNotMatch(JSON.stringify([h.logs, h.copies, h.notices, [...h.disk]]), /fixture|deepKey|azureKey/);
});

test("unopened gateway traffic does not change active controls or translate until viewed", async () => {
    const h = await start();
    h.view("10");
    const hidden = h.message("8", "Hello", "20");
    h.hooks.messageCreate(hidden);
    h.hooks.messageUpdate({ ...hidden, content: "Goodbye" });
    h.time.advance(350);
    await drain();
    assert.deepEqual(h.requests, []);
    h.hooks.schema.status.onPress();
    await drain();
    assert.match(h.hooks.page.sections[0].text, /^Channel: 10\n/);
    assert.equal(h.render("8"), undefined);
    await tick(h);
    assert.match(h.render("8").text, /잘 가/);
    h.hooks.header.onPress({ channelId: null });
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "channel:20": { incoming: false } });
    h.hooks.unload();
});

test("history revisiting an already remembered live row enables translation", async () => {
    const h = await start();
    const message = h.message("9", "Hello", "30");
    h.hooks.messageCreate(message);
    await drain();
    assert.equal(h.requests.length, 0);
    h.view("30", [message]);
    assert.equal(h.render("9"), undefined);
    await tick(h);
    assert.match(h.render("9").text, /안녕/);
    h.hooks.unload();
});

function conflictingRenders(h) {
    const first = Promise.withResolvers();
    const last = Promise.withResolvers();
    h.api.stores.sql = async (_, pattern) => pattern.endsWith("1") ? first.promise : last.promise;
    h.view("5");
    h.render("1");
    h.render("2");
    return {
        first: () => first.resolve([{ v: JSON.stringify(h.message("1", "Hello", "10")) }]),
        last: (channel = "20") => last.resolve(channel ? [{ v: JSON.stringify(h.message("2", "Goodbye", channel)) }] : [])
    };
}

for (const order of ["10 then 20", "20 then 10"]) {
    test(`last desktop accessory render owns the view when SQL completes ${order}`, async () => {
        const h = await start();
        const sql = conflictingRenders(h);
        h.hooks.messageCreate(h.message("3", "Previous channel", "5"));
        await drain();
        assert.deepEqual(h.requests, []);
        if (order === "10 then 20") {
            sql.first();
            await drain();
            assert.deepEqual(h.requests, []);
            sql.last();
        } else {
            sql.last();
            await drain();
            sql.first();
        }
        await drain();
        await tick(h);
        h.hooks.schema.status.onPress();
        assert.match(h.hooks.page.sections[0].text, /^Channel: 20\n/);
        h.hooks.messageCreate(h.message("4", "Background", "10"));
        await drain();
        assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Goodbye"]);
        h.hooks.unload();
    });
}

test("render reusing an in-flight message lookup reclaims ownership without duplicate translation", async () => {
    const h = await start();
    const sql = conflictingRenders(h);
    h.render("1");
    sql.last();
    await drain();
    assert.deepEqual(h.requests, []);
    sql.first();
    await drain();
    await tick(h);
    h.hooks.schema.status.onPress();
    assert.match(h.hooks.page.sections[0].text, /^Channel: 10\n/);
    assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Hello"]);
    h.hooks.unload();
});

test("same-channel accessory rows can join the committed view regardless of completion order", async () => {
    for (const earlierFirst of [true, false]) {
        const h = await start();
        const sql = conflictingRenders(h);
        if (earlierFirst) {
            sql.first();
            await drain();
            assert.deepEqual(h.requests, []);
            sql.last("10");
        } else {
            sql.last("10");
            await drain();
            sql.first();
        }
        await drain();
        await tick(h);
        assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Goodbye"]);
        await tick(h);
        assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Goodbye", "Hello"]);
        h.hooks.unload();
    }
});

test("missing latest SQL row discards earlier held rows instead of authorizing a stale view", async () => {
    const h = await start();
    const sql = conflictingRenders(h);
    sql.first();
    await drain();
    sql.last(null);
    await drain();
    h.hooks.messageCreate(h.message("3", "Background", "10"));
    h.view("10");
    await drain();
    assert.deepEqual(h.requests, []);
    h.hooks.unload();
});

test("repeated explicit history view supersedes unresolved SQL even when channel stays the same", async () => {
    const h = await start();
    const sql = conflictingRenders(h);
    h.view("5");
    sql.first();
    sql.last();
    await drain();
    h.hooks.schema.status.onPress();
    await drain();
    assert.match(h.hooks.page.sections[0].text, /^Channel: 5\n/);
    assert.deepEqual(h.requests, []);
    h.hooks.unload();
});

test("accessory translation rechecks visibility after delayed guild authorization", async () => {
    const h = await start();
    h.disk.set("ct:overrides:300", { "guild:11": { incoming: true } });
    h.hooks.switch("300");
    await drain();
    const guild = Promise.withResolvers();
    const message = { ...h.message("1", "Hello", "10"), guild_id: undefined };
    h.api.stores.sql = async query => /FROM channels/.test(query) ? guild.promise : [{ v: JSON.stringify(message) }];
    h.render("1");
    await drain();
    await tick(h);
    h.view("20");
    guild.resolve([{ k: "00000000000000000011:00000000000000000010" }]);
    await drain();
    assert.deepEqual(h.requests, []);
    h.hooks.unload();
});

test("late accessory SQL cannot move the active view back or authorize stale-channel traffic", async () => {
    const h = await start();
    const lookup = Promise.withResolvers();
    h.api.stores.sql = () => lookup.promise;
    h.view("10");
    h.render("1");
    h.view("20");
    lookup.resolve([{ v: JSON.stringify(h.message("1", "Hello", "10")) }]);
    await drain();
    h.hooks.schema.status.onPress();
    await drain();
    assert.match(h.hooks.page.sections[0].text, /^Channel: 20\n/);
    h.hooks.messageCreate(h.message("2", "Goodbye", "10"));
    await drain();
    assert.deepEqual(h.requests, []);
    h.hooks.unload();
});

test("idle automatic translation performs no accessory SQL; manual invocation still loads cached content", async () => {
    const h = await start("ios", { incoming: false });
    h.sql.set("%:00000000000000000005", h.message("5", "Hello"));
    h.render("5");
    h.render("6");
    await drain();
    assert.deepEqual(h.queries, []);
    await h.actions.find(action => action.label === "Translate").onPress({ messageId: "5" });
    await drain();
    assert.match(h.render("5").text, /안녕/);
    h.hooks.unload();
});

test("manual translation never authorizes future edits when automatic policy disallows them", async () => {
    for (const incoming of [false, true]) {
        const h = await start("macos", { incoming });
        if (incoming) {
            h.disk.set("ct:overrides:300", { "user:200": { ignored: true } });
            h.hooks.switch("300");
            await drain();
        }
        h.view("10");
        h.hooks.messageCreate(h.message("7", "Hello"));
        await h.actions.find(action => action.label === "Translate").onPress({ messageId: "7" });
        await drain();
        assert.match(h.render("7").text, /안녕/);
        h.hooks.messageUpdate(h.message("7", "Goodbye"));
        h.time.advance(350);
        await drain();
        assert.equal(h.render("7"), undefined);
        await drain();
        assert.equal(h.requests.length, 1);
        h.hooks.unload();
    }
});

test("server ignore restored through channel keys after switch blocks cached and REST messages", async () => {
    const h = await start();
    h.hooks.guildCreate({ id: "90", channels: [{ id: "10" }] });
    h.disk.set("ct:overrides:300", { "guild:11": { ignored: true } });
    h.hooks.switch("300");
    await drain();
    h.channels.set("10", "11");
    const message = { ...h.message("1", "Hello"), guild_id: undefined };
    h.view("10", [message, { ...message, id: "2" }]);
    h.render("1");
    await tick(h);
    h.sql.set("%:00000000000000000003", { ...message, id: "3" });
    h.render("3");
    await drain();
    await tick(h);
    assert.equal(h.queries.filter(([q]) => /FROM channels/.test(q)).length, 1);
    assert.deepEqual(h.requests, []);
    h.hooks.unload();
});

test("explicit guild opt-in covers background channel and language after restart; absent metadata fails closed", async () => {
    const h = await start("macos", { incoming: false });
    h.hooks.unload();
    h.disk.set("ct:overrides:100", { "guild:11": { incoming: true, inTo: "ja" } });
    h.channels.set("10", "11");
    launch(h);
    await drain();
    h.hooks.messageCreate({ ...h.message("1", "Hello"), guild_id: undefined });
    await drain();
    assert.match(h.requests[0], /tl=ja&/);
    h.change("incoming", true);
    await drain();
    h.view("20", [{ ...h.message("2", "Goodbye", "20"), guild_id: undefined }]);
    h.render("2");
    await tick(h);
    assert.equal(h.requests.length, 1);
    h.hooks.unload();
});

test("rejected unchanged, same-language and low-confidence automatic results do not enter cache", async () => {
    const h = await start("macos", { confidence: .7 });
    h.view("10");
    const responses = [
        { src: "en", sentences: [{ trans: "Hello" }] },
        { src: "ko", sentences: [{ trans: "안녕" }] },
        { src: "en", confidence: .1, sentences: [{ trans: "안녕" }] }
    ];
    h.api.fetch = async () => ({ ok: true, json: () => responses.shift() });
    for (const [index, input] of ["Hello", "Goodbye", "Hi"].entries())
        h.hooks.messageCreate(h.message(String(index), input));
    await drain();
    assert.equal(responses.length, 0);
    h.hooks.unload();
    assert.equal(h.disk.has("ct:cache:100"), false);
});
