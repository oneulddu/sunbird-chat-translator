import { test } from "node:test";
import assert from "node:assert/strict";
import { getQuickJS } from "quickjs-emscripten";
import { mock, source } from "./mock.mjs";
import { clock } from "./clock.mjs";

test("Sunbird sees the required plugin metadata before the first executable line", () => {
    const lines = source.split("\n");
    const metadata = {};
    for (const line of lines) {
        if (!line.startsWith("//")) break;
        const match = /^\/\/ @(\w+) (.+)$/.exec(line);
        if (match) metadata[match[1]] = match[2];
    }
    assert.deepEqual(metadata, {
        name: "ChatTranslator", description: "Chat translation for Discord Phoenix on macOS and iOS", version: "1.0.3",
        author: "oneulffu", permissions: "gateway http messages discord"
    });
});

test("real frozen QuickJS evaluates the bundle, renders, previews, persists and unloads", async () => {
    const engine = await getQuickJS();
    const vm = engine.newContext();
    function evaluate(code) {
        const handle = vm.unwrapResult(vm.evalCode(code));
        try { return vm.dump(handle); }
        finally { handle.dispose(); }
    }
    function drain() {
        const result = vm.runtime.executePendingJobs();
        if (result.error) vm.unwrapResult(result);
    }
    try {
        evaluate(`
            ${clock}
            ${mock}
            const host = mock("ios");
            host.api.ui.openPage = () => { throw Error("no active navigator"); };
            for (const name of Object.getOwnPropertyNames(globalThis)) {
                const proto = globalThis[name]?.prototype;
                if (proto) Object.freeze(proto);
            }
            Object.freeze(globalThis);
            new Function("phoenix", ${JSON.stringify(source)})(host.api);
        `);
        drain();
        evaluate(`host.view("10"); host.hooks.messageCreate(host.message("1","Hello"));`);
        drain();
        assert.match(evaluate(`host.render("1").text`), /안녕/);
        evaluate(`host.hooks.messageCreate(host.fullMessage("2", "Hello"))`);
        drain();
        assert.equal(evaluate(`host.updates[0].content`), "안녕");
        evaluate(`host.hooks.composer.onPress({ channelId: "10" });`);
        assert.equal(evaluate(`host.sheets[0].title`), "Quick settings and status");
        evaluate(`
            host.answers.push(host.sheets[0].options.findIndex(item => item.label === "All settings"));
            host.hooks.schema.status.onPress();
        `);
        drain();
        assert.equal(evaluate(`host.sheets.at(-1).title`), "All settings");
        evaluate(`host.hooks.schema.ignoreList.onPress()`);
        drain();
        assert.equal(evaluate(`host.sheets.at(-1).title`), "Ignore list");
        evaluate(`host.answers.push(0)`);
        assert.equal(evaluate(`host.send({ content: "Goodbye" })`), false);
        drain();
        assert.equal(evaluate(`host.posts[0].content`), "잘 가");
        evaluate(`
            host.change("service", "bing");
            host.api.fetch = async (url, init) => {
                if (url === "https://www.bing.com/translator")
                    return { ok: true, text: () => 'IG:"a" data-iid="b" params_AbusePreventionHelper=[123,"fixture",60000]' };
                if (!url.startsWith("https://www.bing.com/ttranslatev3?") || !init.body.includes("text=Morning&"))
                    throw new Error("unexpected Bing request");
                return { ok: true, json: () => [{ translations: [{ text: "좋은 아침" }] }] };
            };
        `);
        drain();
        evaluate(`host.hooks.messageCreate(host.message("3","Morning"))`);
        drain();
        assert.match(evaluate(`host.render("3").text`), /좋은 아침/);
        evaluate(`host.hooks.unload()`);
        assert.equal(evaluate(`host.updates[1].content`), "Hello");
        assert.deepEqual(evaluate(`[...host.disk.keys()].sort()`), ["ct:cache:100", "ct:replaced"]);
        assert.ok(evaluate(`host.removed()`));
    } finally { vm.dispose(); }
});
