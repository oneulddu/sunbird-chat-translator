import { test } from "node:test";
import assert from "node:assert/strict";
import { start, mock, launch, drain } from "./mock.mjs";

for (const phase of ["startup", "account switch"]) {
    test(`unread ignore policy at ${phase} blocks automatic translation and writes until safe merge`, async () => {
        const h = mock("macos", { incoming: true, outgoing: true });
        const account = phase === "startup" ? "100" : "300";
        const key = `ct:overrides:${account}`;
        h.disk.set(key, { "user:200": { ignored: true } });
        const read = h.api.storage.get;
        h.api.storage.get = name => {
            if (name === key) throw Error("sensitive failure details");
            return read(name);
        };
        launch(h);
        await drain();
        if (phase === "account switch") {
            h.hooks.switch(account);
            await drain();
        }
        h.view("10");
        h.hooks.messageCreate(h.fullMessage());
        h.shortcuts.find(item => item.alt).run();
        assert.equal(await h.send({ content: "Goodbye" }), undefined);
        await drain();
        assert.deepEqual(h.requests, []);
        const add = () => h.hooks.command.execute("ignore channel 12", { channelId: "10" });
        h.notices.length = 0;
        add();
        assert.deepEqual(h.notices, ["Could not access translator storage."]);
        assert.deepEqual(h.disk.get(key), { "user:200": { ignored: true } });
        h.api.storage.get = read;
        add();
        assert.deepEqual(h.disk.get(key), { "user:200": { ignored: true }, "channel:12": { ignored: true } });
        h.hooks.messageCreate(h.fullMessage("2", "Goodbye"));
        h.hooks.messageCreate({ ...h.fullMessage("3", "Hello"), author: { id: "201", username: "other" } });
        await drain();
        assert.deepEqual(h.requests.map(url => url.split("&q=")[1]), ["Hello"]);
        h.hooks.unload();
    });
}

test("an account storage read failure invalidates old work and rules before accepting new actions", async () => {
    const h = await start("macos", { incoming: false });
    h.hooks.header.onPress({ channelId: "10" });
    const pending = Promise.withResolvers();
    const fetch = h.api.fetch;
    h.api.fetch = () => pending.promise;
    h.hooks.messageCreate(h.fullMessage());
    await drain();
    const read = h.api.storage.get;
    h.api.storage.get = () => { throw Error("sensitive failure details"); };
    h.hooks.switch("300");
    h.api.storage.get = read;
    h.api.fetch = fetch;
    pending.resolve({ ok: true, json: () => ({ sentences: [{ trans: "stale" }] }) });
    await drain();
    h.hooks.messageCreate(h.fullMessage("2", "Goodbye"));
    await drain();
    assert.deepEqual(h.updates, []);
    assert.deepEqual(h.requests, []);
    assert.ok(h.logs.length && h.logs.every(([warning]) => warning === "Could not access translator storage."));
    h.hooks.header.onPress({ channelId: "10" });
    assert.deepEqual(h.disk.get("ct:overrides:300"), { "channel:10": { incoming: true } });
    h.hooks.unload();
});

test("unreadable shared recovery storage does not overwrite saved originals or strand account setup", async () => {
    const h = mock("macos");
    const saved = { "2": { original: "Goodbye", translated: "잘 가", editedTimestamp: null } };
    h.disk.set("ct:replaced", saved);
    const read = h.api.storage.get;
    h.api.storage.get = key => {
        if (key === "ct:replaced") throw Error("sensitive failure details");
        return read(key);
    };
    launch(h);
    await drain();
    h.view("10");
    h.hooks.messageCreate(h.fullMessage());
    await drain();
    assert.equal(h.render("1").text, "> 안녕\n-# English → Korean");
    assert.deepEqual(h.logs, [["Could not access translator storage."]]);
    assert.deepEqual(h.disk.get("ct:replaced"), saved);
    h.api.storage.get = read;
    h.hooks.switch("300");
    await drain();
    h.cacheMessage(h.fullMessage("2", "잘 가"));
    h.render("2");
    await drain();
    await h.actions.find(item => item.label === "Hide translation").onPress({ messageId: "2" });
    assert.deepEqual(h.updates, [h.fullMessage("2", "Goodbye")]);
    h.hooks.unload();
});

