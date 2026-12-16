import { test } from "node:test";
import assert from "node:assert/strict";
import { azureEndpoint, translate, usage, redact } from "../src/core/providers.ts";

const config = { deepKey: "  fixture/1+2  ", azureKey: "fixture/3", region: "eastus", endpoint: "", fallback: false };
const ok = json => ({ ok: true, status: 200, json: () => json });
test("Azure accepts only canonical HTTPS endpoints", () => {
    assert.equal(azureEndpoint("https://TEST.cognitiveservices.azure.com/translator/text/v3.0/"),
        "https://test.cognitiveservices.azure.com/translator/text/v3.0/translate");
    assert.equal(azureEndpoint("https://api.cognitive.microsofttranslator.com"), "https://api.cognitive.microsofttranslator.com/translate");
    assert.equal(azureEndpoint("https://api-eur.api.cognitive.microsofttranslator.com/translate/"), "https://api-eur.api.cognitive.microsofttranslator.com/translate");
    for (const region of ["nam", "eur", "apc"]) {
        const origin = `https://api-${region}.cognitive.microsofttranslator.com`;
        assert.equal(azureEndpoint(origin), `${origin}/translate`);
    }
    assert.throws(() => azureEndpoint("https://api-nam.cognitive.microsofttranslator.com.evil.example"), /endpoint/);
    assert.throws(() => azureEndpoint("https://api-custom.cognitive.microsofttranslator.com"), /endpoint/);
    for (const endpoint of ["http://api.cognitive.microsofttranslator.com", "https://api.cognitive.microsofttranslator.com.evil.example",
        "https://api.cognitive.microsofttranslator.com:8080", "https://api.cognitive.microsofttranslator.com@evil.example",
        "https://x.cognitiveservices.azure.com?redirect=x", "https://a.cognitiveservices.azure.com/../x",
        "https://evil.example\\@test.cognitiveservices.azure.com", "https://cognitiveservices.azure.com"])
        assert.throws(() => azureEndpoint(endpoint), /endpoint/);
});
test("Google and Azure translate with synchronous JSON responses", async () => {
    const google = await translate(async url => {
        assert.match(url, /sl=auto&tl=ko&q=Hi%20%26%20bye/);
        return ok({ sentences: [{ trans: "안" }, { trans: "녕" }], src: "en", confidence: .8 });
    }, { ...config, service: "google" }, "Hi & bye", "auto", "ko");
    assert.equal(google.text, "안녕");
    assert.equal(google.confidence, .8);
    const azure = await translate(async (url, init) => {
        assert.match(url, /to=zh-Hant&from=he/);
        assert.deepEqual(init.body, [{ Text: "test" }]);
        assert.equal(init.headers["Ocp-Apim-Subscription-Region"], "eastus");
        return ok([{ translations: [{ text: "測試" }] }]);
    }, { ...config, service: "azure" }, "test", "iw", "zh-TW");
    assert.equal(azure.text, "測試");
});
test("DeepL Free/Pro translation and usage use the selected domain", async () => {
    for (const [service, host] of [["deepl", "api-free.deepl.com"], ["deepl-pro", "api.deepl.com"]]) {
        const provider = { ...config, service };
        const result = await translate(async (url, init) => {
            assert.equal(url, `https://${host}/v2/translate`);
            assert.deepEqual(init.body, { text: ["Hi"], target_lang: "PT-PT" });
            return ok({ translations: [{ text: "Olá" }] });
        }, provider, "Hi", "auto", "PT-PT");
        assert.equal(result.text, "Olá");
        assert.deepEqual(await usage(async (url, init) => {
            assert.equal(url, `https://${host}/v2/usage`);
            assert.equal(init.method, "GET");
            assert.equal(Object.hasOwn(init, "body"), false);
            return ok({ character_count: 23, character_limit: 500000 });
        }, provider), { character_count: 23, character_limit: 500000 });
    }
});
test("only quota and explicit consent permit a Google fallback", async () => {
    const provider = { ...config, service: "deepl" };
    const http = async url => url.includes("googleapis.com") ? ok({ sentences: [{ trans: "안녕" }] }) : { status: 456, ok: false };
    await assert.rejects(translate(http, provider, "Hi", "auto", "ko"), /quota/);
    provider.fallback = true;
    assert.equal((await translate(http, provider, "Hi", "auto", "ko")).service, "google");
    await assert.rejects(translate(async () => ({ status: 403 }), provider, "Hi", "auto", "ko"), /auth/);
});
test("network/provider errors and redaction never disclose raw or encoded secrets", async () => {
    const provider = { ...config, service: "azure" };
    const text = [config.deepKey, config.deepKey.trim(), encodeURIComponent(config.deepKey), "fixture%2F3", "fixture%2f1%2B2"].join(" ");
    assert.doesNotMatch(redact(text, provider), /fixture/);
    assert.equal(redact("fixture+key%21%7E", { ...provider, deepKey: " fixture key!~ " }), "[redacted]");
    await assert.rejects(translate(async () => { throw Error(text); }, provider, "Hi", "auto", "ko"), { message: "network" });
    await assert.rejects(translate(async () => ({ ok: false, status: 429, json: () => text }), provider, "Hi", "auto", "ko"), { message: "rate" });
});
