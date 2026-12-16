import { test } from "node:test";
import assert from "node:assert/strict";
import { deepLanguages, googleLanguages, languageName, languageOptionCode, languageOptions, normalize } from "../src/core/languages.ts";
import { localeOf } from "../src/core/i18n.ts";

test("popular languages lead source and target choices before alphabetized alternatives", () => {
    assert.deepEqual(languageOptions("ko", "google", true).slice(0, 6).map(item => item.value),
        ["auto", "ko", "en", "ja", "zh-CN", "zh-TW"]);
    const deep = languageOptions("en", "deepl", false);
    assert.deepEqual(deep.slice(0, 6).map(item => item.value), ["KO", "EN-US", "EN-GB", "JA", "ZH-HANS", "ZH-HANT"]);
    assert.ok(deep.findIndex(item => item.label === "Acehnese") < deep.findIndex(item => item.label === "Afrikaans"));
});
test("complete bilingual provider catalogs", () => {
    assert.equal(new Set(googleLanguages).size, 134);
    assert.equal(new Set(deepLanguages).size, 128);
    for (const code of [...deepLanguages, ...googleLanguages]) {
        assert.match(languageName(code, "ko"), /[가-힣]/);
        assert.notEqual(languageName(code, "en"), code);
    }
    assert.equal(localeOf("auto", "ko-KR"), "ko");
    assert.equal(localeOf("auto", "en-US"), "en");
    assert.equal(localeOf("ko", "en-US"), "ko");
});
test("dialects survive DeepL targets, not source codes", () => {
    for (const service of ["deepl", "deepl-pro"]) {
        for (const [region, base, google] of [
            ["EN-US", "EN", "en"], ["EN-GB", "EN", "en"], ["PT-BR", "PT", "pt"],
            ["PT-PT", "PT", "pt"], ["ZH-HANS", "ZH", "zh-CN"], ["ZH-HANT", "ZH", "zh-TW"]
        ]) {
            assert.equal(normalize(region, service), region);
            assert.equal(normalize(region, service, true), base);
            assert.equal(normalize(region, "google"), google);
        }
    }
});
test("bidirectional aliases across providers", () => {
    for (const [google, azure, deep] of [
        ["iw", "he", "HE"], ["jw", "jv", "JV"], ["tl", "fil", "TL"], ["no", "nb", "NB"],
        ["zh-CN", "zh-Hans", "ZH-HANS"], ["zh-TW", "zh-Hant", "ZH-HANT"]
    ]) {
        assert.equal(normalize(google, "azure"), azure);
        assert.equal(normalize(google, "bing"), azure);
        assert.equal(normalize(azure, "deepl"), deep);
        assert.equal(normalize(deep, "google"), google);
    }
    assert.throws(() => normalize("auto", "google"), /language/);
    assert.throws(() => normalize("ace", "azure"), /language/);
});
test("Bing keeps region and script choices across catalog and request codes", () => {
    for (const [code, expected] of [
        ["PT_PT", "pt-PT"], ["pt-BR", "pt"], ["zh-Hant-HK", "zh-Hant"], ["zh_hans_tw", "zh-Hans"],
        ["ku", "kmr"], ["en-US", "en"]
    ]) {
        assert.equal(normalize(code, "bing"), expected);
        assert.equal(normalize(code, "bing", true), expected);
    }
    assert.equal(normalize("auto", "bing", true), "auto");
    assert.throws(() => normalize("auto", "bing"), /language/);
    assert.throws(() => normalize("ace", "bing"), /language/);
    assert.equal(languageOptionCode("PT-PT", "bing"), "pt-PT");
    assert.ok(languageOptions("en", "bing", false).some(o => o.value === "pt-PT" && o.label === "Portuguese (Portugal)"));
});
