import { test } from "node:test";
import assert from "node:assert/strict";
import { prepare, eligible, acceptAuthor, displayable, resolve, ignored } from "../src/core/text.ts";

test("Discord markup, mentions, spoiler, link and emoji are not translated", () => {
    const original = "**hi** ||hi|| [hi](https://example.org/a(b)) `hi` <@1> <@!2> <@&3> <#4> </foo bar:5> <:thing:6> <a:name:7> <t:123:R> @here";
    const masked = prepare(original);
    assert.equal(masked.plain.trim().replace(/\s+/g, " "), "hi hi hi");
    assert.equal(masked.restore(masked.body.replaceAll("hi", "안녕")),
        "**안녕** ||안녕|| [안녕](https://example.org/a(b)) `hi` <@1> <@!2> <@&3> <#4> </foo bar:5> <:thing:6> <a:name:7> <t:123:R> @here");
});
test("quoted, mixed-length, unfinished and inline runs respect line boundaries", () => {
    const text = "hi\r\n> ````js\r\n```\r\nhi\r\n> `````\r\nhi\n``hi `hi` \\` hi``\n~~~\nhi";
    const masked = prepare(text);
    assert.equal(masked.restore(masked.body.replaceAll("hi", "안녕")),
        "안녕\r\n> ````js\r\n```\r\nhi\r\n> `````\r\n안녕\n``hi `hi` \\` hi``\n~~~\nhi");
    assert.equal(prepare("\\`not code\\`").meaningful, true);
    assert.equal(prepare("`unclosed\n`").meaningful, true);
});
test("single-line fences preserve their code without consuming following prose", () => {
    for (const code of ["```x```", "~~~~x~~~~", "> ```x```"]) {
        const text = `${code} hello\nworld`;
        const masked = prepare(text);
        assert.equal(masked.plain.trim(), "hello\nworld");
        assert.equal(masked.restore(masked.body.replace("hello", "안녕")), `${code} 안녕\nworld`);
        assert.equal(eligible(text, masked, "ko", rules), true);
    }
});
test("ordinary punctuation, arithmetic and line breaks reach the provider as typed", () => {
    const text = "Hi (there) [yes]!\nA * B = some_value.\r\nWhat now?";
    assert.equal(prepare(text).body, text);
});
test("literal token collision, lost, duplicated, reordered and invented tokens", () => {
    const text = "\uE0000\uE001 <@1> and <@2>";
    const masked = prepare(text);
    assert.equal(masked.restore(masked.body), text);
    const [, first,, last] = masked.body.split(" ");
    for (const damaged of [first, first + first + last, last + first, first + last + first.replace("0", "9")])
        assert.throws(() => masked.restore(damaged), /integrity/);
});
const rules = { skipCode: true, skipSame: true, skipBots: true, skipOwn: true, maxChars: 40, maxLines: 2, confidence: .6 };
test("only meaningful language is eligible, including manual mode", () => {
    for (const input of [" ", "🙋🏻‍♀️", "∞★", "1,200.30!", "<#123>", "https://discord.com", "`only code`", "~~~\ncode", "<:hello:1>"])
        assert.equal(eligible(input, prepare(input), "ko", rules, true), false, input);
});
test("auto-only limits, slash commands, markers, same-script detection", () => {
    for (const input of ["/command test", "text\n-# (translated)", "text\n```", "abc".repeat(14), "a\nb\nc", "안녕 <@34>!"]) {
        assert.equal(eligible(input, prepare(input), "ko", rules), false, input);
        assert.equal(eligible(input, prepare(input), "ko", rules, true), true);
    }
    assert.equal(eligible("Hola", prepare("Hola"), "en", rules), true);
});
test("post-detection, unchanged and low confidence only suppress incoming auto", () => {
    const result = { text: "안녕", detected: "en", service: "google", confidence: .1 };
    assert.equal(displayable(result, "hi", "ko", rules, false), false);
    assert.equal(displayable(result, "hi", "ko", rules, true), true);
    assert.equal(displayable({ ...result, service: "azure" }, "hi", "ko", rules, false), true);
    assert.equal(displayable({ ...result, confidence: .9 }, "hi", "EN-US", rules, false), false);
    assert.equal(displayable({ ...result, confidence: .9 }, "안녕", "ko", rules, false), false);
});
test("ignore rules and channel over guild over global preferences", () => {
    const overrides = {
        "channel:1": { incoming: false, outTo: "ja", ignored: true },
        "guild:2": { incoming: true, outTo: "en", inTo: "ko", ignored: true },
        "user:3": { ignored: true }
    };
    assert.equal(ignored(overrides, "1"), true);
    assert.equal(ignored(overrides, "4", "2"), true);
    assert.equal(ignored(overrides, "4", undefined, "3"), true);
    assert.equal(acceptAuthor(rules, "5", { id: "5" }), false);
    assert.equal(acceptAuthor(rules, "5", { id: "6", bot: true }), false);
    const prefs = resolve({ incoming: true, outgoing: false }, overrides, "1", "2");
    assert.equal(prefs.incoming, false);
    assert.equal(prefs.inTo, "ko");
    assert.equal(prefs.outTo, "ja");
    assert.equal(prefs.outgoing, false);
});
