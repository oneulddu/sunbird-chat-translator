import { test } from "node:test";
import assert from "node:assert/strict";
import { translate } from "../src/core/providers.ts";
import { prepare } from "../src/core/text.ts";
import { failure } from "../src/core/i18n.ts";
import { start, drain } from "./mock.mjs";

const page = "https://www.bing.com/translator";
const agent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
const run = (http, text = "Hi", from = "auto", active) =>
    translate(http, { service: "bing" }, text, from, "ko", active);
const html = (tuple = '[123,"fixture"]', ig = "A", iid = "B") =>
    `<div data-iid="${iid}"><script>var c={IG: "${ig}"};params_AbusePreventionHelper = ${tuple};</script>`;
const bootstrap = markup => ({ ok: true, text: () => markup });
const json = data => ({ ok: true, json: () => data });
const success = (text = "안녕") => json([{ translations: [{ text }], detectedLanguage: { language: "en" } }]);
const refused = json({ statusCode: 0 });

test("Bing sends RFC 3986 form and query strings, extracts language and normalizes newlines", async () => {
    const requests = [];
    const http = async (url, init) => {
        requests.push([url, init]);
        return url === page ? bootstrap(html('[123,"a/b+="]', "A&B", "B.1?")) : success("안녕\r\n둘\r셋  ");
    };
    const result = await run(http, "한 !'()*~-._+&");
    assert.equal(result.detected, "en");
    assert.equal(result.service, "bing");
    assert.equal(result.text, "안녕\n둘\n셋  ");
    assert.deepEqual(requests, [
        [page, { method: "GET", headers: { Accept: "text/html", "User-Agent": agent } }],
        ["https://www.bing.com/ttranslatev3?isVertical=1&&IG=A%26B&IID=B.1%3F&SFX=1&ref=TThis&edgepdftranslator=1", {
            method: "POST", headers: {
                "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                Accept: "application/json", Origin: "https://www.bing.com", Referer: page, "User-Agent": agent
            },
            body: "fromLang=auto-detect&text=%ED%95%9C%20%21%27%28%29%2A~-._%2B%26&token=a%2Fb%2B%3D&key=123&to=ko&tryFetchingGenderDebiasedTranslations=false"
        }]
    ]);
    await run(http, "שלום", "iw");
    assert.match(requests[2][0], /&SFX=2&/);
    assert.match(requests[2][1].body, /^fromLang=he&/);
});

test("Bing rejects malformed or oversized bootstrap data before sending chat text", async () => {
    const large = "x".repeat(1025);
    const invalid = [
        "", html() + "x".repeat(2 * 1024 * 1024), html(undefined, ""), html(undefined, "a", ""),
        html(undefined, large), html(undefined, "a", large),
        ...['[1]', '[1,"x",0,0]', '[1.5,"x"]', '[1.00000000000000001,"x"]', '[0,"x"]', '[-1,"x"]',
            '[9007199254740992,"x"]', '[true,"x"]', '["1","x"]', '[1,""]', '[1,2]', '[1,"x",-1]',
            '[1,"x",NaN]', '[1,"x",1e999]', '[1,"x",null]', `[1,"${"x".repeat(4097)}"]`,
            `[1,${" ".repeat(8192)}"x"]`].map(raw => html(raw))
    ];
    for (const markup of invalid) {
        await assert.rejects(run(async url => url === page ? bootstrap(markup) : success()), /^Error: response$/);
    }
});

for (const [tuple, refreshMs] of [['[1,"a"]', 570000], ['[1,"a",120000]', 90000], ['[1,"a",0]', 30000]]) {
    test(`Bing refreshes at ${refreshMs} ms including the safety margin`, async t => {
        let now = 0;
        t.mock.method(Date, "now", () => now);
        const bodies = [];
        const http = async (url, init) => {
            if (url === page) return bootstrap(html(bodies.length ? '[2,"b"]' : tuple));
            bodies.push(init.body);
            return success();
        };
        await run(http);
        now = refreshMs - 1;
        await run(http);
        now++;
        await run(http);
        assert.deepEqual(bodies.map(body => new URLSearchParams(body).get("key")), ["1", "1", "2"]);
    });
}

