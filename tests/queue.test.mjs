import { test } from "node:test";
import assert from "node:assert/strict";
import { Scheduler, Queue } from "../src/core/queue.ts";
import { clock } from "./clock.mjs";
import { translate } from "../src/core/providers.ts";
import { drain } from "./mock.mjs";

for (const [budget, delay] of [[15000, 1000], [1500, 500], [1000, 0]]) {
    test(`Google 429 retries once only within a ${budget}ms request budget`, async t => {
        const time = clock();
        t.mock.method(Date, "now", time.now);
        const queue = new Queue(new Scheduler(time.sleep), { concurrency: 1, background: 1, queueMs: 500, requestMs: budget });
        const calls = [];
        const http = async () => {
            calls.push(time.now());
            return { ok: false, status: 429 };
        };
        const ticket = queue.request("a", "background", (active, context) =>
            translate(http, { service: "google" }, "hello", "auto", "ko", active, context));
        const failed = assert.rejects(ticket.promise, /^Error: rate$/);
        await drain();
        if (delay) {
            time.advance(delay - 1);
            await drain();
            assert.deepEqual(calls, [0]);
            time.advance(1);
        }
        await failed;
        assert.deepEqual(calls, delay ? [0, delay] : [0]);
    });
}

for (const mode of ["cancel", "invalidate", "timeout"]) {
    test(`${mode} interrupts 429 wait immediately and frees the queue`, async t => {
        const time = clock();
        t.mock.method(Date, "now", time.now);
        const queue = new Queue(new Scheduler(time.sleep), { concurrency: 1, background: 1, queueMs: 500, requestMs: 15000 });
        let calls = 0;
        const http = async () => { calls++; return { ok: false, status: 429 }; };
        const ticket = queue.request("a", "background", (active, context) =>
            translate(http, { service: "google" }, "hello", "auto", "ko", active, context));
        await drain();
        if (mode === "cancel") ticket.cancel();
        if (mode === "invalidate") queue.invalidate();
        if (mode === "timeout") time.advance(15000);
        await assert.rejects(ticket.promise, mode === "timeout" ? /timeout/ : /cancelled/);
        assert.equal(await queue.request("b", "background", async () => "next").promise, "next");
        time.advance(1000);
        await drain();
        assert.equal(calls, 1);
    });
}

function setup() {
    const time = clock();
    const scheduler = new Scheduler(time.sleep);
    const queue = new Queue(scheduler, { concurrency: 1, background: 2, interactive: 2, queueMs: 20, requestMs: 10 });
    const started = [];
    function request(key, priority = "background", work = async () => key) {
        return queue.request(key, priority, active => { started.push(key); return work(active); });
    }
    return { time, queue, request, started };
}

test("shared request survives one cancellation and promotes FIFO priority", async () => {
    const { request, started } = setup();
    const gate = Promise.withResolvers();
    const first = request("first", "interactive", () => gate.promise);
    const queued = request("history");
    const background = request("shared");
    const manual = request("shared", "interactive");
    const next = request("manual", "interactive");
    background.cancel();
    await assert.rejects(background.promise, /cancelled/);
    assert.deepEqual(started, ["first"]);
    gate.resolve();
    await Promise.all([first, queued, manual, next].map(ticket => ticket.promise));
    assert.deepEqual(started, ["first", "shared", "manual", "history"]);
});
test("timeout frees the slot immediately and a late result cannot take a second slot", async () => {
    const { time, request, started } = setup();
    const gate = Promise.withResolvers();
    const timeout = request("slow", "interactive", () => gate.promise);
    const held = Promise.withResolvers();
    const second = request("second", "background", () => held.promise);
    const expired = request("expired");
    time.advance(10);
    await assert.rejects(timeout.promise, /timeout/);
    assert.deepEqual(started, ["slow", "second"]);
    gate.resolve();
    await gate.promise;
    assert.deepEqual(started, ["slow", "second"]);
    time.advance(10);
    await assert.rejects(expired.promise, /queueTimeout/);
    await assert.rejects(second.promise, /timeout/);
    const next = request("next");
    held.resolve();
    assert.equal(await next.promise, "next");
});
test("invalidation detaches stale results and dispose refuses new work", async () => {
    const { queue, request } = setup();
    const gate = Promise.withResolvers();
    let live;
    const job = request("same", "interactive", active => { live = active; return gate.promise; });
    queue.invalidate();
    await assert.rejects(job.promise, /cancelled/);
    const next = request("same");
    assert.equal(live(), false);
    gate.resolve("stale");
    assert.equal(await next.promise, "same");
    queue.dispose();
    await assert.rejects(request("new").promise, /cancelled/);
});
test("bounded queue releases a waiting slot when the last consumer cancels", async () => {
    const { request, started } = setup();
    const gate = Promise.withResolvers();
    const first = request("running", "interactive", () => gate.promise);
    const removed = request("removed");
    const waiting = request("waiting");
    await assert.rejects(request("overflow").promise, /busy/);
    removed.cancel();
    await assert.rejects(removed.promise, /cancelled/);
    const last = request("last");
    gate.resolve();
    await Promise.all([first.promise, waiting.promise, last.promise]);
    assert.deepEqual(started, ["running", "waiting", "last"]);
});
