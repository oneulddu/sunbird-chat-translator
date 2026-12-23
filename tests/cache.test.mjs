import { test } from "node:test";
import assert from "node:assert/strict";
import { Cache, identity } from "../src/core/cache.ts";
import { Scheduler } from "../src/core/queue.ts";
import { clock } from "./clock.mjs";

const config = { service: "azure", azureKey: "fixture+value", deepKey: "", region: "", endpoint: "", fallback: false };
const result = { service: "azure", text: "번역", detected: "en" };
const id = (text, channel = "100", to = "ko") => identity(config, "1", channel, "auto", to, text);
function setup() {
    const time = clock();
    const writes = [];
    const disk = new Map();
    const cache = new Cache({
        get: key => disk.get(key),
        set(key, value) { disk.set(key, value); writes.push(value); },
        delete: key => disk.delete(key), keys: () => [...disk.keys()]
    }, new Scheduler(time.sleep), time.now);
    cache.configure("1", 2, 1);
    return { cache, time, disk, writes };
}
test("a transient read failure leaves the persisted cache untouched", () => {
    const time = clock();
    let warnings = 0, writes = 0;
    const cache = new Cache({
        get() { throw Error("unavailable"); },
        set() { writes++; }, delete() { writes++; }
    }, new Scheduler(time.sleep), time.now, () => warnings++);
    cache.configure("1");
    cache.put(id("new"), result, config);
    cache.flush();
    assert.equal(warnings, 1);
    assert.equal(writes, 0);
});
test("malformed outer storage is reported once and scheduled for deletion", async () => {
    const time = clock();
    const disk = new Map([["ct:cache:1", null]]);
    let warnings = 0;
    const cache = new Cache(disk, new Scheduler(time.sleep), time.now, () => warnings++);
    cache.configure("1");
    cache.configure("1");
    assert.equal(warnings, 1);
    assert.equal(disk.size, 1);
    time.advance(3000);
    await Promise.resolve();
    assert.equal(disk.size, 0);
});
test("malformed, duplicate and expired records are cleaned without losing valid neighbors", () => {
    const { cache, disk, time } = setup();
    time.advance(86400000);
    const entry = { ...id("ok"), created: time.now(), result };
    const last = { ...entry, ...id("last") };
    disk.set("ct:cache:2", [null, { ...entry, result: { ...result, text: "older" } },
        { ...entry, ...id("expired"), created: 0 }, entry, { ...entry, ...id("bad"), result: {} }, last]);
    cache.configure("2", 10, 1);
    cache.flush();
    assert.deepEqual(disk.get("ct:cache:2"), [entry, last]);
    assert.deepEqual(cache.get(id("ok")), result);
});
test("identity separates account, key, endpoint, service, language, channel and edits", () => {
    const keys = [
        id("a"), id("b"), id("a", "101"), id("a", "100", "ja"),
        identity(config, "2", "100", "auto", "ko", "a"),
        identity(config, "1", "100", "en", "ko", "a"),
        ...[{ azureKey: "other" }, { endpoint: "https://custom.cognitiveservices.azure.com" }, { service: "google" }]
            .map(change => identity({ ...config, ...change }, "1", "100", "auto", "ko", "a"))
    ];
    assert.equal(new Set(keys.map(entry => entry.key)).size, 9);
});
test("Bing ignores stored credentials but never shares Google entries", () => {
    const key = changes => identity({ ...config, service: "bing", ...changes }, "1", "100", "auto", "ko", "a").key;
    assert.equal(key(), key({ deepKey: "fixture", azureKey: "", endpoint: "invalid" }));
    assert.notEqual(key(), key({ service: "google" }));
});
test("LRU, TTL and scoped clearing with account changes", () => {
    const { cache, time, disk } = setup();
    cache.put(id("old"), result, config);
    cache.put(id("evict"), result, config);
    assert.deepEqual(cache.get(id("old")), result);
    cache.put(id("new"), result, config);
    assert.equal(cache.get(id("evict")), undefined);
    cache.configure("2");
    assert.equal(cache.get(id("old")), undefined);
    cache.put(id("other"), result, config);
    cache.configure("1", 2, 1);
    time.advance(86400000);
    assert.equal(cache.stats().expired, 2);
    assert.equal(cache.get(id("old")), undefined);
    cache.clear("expired");
    assert.equal(cache.stats().entries, 0);
    cache.put(id("one"), result, config);
    cache.put(id("two", "200", "ja"), result, config);
    cache.clear("channel", "100");
    assert.equal(cache.stats().entries, 1);
    cache.clear("language", "ja");
    assert.equal(cache.stats().entries, 0);
    cache.clear("account");
    assert.equal(disk.size, 1);
    cache.clear("all");
    assert.equal(disk.size, 0);
});
test("writes are debounced; cache hits persist at most once per minute", async () => {
    const { cache, time, writes } = setup();
    cache.put(id("one"), result, config);
    time.advance(2000);
    cache.put(id("two"), result, config);
    time.advance(2000);
    await Promise.resolve();
    assert.equal(writes.length, 0);
    time.advance(1000);
    await Promise.resolve();
    assert.equal(writes.length, 1);
    cache.get(id("one"));
    cache.get(id("two"));
    time.advance(59999);
    await Promise.resolve();
    assert.equal(writes.length, 1);
    time.advance(1);
    await Promise.resolve();
    assert.equal(writes.length, 2);
});
test("no secrets or original text persisted, zero limits disable storage", () => {
    const { cache, disk } = setup();
    cache.put(id("original"), result, config);
    cache.put(id("leak"), { ...result, text: "fixture%2Bvalue" }, config);
    cache.flush();
    assert.doesNotMatch(JSON.stringify([...disk.values()]), /fixture|original/);
    for (const [count, days] of [[0, 30], [50, 0]]) {
        cache.configure("1", count, days);
        cache.put(id("test"), result, config);
        assert.equal(cache.get(id("test")), undefined);
    }
});

test("continuous cache changes cannot postpone writes beyond fifteen seconds", async () => {
    const { cache, time, writes } = setup();
    for (let i = 0; i < 8; i++) {
        cache.put(id(`edit ${i}`), result, config);
        time.advance(i === 7 ? 1000 : 2000);
        await Promise.resolve();
    }
    assert.equal(writes.length, 1);
    assert.equal(writes[0].length, 2);
    time.advance(3000);
    await Promise.resolve();
    assert.equal(writes.length, 1);
});