test("long messages preserve Discord placeholders, Unicode, whitespace and line breaks at chunk boundaries", async () => {
    const input = "a".repeat(2799) + "<@123>" + "b".repeat(2796) + "😀  \r\nend";
    const masked = prepare(input);
    const chunks = [];
    const result = await run(async (url, init) => {
        if (url === page) return bootstrap(html());
        const part = new URLSearchParams(init.body).get("text");
        chunks.push(part);
        return success(part.replace("end", "끝"));
    }, masked.body);
    assert.deepEqual(chunks, ["a".repeat(2799), "\uE0000\uE001" + "b".repeat(2796), "😀  \r\nend"]);
    assert.equal(masked.restore(result.text), input.replace("\r\nend", "\n끝"));
});

test("cold and expired Bing sessions share one bootstrap then fill configured slots immediately", async () => {
    const h = await start("macos", { service: "bing", concurrency: 2 });
    h.view("10");
    for (const base of [0, 3]) {
        const pageGate = Promise.withResolvers(), postGate = Promise.withResolvers();
        const methods = [];
        h.api.fetch = async (url, init) => {
            methods.push(init.method);
            return url === page ? pageGate.promise : postGate.promise;
        };
        for (let i = base; i < base + 3; i++) h.hooks.messageCreate(h.message(String(i), `Hello ${i}`));
        assert.deepEqual(methods, ["GET"]);
        pageGate.resolve(bootstrap(html('[1,"fixture",60000]')));
        await drain();
        assert.deepEqual(methods, ["GET", "POST", "POST"]);
        postGate.resolve(success());
        await drain();
        assert.deepEqual(methods, ["GET", "POST", "POST", "POST"]);
        h.time.advance(30000);
        await drain();
    }
    h.hooks.unload();
});

for (const mode of ["cancel", "invalidate", "timeout", "failure"]) {
    test(`Bing bootstrap ${mode} releases waiters and ignores stale responses`, async () => {
        const h = await start("macos", { service: "bing", concurrency: 2 });
        const held = Promise.withResolvers();
        let pages = 0;
        const keys = [];
        h.api.fetch = async (url, init) => {
            if (url === page) return ++pages === 1 ? held.promise : bootstrap(html('[2,"fresh"]'));
            keys.push(new URLSearchParams(init.body).get("key"));
            return success();
        };
        h.view("10");
        h.hooks.messageCreate(h.message("1", "Hello"));
        h.time.advance(4000);
        h.hooks.messageCreate(h.message("2", "Goodbye"));
        assert.equal(pages, 1);
        if (mode === "cancel") h.hooks.messageDelete({ id: "1" });
        if (mode === "timeout") h.time.advance(11000);
        if (mode === "failure") held.resolve({ ok: false, status: 429 });
        if (mode === "invalidate") {
            h.hooks.switch("300");
            h.view("10");
            h.hooks.messageCreate(h.message("3", "Another"));
        }
        await drain();
        assert.equal(pages, 2);
        held.resolve(bootstrap(html('[1,"stale"]')));
        await drain();
        h.hooks.messageCreate(h.message("4", "Later"));
        await drain();
        assert.deepEqual(keys, ["2", "2"]);
        h.hooks.unload();
    });
}

test("Bing shares one rate retry across all chunks of a translation", async () => {
    let posts = 0;
    const http = async url => {
        if (url === page) return bootstrap(html());
        return ++posts === 2 ? success() : { ok: false, status: 429 };
    };
    const context = { deadline: Date.now() + 15000, wait: promise => promise, delay: async () => {} };
    await assert.rejects(translate(http, { service: "bing" }, "a".repeat(2801), "auto", "ko", undefined, context),
        { message: "rate" });
    assert.equal(posts, 3);
});

test("Bing retries a translation once after Retry-After without bootstrapping again", async () => {
    const h = await start("macos", { service: "bing" });
    const methods = [];
    h.api.fetch = async (url, init) => {
        methods.push(init.method);
        if (url === page) return bootstrap(html());
        return methods.length === 2 ? { ok: false, status: 429, headers: { "ReTrY-AftEr": "2" } } : success();
    };
    h.view("10");
    h.hooks.messageCreate(h.message("1", "Hello"));
    await drain();
    h.time.advance(1999);
    await drain();
    assert.deepEqual(methods, ["GET", "POST"]);
    h.time.advance(1);
    await drain();
    assert.deepEqual(methods, ["GET", "POST", "POST"]);
    assert.match(h.render("1").text, /안녕/);
    h.hooks.unload();
});