test("background READY and USER_UPDATE cannot hijack account, locale, overrides or cache", async () => {
    const h = await start("macos", { incoming: false });
    h.hooks.header.onPress({ channelId: "10" });
    const background = { id: "300", locale: "ko-KR" };
    h.hooks.ready({ user: background });
    h.hooks.userUpdate(background);
    h.hooks.messageCreate(h.message("1", "Hello"));
    await drain();
    assert.match(h.render("1").text, /안녕/);
    assert.equal(h.hooks.schema.incoming.title, "Auto-translate received messages");
    h.hooks.unload();
    assert.deepEqual([...h.disk.keys()].sort(), ["ct:cache:100", "ct:overrides:100"]);
});

test("desktop READY cannot enable background translation or storage before me resolves", async () => {
    const h = mock("macos", { incoming: false });
    h.disk.set("ct:overrides:300", { "channel:10": { incoming: true } });
    const me = Promise.withResolvers();
    h.api.discord.me = () => me.promise;
    launch(h);
    h.hooks.ready({ user: { id: "300", locale: "ko-KR" } });
    h.hooks.messageCreate(h.message("1", "Hello"));
    assert.equal(await h.send({ content: "Goodbye", nonce: "7" }), false);
    await drain();
    h.time.advance(15000);
    await drain();
    assert.deepEqual(h.requests, []);
    assert.equal(h.disk.has("ct:cache:300"), false);
    assert.equal(h.hooks.schema.incoming.title, "Auto-translate received messages");
    me.resolve({ id: "100", locale: "en-US" });
    await drain();
    h.hooks.header.onPress({ channelId: "10" });
    assert.deepEqual(h.disk.get("ct:overrides:100"), { "channel:10": { incoming: true } });
    h.hooks.unload();
    assert.equal(h.disk.has("ct:cache:300"), false);
});

test("iOS READY switches the account and revokes earlier confirmation without UI context", async () => {
    const h = await start("ios");
    const choice = Promise.withResolvers();
    h.answers.push(choice.promise);
    assert.equal(h.send({ content: "Hello", nonce: "1" }), false);
    await drain();
    assert.match(h.sheets[0].text, /\n안녕\n/);
    h.hooks.ready({ user: { id: "200", locale: "ko-KR" } });
    choice.resolve(0);
    await drain();
    assert.deepEqual(h.posts, []);
    h.hooks.header.onPress({ channelId: "10" });
    assert.ok(h.disk.has("ct:overrides:200"));
    h.hooks.unload();
});

for (const failure of ["null", "rejection"]) {
    test(`desktop recovers after initial me ${failure} and READY before cache sync`, async () => {
        const h = mock("macos", { incoming: false, outgoing: false });
        h.disk.set("ct:overrides:300", { "channel:10": { incoming: true } });
        h.disk.set("ct:overrides:100", { "channel:10": { incoming: true, outgoing: true } });
        let cached = null;
        let reject = failure === "rejection";
        h.api.discord.me = async () => {
            if (reject) { reject = false; throw Error("not synced"); }
            return cached;
        };
        launch(h);
        await drain();
        h.hooks.ready({ user: { id: "300", locale: "ko-KR" } });
        await drain();
        h.hooks.messageCreate(h.message("1", "Background"));
        await drain();
        assert.deepEqual(h.requests, []);
        cached = { id: "100", locale: "en-US" };
        h.time.advance(8000);
        await drain();
        h.hooks.messageCreate(h.message("2", "Hello"));
        await drain();
        assert.equal(h.requests.length, 1);
        assert.match(h.render("2").text, /안녕/);
        await h.deliver({ content: "Goodbye", nonce: "7" });
        assert.deepEqual(h.posts, [{ content: "잘 가", nonce: "7" }]);
        h.hooks.unload();
        assert.ok(h.disk.has("ct:cache:100"));
        assert.equal(h.disk.has("ct:cache:300"), false);
    });
}

test("iOS READY supersedes stale locale details from a pending me probe", async () => {
    const h = mock("ios");
    const me = Promise.withResolvers();
    h.api.discord.me = () => me.promise;
    launch(h);
    h.hooks.ready({ user: { id: "300", locale: "ko-KR" } });
    me.resolve({ id: "300", locale: "en-US" });
    await drain();
    assert.equal(h.hooks.schema.incoming.title, "받은 메시지 자동 번역");
    h.hooks.unload();
});

test("iOS retries rejected startup discovery without waiting for a UI event", async () => {
    const h = mock("ios");
    h.api.discord.me = async () => { throw Error("not synced"); };
    launch(h);
    await drain();
    h.api.discord.me = async () => ({ id: "300", locale: "ko-KR" });
    h.time.advance(250);
    await drain();
    assert.equal(h.hooks.schema.incoming.title, "받은 메시지 자동 번역");
    h.hooks.unload();
});

