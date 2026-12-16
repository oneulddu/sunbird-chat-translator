import { test } from "node:test";
import assert from "node:assert/strict";
import { Scheduler, Queue } from "../src/core/queue.ts";
import { clock } from "./clock.mjs";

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
test("timeout retains physical slot through settlement; queued work expires", async () => {
    const { time, request, started } = setup();
    const gate = Promise.withResolvers();
    const timeout = request("slow", "interactive", () => gate.promise);
    const expired = request("expired");
    time.advance(10);
    await assert.rejects(timeout.promise, /timeout/);
    assert.deepEqual(started, ["slow"]);
    time.advance(10);
    await assert.rejects(expired.promise, /queueTimeout/);
    const next = request("next");
    assert.deepEqual(started, ["slow"]);
    gate.resolve();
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