test("a cancelled bootstrap does not block an overlapping caller or invalidate its session", async () => {
    const pending = Promise.withResolvers();
    let active = true, pages = 0;
    const http = async url => {
        if (url === page) return ++pages === 1 ? pending.promise : bootstrap(html());
        return success();
    };
    const cancelled = run(http, "cancel", "auto", () => active);
    active = false;
    assert.equal((await run(http)).text, "안녕");
    pending.resolve(bootstrap(html()));
    await assert.rejects(cancelled, /cancelled/);
    await run(http);
    assert.equal(pages, 2);
});

test("a late refusal reuses the refreshed session instead of invalidating it", async () => {
    const entered = Promise.withResolvers(), late = Promise.withResolvers();
    let pages = 0;
    const attempts = [];
    const http = async (url, init) => {
        if (url === page) return bootstrap(html(`[${++pages},"fixture"]`));
        const fields = new URLSearchParams(init.body);
        const key = fields.get("key"), text = fields.get("text");
        attempts.push([text, key, new URL(url).searchParams.get("SFX")]);
        if (key !== "1") return success();
        if (text === "slow") {
            entered.resolve();
            return late.promise;
        }
        return refused;
    };
    const slow = run(http, "slow");
    await entered.promise;
    assert.equal((await run(http, "fast")).text, "안녕");
    late.resolve(refused);
    assert.equal((await slow).text, "안녕");
    assert.deepEqual(attempts, [["slow", "1", "1"], ["fast", "1", "2"], ["fast", "2", "3"], ["slow", "2", "4"]]);
});

test("a null statusCode refreshes the session once and a second null refusal discards it", async () => {
    let pages = 0, posts = 0;
    const http = async url => {
        if (url === page) return bootstrap(html(`[${++pages},"fixture"]`));
        return ++posts <= 2 ? json({ statusCode: null }) : success();
    };
    await assert.rejects(run(http), error => {
        assert.equal(error.message, "bingSession");
        assert.match(failure("en", error), /Bing rejected/);
        assert.match(failure("ko", error), /Bing.*거부/);
        return true;
    });
    assert.deepEqual([pages, posts], [2, 2]);
    await run(http);
    assert.equal(pages, 3);
});

test("cancellation during bootstrap or refusal stops further requests", async () => {
    for (const stop of ["GET", "POST"]) {
        let active = true;
        const methods = [];
        const http = async (url, init) => {
            methods.push(init.method);
            if (init.method === stop) active = false;
            return url === page ? bootstrap(html()) : refused;
        };
        await assert.rejects(run(http, "Hi", "auto", () => active), /cancelled/);
        assert.deepEqual(methods, stop === "GET" ? ["GET"] : ["GET", "POST"]);
    }
});

test("Bing transport and decoding errors never expose session data or suggest an API key", async () => {
    const fail = () => { throw new Error("fixture-sensitive"); };
    for (const [reply, reason] of [
        [fail, "network"], [() => ({ ok: false, status: 403 }), "bingSession"],
        [() => ({ ok: false, status: 429 }), "rate"], [() => ({ ok: true, json: fail }), "response"]
    ]) {
        const warnings = [];
        const http = async url => url === page ? bootstrap(html('[123,"fixture-sensitive"]')) : reply();
        http.warn = message => warnings.push(message);
        await assert.rejects(run(http), { message: reason });
        assert.doesNotMatch(warnings.join(" "), /fixture-sensitive|123/);
    }
    await assert.rejects(run(async () => ({ ok: false, status: 401 })), /bingSession/);
    await assert.rejects(run(async () => ({ ok: true, text: fail })), /response/);
});

test("malformed translation data is not treated as a token refusal", async () => {
    for (const reply of [json(null), json({}), json(Object.create({ statusCode: 403 })), json([]), json([{ translations: {} }]),
        success(2), success("  "), success("x".repeat(128001))]) {
        let sent = false;
        await assert.rejects(run(async url => {
            if (url === page) return bootstrap(html());
            if (sent) return success();
            sent = true;
            return reply;
        }), /response/);
    }
});