for (const platform of ["macos", "ios"]) test(`${platform} events can probe immediately during backoff without overlapping an in-flight lookup`, async () => {
    const h = mock(platform);
    const probes = [];
    h.api.discord.me = () => {
        const probe = Promise.withResolvers();
        probes.push(probe);
        return probe.promise;
    };
    launch(h);
    const triggers = [
        platform === "macos" ? () => h.hooks.ready({ user: { id: "300" } }) :
            () => h.hooks.composer.onPress({ channelId: "10", currentUserId: null }),
        () => h.view("10"),
        () => h.send({ content: "Hello" }),
        () => h.hooks.command.execute("status", { channelId: "10" })
    ];
    for (const [index, trigger] of triggers.entries()) {
        probes[index].resolve(null);
        await drain();
        trigger();
        await drain();
        assert.equal(probes.length, index + 2);
        for (const simultaneous of triggers) simultaneous();
        h.time.advance(8000);
        await drain();
        assert.equal(probes.length, index + 2);
    }
    probes.at(-1).resolve(null);
    await drain();
    h.hooks.unload();
    h.time.advance(8000);
    await drain();
    assert.equal(probes.length, 5);
    assert.deepEqual(h.requests, []);
});

test("switch cancels discovery retry and rejects mismatching me details", async () => {
    const h = mock("macos");
    h.api.discord.me = async () => null;
    launch(h);
    await drain();
    h.api.discord.me = async () => ({ id: "100", locale: "ko-KR" });
    h.hooks.switch("300");
    await drain();
    h.time.advance(8000);
    await drain();
    h.hooks.header.onPress({ channelId: "10" });
    assert.deepEqual([...h.disk.keys()], ["ct:overrides:300"]);
    assert.equal(h.hooks.schema.incoming.title, "Auto-translate received messages");
    h.hooks.unload();
});

test("older me lookup cannot undo a newer desktop foreground switch", async () => {
    const h = mock("macos");
    const stale = Promise.withResolvers();
    const me = h.api.discord.me;
    h.api.discord.me = () => stale.promise;
    launch(h);
    h.api.discord.me = me;
    h.hooks.switch("300");
    await drain();
    stale.resolve({ id: "100" });
    await drain();
    h.hooks.header.onPress({ channelId: "10" });
    assert.deepEqual([...h.disk.keys()], ["ct:overrides:300"]);
    h.hooks.unload();
});

test("throwing old-account flush never strands pending sends, jobs or dirty data in another account", async () => {
    const h = await start("macos", { preview: true });
    const write = h.api.storage.set;
    h.api.storage.set = (key, data) => {
        if (key === "ct:cache:100") throw Error("fixture write detail");
        write(key, data);
    };
    h.disk.set("ct:overrides:300", { "channel:10": { incoming: true, inTo: "ja" } });
    const preview = Promise.withResolvers();
    h.answers.push(preview.promise);
    const first = h.deliver({ content: "Hello", nonce: "1" });
    await drain();
    assert.match(h.sheets[0].message, /\n안녕\n/);
    const late = Promise.withResolvers();
    const original = h.api.fetch;
    h.api.fetch = () => late.promise;
    h.hooks.messageCreate(h.message("2", "late content"));
    h.hooks.switch("300");
    h.api.fetch = original;
    await drain();
    assert.deepEqual(h.logs, [["Could not access translator storage."]]);
    preview.resolve(0);
    late.resolve({ ok: true, json: () => ({ src: "en", sentences: [{ trans: "stale" }] }) });
    assert.equal(await first, false);
    h.hooks.messageCreate(h.message("3", "Goodbye"));
    await drain();
    assert.match(h.requests.at(-1), /tl=ja&/);
    assert.deepEqual(h.posts, []);
    assert.equal(h.render("2"), undefined);
    h.hooks.unload();
    assert.deepEqual(h.disk.get("ct:cache:300").map(entry => entry.result.text), ["잘 가"]);
    assert.equal(h.disk.has("ct:cache:100"), false);
});

test("iOS context account fallback cancels a pending confirmation", async () => {
    const h = await start("ios");
    const choice = Promise.withResolvers();
    h.answers.push(choice.promise);
    assert.equal(h.send({ content: "Hello", nonce: "1" }), false);
    await drain();
    h.hooks.header.onPress({ channelId: "10", currentUserId: "300" });
    choice.resolve(0);
    await drain();
    assert.deepEqual(h.posts, []);
    assert.equal(h.disk.has("ct:overrides:300"), true);
    h.hooks.unload();
});
