import { test } from "node:test";
import assert from "node:assert/strict";
import { start, drain, launch } from "./mock.mjs";

const payload = {
    content: "Hello", nonce: "12345678900987654321", message_reference: { message_id: "1" },
    flags: 4, attachments: [{ id: "7", filename: "image.png" }], allowed_mentions: { parse: [] }, tts: true
};
test("desktop preserves reply, attachments, flags, nonce and per-channel order", async () => {
    const h = await start();
    const gate = Promise.withResolvers();
    const original = h.api.fetch;
    h.api.fetch = async url => { if (url.includes("Hello")) await gate.promise; return original(url); };
    const first = h.send(payload);
    const second = h.send({ content: "Goodbye", nonce: "2" });
    await drain();
    assert.equal(h.requests.length, 0);
    gate.resolve();
    assert.deepEqual(await first, { body: { ...payload, content: "안녕" } });
    assert.deepEqual(await second, { body: { content: "잘 가", nonce: "2" } });
    h.hooks.unload();
});
test("desktop failure blocks original; explicit recovery resumes the native request", async () => {
    const h = await start();
    h.api.fetch = async () => ({ status: 503, ok: false });
    assert.equal(await h.send(payload), false);
    await drain();
    assert.deepEqual(h.posts, []);
    assert.equal(h.sheets[0].options[0], "Retry");
    h.answers.push(1);
    const next = { ...payload, nonce: "456" };
    assert.equal(await h.deliver(next), undefined);
    await drain();
    assert.deepEqual(h.posts, [next]);
    h.hooks.unload();
});
test("desktop preview cancellation and timeout drop messages", async () => {
    const h = await start("macos", { preview: true });
    assert.equal(await h.send(payload), false);
    assert.equal(h.sheets[0].message, "Detect language → English\n안녕\n\nOriginal\nHello");
    assert.deepEqual(h.sheets[0].options, ["Send translated", "Send original", "Copy translation"]);
    const gate = Promise.withResolvers();
    h.answers.push(gate.promise);
    const slow = h.send({ content: "Goodbye", nonce: "3" });
    await drain();
    h.time.advance(55000);
    assert.equal(await slow, false);
    gate.resolve(0);
    await drain();
    assert.deepEqual(h.posts, []);
    h.hooks.unload();
});
test("iOS sync interception serializes previews, deduplicates requests and preserves metadata", async () => {
    const h = await start("ios");
    const gate = Promise.withResolvers();
    h.answers.push(gate.promise, 1);
    assert.equal(h.send(payload), false);
    assert.equal(h.send(payload), false);
    assert.equal(h.send({ content: "Goodbye", nonce: "2" }), false);
    await drain();
    assert.equal(h.sheets.length, 1);
    assert.equal(h.posts.length, 0);
    gate.resolve(0);
    await drain();
    assert.equal(h.reentered(), 2);
    assert.deepEqual(h.posts, [{ ...payload, content: "안녕" }, { content: "Goodbye", nonce: "2" }]);
    h.hooks.unload();
});
test("iOS plain onSend is synchronous and only sends on confirmation", async () => {
    const h = await start("ios", { mobileMode: "send" });
    h.answers.push(2, 0);
    assert.equal(h.hooks.send("Hello", { channelId: "10" }), false);
    await drain();
    assert.deepEqual(h.copies, ["안녕"]);
    assert.deepEqual(h.posts, []);
    assert.equal(h.hooks.send("Goodbye", { channelId: "10" }), false);
    await drain();
    assert.equal(h.posts[0].content, "잘 가");
    assert.equal(h.send(payload), undefined);
    h.hooks.unload();
});
async function enableOneShot(h) {
    const selection = Promise.withResolvers();
    h.answers.push(selection.promise);
    h.hooks.composer.onPress({ channelId: "10" });
    selection.resolve(h.sheets.at(-1).options.findIndex(item => item.label.includes("1×")));
    await drain();
}
test("one-shot consumes one eligible message and command preview cannot post after unload", async () => {
    const h = await start("ios", { outgoing: false });
    await enableOneShot(h);
    assert.equal(h.send({ content: "/other" }), undefined);
    assert.equal(h.send(payload), false);
    await drain();
    assert.equal(h.send({ content: "Goodbye" }), undefined);
    const gate = Promise.withResolvers();
    h.answers.push(gate.promise);
    h.hooks.command.execute("preview Goodbye", { channelId: "10" });
    await drain();
    assert.equal(h.sheets.at(-1).text, "Detect language → English\n잘 가\n\nOriginal\nGoodbye");
    h.hooks.unload();
    gate.resolve(0);
    await drain();
    assert.deepEqual(h.posts, []);
});

test("one-shot nonce replay is blocked before and after iOS confirmation or cancellation, with one notice", async () => {
    for (const confirm of [0, 3]) {
        const h = await start("ios", { outgoing: false });
        await enableOneShot(h);
        const gate = Promise.withResolvers();
        h.answers.push(gate.promise);
        assert.equal(h.send(payload), false);
        await drain();
        assert.equal(h.send(payload), false);
        gate.resolve(confirm);
        await drain();
        assert.equal(h.send(payload), false);
        assert.deepEqual(h.notices, ["Duplicate send blocked."]);
        assert.deepEqual(h.posts, confirm === 0 ? [{ ...payload, content: "안녕" }] : []);
        h.hooks.unload();
    }
});

test("desktop failure recovery holds the channel until explicit original or translated retry is delivered", async () => {
    for (const option of [0, 1]) {
        const h = await start();
        const decision = Promise.withResolvers();
        h.answers.push(decision.promise);
        const success = h.api.fetch;
        h.api.fetch = async () => {
            h.api.fetch = success;
            return { ok: false, status: 503 };
        };
        const next = { content: "Goodbye", nonce: "456" };
        const first = h.deliver(payload);
        const second = h.deliver(next);
        await drain();
        assert.equal(h.sheets[0].title, "Translation failed");
        assert.deepEqual(h.posts, []);
        decision.resolve(option);
        await Promise.all([first, second]);
        assert.deepEqual(h.posts, [
            { ...payload, content: option === 0 ? "안녕" : "Hello" },
            { ...next, content: "잘 가" }
        ]);
        assert.equal(h.reentered(), 0);
        h.hooks.unload();
    }
});

test("late desktop recovery cannot send an original after the request deadline", async () => {
    const h = await start();
    const decision = Promise.withResolvers();
    h.answers.push(decision.promise);
    h.api.fetch = async () => ({ ok: false, status: 503 });
    const request = h.deliver(payload);
    await drain();
    h.time.advance(55000);
    assert.equal(await request, false);
    decision.resolve(1);
    await drain();
    assert.deepEqual(h.posts, []);
    h.hooks.unload();
});

for (const platform of ["macos", "ios"]) {
    test(`${platform} resolves stored guild ignores and disabled outgoing rules before sharing any text`, async () => {
        for (const rule of [{ ignored: true }, { outgoing: false }]) {
            const h = await start(platform);
            h.channels.set("10", "11");
            const account = platform === "ios" ? "100" : "300";
            h.disk.set(`ct:overrides:${account}`, { "guild:11": rule });
            if (platform === "ios") {
                h.hooks.unload();
                launch(h);
            } else h.hooks.switch(account);
            await drain();
            if (platform === "ios") assert.equal(h.send(payload), false);
            else assert.equal(await h.deliver(payload), undefined);
            await drain();
            assert.deepEqual(h.requests, []);
            assert.deepEqual(h.sheets, []);
            assert.deepEqual(h.posts, [payload]);
            h.hooks.unload();
        }
    });
}

test("unknown guild with saved ignores fails closed instead of sharing or sending text", async () => {
    const h = await start("ios");
    h.disk.set("ct:overrides:300", { "guild:11": { ignored: true } });
    h.hooks.ready({ user: { id: "300" } });
    assert.equal(h.send(payload), false);
    await drain();
    assert.deepEqual(h.requests, []);
    assert.deepEqual(h.posts, []);
    assert.deepEqual(h.notices, ["Could not verify channel settings."]);
    h.hooks.unload();
});

test("SQL-resolved guild opt-in and language apply even with global outgoing disabled", async () => {
    const h = await start("macos", { outgoing: false });
    h.channels.set("10", "11");
    h.disk.set("ct:overrides:300", { "guild:11": { outgoing: true, outTo: "ja" } });
    h.hooks.switch("300");
    await drain();
    await h.deliver(payload);
    assert.match(h.requests[0], /tl=ja&/);
    assert.deepEqual(h.posts, [{ ...payload, content: "안녕" }]);
    h.hooks.unload();
});

test("iOS serializes untranslated numeric and attachment-only messages behind confirmation or cancellation", async () => {
    for (const option of [0, 3]) {
        const h = await start("ios");
        const gate = Promise.withResolvers();
        h.answers.push(gate.promise);
        assert.equal(h.send(payload), false);
        await drain();
        const second = { content: "1234", nonce: "2" };
        const third = { attachments: payload.attachments, nonce: "3" };
        assert.equal(h.send(second), false);
        assert.equal(h.send(third), false);
        await drain();
        assert.deepEqual(h.posts, []);
        gate.resolve(option);
        await drain();
        assert.deepEqual(h.posts, option === 0 ? [{ ...payload, content: "안녕" }, second, third] : [second, third]);
        assert.equal(h.sheets.length, 1);
        assert.equal(h.requests.length, 1);
        h.hooks.unload();
    }
});

test("iOS delivers both nonce-less attachment submissions behind a translated preview in order", async () => {
    const h = await start("ios");
    const gate = Promise.withResolvers();
    h.answers.push(gate.promise);
    assert.equal(h.send(payload), false);
    await drain();
    const first = { attachments: [{ id: "0", filename: "first.png", uploaded_filename: "uploads/first" }] };
    const second = { attachments: [{ id: "0", filename: "second.png", uploaded_filename: "uploads/second" }] };
    assert.equal(h.send(first), false);
    assert.equal(h.send(second), false);
    assert.equal(h.send(payload), false);
    assert.deepEqual(h.posts, []);
    gate.resolve(0);
    await drain();
    assert.deepEqual(h.posts[0], { ...payload, content: "안녕" });
    const attachments = h.posts.slice(1);
    assert.deepEqual(attachments.map(({ nonce, ...body }) => body), [first, second]);
    assert.ok(attachments.every(post => post.nonce));
    assert.notEqual(attachments[0].nonce, attachments[1].nonce);
    assert.equal(h.send(payload), false);
    assert.equal(h.requests.length, 1);
    h.hooks.unload();
});

test("empty nonce and identical content do not suppress intentional iOS repeats", async () => {
    const h = await start("ios");
    h.answers.push(0, 0);
    const message = { nonce: "", content: "Hello" };
    assert.equal(h.send(message), false);
    assert.equal(h.send(message), false);
    await drain();
    assert.deepEqual(h.posts.map(post => post.content), ["안녕", "안녕"]);
    assert.notEqual(h.posts[0].nonce, h.posts[1].nonce);
    assert.deepEqual(h.notices, []);
    h.hooks.unload();
});

test("completed nonce cap evicts the oldest, not recent or pending messages", async () => {
    const h = await start("macos", { preview: true });
    const gate = Promise.withResolvers();
    h.answers.push(gate.promise);
    const waiting = h.send(payload, "99");
    await drain();
    for (let i = 0; i <= 256; i++) await h.send({ content: "Hello", nonce: String(i) });
    assert.equal(h.send({ content: "Hello", nonce: "1" }), false);
    assert.equal(h.send({ content: "Hello", nonce: "256" }), false);
    assert.equal(h.send(payload, "99"), false);
    const oldest = h.send({ content: "Hello", nonce: "0" });
    assert.ok(oldest instanceof Promise);
    await oldest;
    gate.resolve(0);
    assert.deepEqual(await waiting, { body: { ...payload, content: "안녕" } });
    h.hooks.unload();
});

test("completed replay protection expires ten minutes after completion and resets on account switches", async () => {
    const h = await start();
    await h.send(payload);
    h.time.advance(599999);
    await drain();
    assert.equal(h.send(payload), false);
    h.time.advance(1);
    assert.deepEqual(await h.send(payload), { body: { ...payload, content: "안녕" } });
    h.hooks.switch("300");
    await drain();
    h.hooks.switch("100");
    await drain();
    assert.deepEqual(await h.send(payload), { body: { ...payload, content: "안녕" } });
    h.hooks.unload();
});

test("iOS preview compares the localized language pair, translation and original", async () => {
    const h = await start("ios", { locale: "ko", outFrom: "en", outTo: "ja" });
    h.answers.push(2);
    h.send(payload);
    await drain();
    assert.deepEqual(h.sheets, [{
        title: "번역 미리보기", text: "영어 → 일본어\n안녕\n\n원문\nHello", monospace: false,
        options: ["번역문 전송", "원문 전송", "번역문 복사", "취소"]
    }]);
    assert.deepEqual(h.copies, ["안녕"]);
    assert.deepEqual(h.posts, []);
    h.hooks.unload();
});

for (const platform of ["macos", "ios"]) test(`${platform} failure shows the reason with the pair and original, then copies only the original`, async () => {
    const h = await start(platform, { outTo: "ja" });
    h.api.fetch = async () => ({ status: 503, ok: false });
    h.answers.push(2);
    await h.send(payload);
    await drain();
    assert.deepEqual(h.sheets, [{
        title: "Translation failed", text: "Detect language → Japanese\nService unavailable\n\nOriginal\nHello", monospace: false,
        options: ["Retry", "Send original", "Copy original", "Cancel"]
    }]);
    assert.deepEqual(h.copies, ["Hello"]);
    assert.deepEqual(h.posts, []);
    h.hooks.unload();
});
