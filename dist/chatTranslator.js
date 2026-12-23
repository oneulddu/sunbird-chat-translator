// @name ChatTranslator
// @description Chat translation for Discord Phoenix on macOS and iOS
// @version 1.0.3
// @author oneulffu
// @permissions gateway http messages discord
"use strict";
(() => {
  // src/core/languages.ts
  var services = {
    google: "Google Translate",
    deepl: "DeepL Free",
    "deepl-pro": "DeepL Pro",
    azure: "Azure Translator",
    bing: "Bing Translator"
  };
  function keyless(service) {
    return service === "google" || service === "bing";
  }
  var catalog = `auto|Detect language|자동 감지
af|Afrikaans|아프리칸스어
sq|Albanian|알바니아어
am|Amharic|암하라어
ar|Arabic|아랍어
hy|Armenian|아르메니아어
as|Assamese|아삼어
ay|Aymara|아이마라어
az|Azerbaijani|아제르바이잔어
bm|Bambara|밤바라어
eu|Basque|바스크어
be|Belarusian|벨라루스어
bn|Bengali|벵골어
bho|Bhojpuri|보지푸리어
bs|Bosnian|보스니아어
bg|Bulgarian|불가리아어
ca|Catalan|카탈루냐어
ceb|Cebuano|세부아노어
ny|Chichewa|치체와어
zh-CN|Chinese (Simplified)|중국어 (간체)
zh-TW|Chinese (Traditional)|중국어 (번체)
co|Corsican|코르시카어
hr|Croatian|크로아티아어
cs|Czech|체코어
da|Danish|덴마크어
dv|Dhivehi|디베히어
doi|Dogri|도그리어
nl|Dutch|네덜란드어
en|English|영어
eo|Esperanto|에스페란토
et|Estonian|에스토니아어
ee|Ewe|에웨어
tl|Filipino (Tagalog)|필리핀어 (타갈로그어)
fi|Finnish|핀란드어
fr|French|프랑스어
fy|Frisian|프리지아어
gl|Galician|갈리시아어
ka|Georgian|조지아어
de|German|독일어
el|Greek|그리스어
gn|Guarani|과라니어
gu|Gujarati|구자라트어
ht|Haitian Creole|아이티 크리올어
ha|Hausa|하우사어
haw|Hawaiian|하와이어
iw|Hebrew|히브리어
hi|Hindi|힌디어
hmn|Hmong|몽어
hu|Hungarian|헝가리어
is|Icelandic|아이슬란드어
ig|Igbo|이그보어
ilo|Ilocano|일로카노어
id|Indonesian|인도네시아어
ga|Irish|아일랜드어
it|Italian|이탈리아어
ja|Japanese|일본어
jw|Javanese|자바어
kn|Kannada|칸나다어
kk|Kazakh|카자흐어
km|Khmer|크메르어
rw|Kinyarwanda|키냐르완다어
gom|Konkani|콘칸어
ko|Korean|한국어
kri|Krio|크리오어
ku|Kurdish (Kurmanji)|쿠르드어 (쿠르만지)
ckb|Kurdish (Sorani)|쿠르드어 (소라니)
ky|Kyrgyz|키르기스어
lo|Lao|라오어
la|Latin|라틴어
lv|Latvian|라트비아어
ln|Lingala|링갈라어
lt|Lithuanian|리투아니아어
lg|Luganda|루간다어
lb|Luxembourgish|룩셈부르크어
mk|Macedonian|마케도니아어
mai|Maithili|마이틸리어
mg|Malagasy|말라가시어
ms|Malay|말레이어
ml|Malayalam|말라얄람어
mt|Maltese|몰타어
mi|Maori|마오리어
mr|Marathi|마라티어
mni-Mtei|Meiteilon (Manipuri)|마니푸르어
lus|Mizo|미조어
mn|Mongolian|몽골어
my|Burmese|버마어
ne|Nepali|네팔어
no|Norwegian|노르웨이어
or|Odia|오리야어
om|Oromo|오로모어
ps|Pashto|파슈토어
fa|Persian|페르시아어
pl|Polish|폴란드어
pt|Portuguese|포르투갈어
pa|Punjabi|펀자브어
qu|Quechua|케추아어
ro|Romanian|루마니아어
ru|Russian|러시아어
sm|Samoan|사모아어
sa|Sanskrit|산스크리트어
gd|Scottish Gaelic|스코틀랜드 게일어
nso|Sepedi|북소토어
sr|Serbian|세르비아어
st|Sesotho|소토어
sn|Shona|쇼나어
sd|Sindhi|신디어
si|Sinhala|싱할라어
sk|Slovak|슬로바키아어
sl|Slovenian|슬로베니아어
so|Somali|소말리어
es|Spanish|스페인어
su|Sundanese|순다어
sw|Swahili|스와힐리어
sv|Swedish|스웨덴어
tg|Tajik|타지크어
ta|Tamil|타밀어
tt|Tatar|타타르어
te|Telugu|텔루구어
th|Thai|태국어
ti|Tigrinya|티그리냐어
ts|Tsonga|총가어
tr|Turkish|튀르키예어
tk|Turkmen|투르크멘어
ak|Twi|트위어
uk|Ukrainian|우크라이나어
ur|Urdu|우르두어
ug|Uyghur|위구르어
uz|Uzbek|우즈베크어
vi|Vietnamese|베트남어
cy|Welsh|웨일스어
xh|Xhosa|코사어
yi|Yiddish|이디시어
yo|Yoruba|요루바어
zu|Zulu|줄루어`;
  var extra = `ACE|Acehnese|아체어
AN|Aragonese|아라곤어
BA|Bashkir|바시키르어
BR|Breton|브르타뉴어
YUE|Cantonese|광둥어
PRS|Dari|다리어
EN-US|English (US)|영어 (미국)
EN-GB|English (UK)|영어 (영국)
PAM|Kapampangan|카팜팡안어
LMO|Lombard|롬바르드어
OC|Occitan|오크어
PAG|Pangasinan|팡가시난어
PT-BR|Portuguese (Brazil)|포르투갈어 (브라질)
PT-PT|Portuguese (Portugal)|포르투갈어 (포르투갈)
SCN|Sicilian|시칠리아어
ES-419|Spanish (Latin America)|스페인어 (중남미)
TN|Tswana|츠와나어
WO|Wolof|월로프어`;
  var names = /* @__PURE__ */ new Map();
  function register(data) {
    return data.split("\n").map((line) => {
      const [code, en, ko] = line.split("|");
      names.set(code, { en, ko });
      return code;
    });
  }
  var googleLanguages = register(catalog);
  var bingLanguages = [...googleLanguages, "pt-PT"];
  var deepOnly = register(extra);
  var aliases = new Map(Object.entries({
    iw: "HE",
    jw: "JV",
    no: "NB",
    ku: "KMR",
    "zh-CN": "ZH-HANS",
    "zh-TW": "ZH-HANT"
  }));
  var googleKey = new Map(googleLanguages.map((code) => [code.toLowerCase(), code]));
  for (const [code, deep2] of aliases) googleKey.set(deep2.toLowerCase(), code);
  googleKey.set("fil", "tl");
  googleKey.set("zh", "zh-CN");
  var googleOnly = new Set("am bm ny co dv doi en ee fy haw hmn ilo kn km rw gom kri lg mni-Mtei lus or pt nso ak".split(" "));
  var deepLanguages = [
    ...googleLanguages.filter((code) => !googleOnly.has(code)).map((code) => code === "auto" ? code : aliases.get(code) ?? code.toUpperCase()),
    ...deepOnly
  ];
  function googleCode(value) {
    const raw = value.trim().replaceAll("_", "-").toLowerCase();
    return googleKey.get(raw) ?? raw.split("-")[0];
  }
  function languageName(code, locale) {
    return (names.get(code.toUpperCase()) ?? names.get(googleCode(code)))?.[locale] ?? code;
  }
  var popular = "auto ko en EN-US EN-GB ja zh-CN zh-TW es fr de ru vi th id".split(" ");
  function languageOptions(locale, service, source) {
    const codes = service.startsWith("deepl") ? deepLanguages : service === "bing" ? bingLanguages : googleLanguages;
    const rank = (code) => {
      const index = popular.indexOf(code.startsWith("EN-") ? code : googleCode(code));
      return index < 0 ? popular.length : index;
    };
    return codes.filter((code) => source || code !== "auto").map((value) => ({ value, label: languageName(value, locale) })).sort((a, b) => rank(a.value) - rank(b.value) || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  }
  function bingCode(code) {
    const parts = code.trim().toLowerCase().split(/[-_]/);
    if (parts[0] === "pt" && parts[1] === "pt") return "pt-PT";
    if (parts[0] === "zh") {
      if (parts.includes("hans")) return "zh-CN";
      if (parts.includes("hant")) return "zh-TW";
      if (parts.includes("cn")) return "zh-CN";
      if (parts.includes("tw")) return "zh-TW";
    }
    return googleCode(code);
  }
  function languageOptionCode(code, service) {
    if (service === "bing") return bingCode(code);
    if (!service.startsWith("deepl") || code === "auto") return googleCode(code);
    try {
      return normalize(code, service);
    } catch (error) {
      if (error instanceof Error && error.message === "language") return void 0;
      throw error;
    }
  }
  function normalize(code, service, source = false) {
    const base = service === "bing" ? bingCode(code) : googleCode(code);
    if (base === "auto" && source) return "auto";
    if (service === "bing" && base === "pt-PT") return base;
    if (service === "google" || service === "azure" || service === "bing") {
      if (!googleLanguages.includes(base) || base === "auto") throw new Error("language");
      if (service === "google") return base;
      switch (base) {
        case "zh-CN":
          return "zh-Hans";
        case "zh-TW":
          return "zh-Hant";
        case "tl":
          return "fil";
        default:
          return aliases.get(base)?.toLowerCase() ?? base;
      }
    }
    const direct = code.trim().toUpperCase().replaceAll("_", "-");
    const target = deepLanguages.includes(direct) ? direct : base === "en" ? "EN-US" : base === "pt" ? "PT-BR" : aliases.get(base) ?? base.toUpperCase();
    if (!deepLanguages.includes(target)) throw new Error("language");
    return source ? target.split("-")[0] : target;
  }

  // src/core/text.ts
  var fence = /^[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})(.*)$/;
  var protectedPart = /\\[\\`*_~|[\]()<>#]|`+|\[|<https?:\/\/[^\s>`|]+>|(?:\]\()?https?:\/\/[^\s<>()`|]+(?:\([^\s<>()`|]*\)[^\s<>()`|]*)*|<a?:[\w~]+:\d+>|<@[!&]?\d+>|<#\d+>|<\/[^:>\r\n]+:\d+>|<t:-?\d+(?::[tTdDfFRsS])?>|<id:(?:customize|browse|guide|linked-roles|home)>|@(?:everyone|here)\b|^\s*(?:>{1,3}|#{1,3}|-#)[ \t]+|\*+|_+|~{2,}|\|\||[\uE000\uE001]+/gi;
  function scan(input) {
    const fragments = [];
    const emphasis = [];
    let hasFence = false;
    function add(raw, display) {
      const item = { raw, display };
      if (raw) fragments.push(item);
      return item;
    }
    function close(marker2) {
      const open = emphasis.at(-1);
      if (!open || open.raw[0] !== marker2[0]) return false;
      const width = (open.display ?? open.raw).length;
      if (width === marker2.length) emphasis.pop();
      else if (width === 3) {
        open.display = open.raw.slice(marker2.length);
        return true;
      } else if (marker2.length === 3 && emphasis.at(-2)?.raw === marker2.slice(width)) {
        emphasis.pop();
        emphasis.pop().display = "";
      } else return false;
      open.display = "";
      return true;
    }
    function inline(line) {
      let cursor = 0;
      let link;
      const matches = [...line.matchAll(protectedPart)];
      for (let i = 0; i < matches.length; i++) {
        const match = matches[i];
        const part = match[0];
        const start = match.index;
        add(line.slice(cursor, start));
        cursor = start + part.length;
        if (part.startsWith("`")) {
          let close2 = i + 1;
          while (close2 < matches.length && matches[close2][0] !== part) close2++;
          if (close2 < matches.length) {
            i = close2;
            const end = matches[i].index;
            cursor = end + part.length;
            add(line.slice(start, cursor), line.slice(start + part.length, end));
            continue;
          }
        }
        if (/^(?:`{3,}|~{3,})$/.test(part) && line.slice(0, start).endsWith("||")) {
          return { marker: part, start };
        }
        if (part === "[") link = add(part);
        else if (part.startsWith("](")) {
          const closed = line[cursor] === ")";
          if (closed) cursor++;
          const raw = line.slice(start, cursor);
          if (link && closed) {
            link.display = "";
            add(raw, "");
          } else add(raw, raw);
          link = void 0;
        } else if (/^(?:\*{1,3}|_{1,3}|~~)$/.test(part)) {
          const before = line[start - 1] ?? "", after = line[cursor] ?? "";
          const underscore = part.startsWith("_");
          if (/\S/.test(before) && !(underscore && /[a-z0-9]/i.test(after)) && close(part)) add(part, "");
          else {
            const item = add(part, part.length === 1 ? void 0 : part);
            if (/\S/.test(after) && !(underscore && /[a-z0-9]/i.test(before))) emphasis.push(item);
          }
        } else if (/^https?:/i.test(part)) {
          const trimmed = part.replace(/[.,:;!?]+$/, "");
          let url = trimmed;
          const suffixes = [];
          while (emphasis.length) {
            const open = emphasis.at(-1);
            const marker2 = open.display ?? open.raw;
            if (!url.endsWith(marker2)) break;
            close(marker2);
            suffixes.push(marker2);
            url = url.slice(0, -marker2.length);
          }
          if (!suffixes.length) add(part, part);
          else {
            add(url, url);
            for (const marker2 of suffixes.reverse()) add(marker2, "");
            add(part.slice(trimmed.length));
          }
        } else if (part.startsWith("\\")) add(part, part.slice(1));
        else if (/^\s*(?:>|#|-#)/.test(part)) add(part, "");
        else {
          add(part, part.replace(/^<a?:([\w~]+):\d+>$/, ":$1:").replace(/^<(\/[^:>]+):\d+>$/, "$1").replace(/^<(@[!&]?|#)(\d+)>$/, "$1$2"));
        }
      }
      add(line.slice(cursor));
    }
    const lines = input.split(/(\r\n|\n|\r)/);
    for (let i = 0; i < lines.length; i += 2) {
      while (lines[i]) {
        const open = fence.exec(lines[i]);
        if (open && open[2].includes(open[1])) {
          const end = lines[i].length - open[2].length + open[2].indexOf(open[1]) + open[1].length;
          add(lines[i].slice(0, end), open[2].slice(0, open[2].indexOf(open[1])));
          lines[i] = lines[i].slice(end);
          continue;
        }
        const block2 = open ? { marker: open[1], start: 0 } : inline(lines[i]);
        if (!block2) break;
        hasFence = true;
        const start = i;
        let tail = "";
        for (i += 2; i < lines.length; i += 2) {
          const close2 = fence.exec(lines[i]);
          if (close2 && close2[1].startsWith(block2.marker)) {
            tail = close2[2];
            break;
          }
        }
        const raw = lines.slice(start, i + 1).join("");
        add(raw.slice(block2.start, raw.length - tail.length), lines.slice(start + 2, i - 1).join(""));
        if (!tail) break;
        lines[i] = tail;
      }
      if (lines[i + 1]) add(lines[i + 1]);
    }
    return { fragments, hasFence };
  }
  function mobileText(text) {
    let visible = "", hidden = false;
    for (const { raw, display } of scan(text).fragments) {
      if (raw === "||") {
        if (!hidden) visible += "▰▰▰";
        hidden = !hidden;
      } else if (!hidden) visible += display ?? raw;
    }
    return visible.replace(/\r\n?/g, "\n").trimEnd();
  }
  function prepare(input) {
    let prefix = "";
    while (input.includes(prefix)) prefix += "";
    const { fragments, hasFence } = scan(input);
    const parts = [];
    let body = "", plain = "", hidden = false, hasSpoiler = false;
    for (const { raw, display } of fragments) {
      if (display === void 0) {
        body += raw;
        plain += raw;
      } else {
        body += `${prefix}${parts.length}`;
        plain += " ";
        parts.push({ raw, hidden });
        if (raw === "||") {
          hasSpoiler = true;
          hidden = !hidden;
        }
      }
    }
    function restore(output) {
      if (hasSpoiler && /\|\||`|~~~/.test(output)) throw new Error("integrity");
      const seen = /* @__PURE__ */ new Set();
      let masked = false;
      const restored = output.replace(new RegExp(`${prefix}\\s*(\\d+)\\s*|[]`, "g"), (_, digits, offset) => {
        const index = Number(digits);
        const part = parts[index];
        if (!part || String(index) !== digits || seen.has(index)) throw new Error("integrity");
        seen.add(index);
        if (part.raw === "||") {
          if (output[offset - 1] === "\\") throw new Error("integrity");
          masked = !masked;
        } else if (masked !== part.hidden) throw new Error("integrity");
        return part.raw;
      });
      if (seen.size !== parts.length) throw new Error("integrity");
      return restored;
    }
    return { body, plain, hasFence, restore, meaningful: /\p{L}/u.test(plain) };
  }
  function* messageChunks(text, maxUnits) {
    if (text.length <= maxUnits) {
      yield text;
      return;
    }
    let start = 0, boundary = 0;
    for (const { 0: unit, index } of text.matchAll(/\uE000+(?:\d+\uE001)?|\r\n|./gsu)) {
      if (unit.length > maxUnits) throw new Error("tooLong");
      if (index + unit.length - start > maxUnits) {
        const end = boundary > start && index + unit.length - boundary <= maxUnits ? boundary : index;
        yield text.slice(start, end);
        start = end;
      }
      if (/\s/.test(unit)) boundary = index + unit.length;
    }
    yield text.slice(start);
  }
  function sameScript(plain, target) {
    const letters = plain.replace(/[^\p{L}]/gu, "");
    switch (googleCode(target)) {
      case "ko":
        return /^\p{Script=Hangul}+$/u.test(letters);
      case "ja":
        return /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(letters) && /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(letters);
      case "th":
        return /^\p{Script=Thai}+$/u.test(letters);
      case "el":
        return /^\p{Script=Greek}+$/u.test(letters);
      default:
        return false;
    }
  }
  var marker = /(?:^|\n)\s*(?:-#\s*)?(?:\*?\((?:translated|번역됨)\)\*?|translated from\s+[^\n]+|translated by chattranslator|번역됨)\s*$|`\([^`\n]+\s→\s[^`\n]+\)`\s*$/i;
  function skipReason(input, prepared, target, rules, manual = false) {
    if (!manual && rules.skipCode && prepared.hasFence) return "codeBlock";
    if (!prepared.meaningful) return "nothing";
    if (manual) return;
    if (/^\s*\//.test(input) || rules.skipTranslated !== false && marker.test(input) || rules.skipSame && sameScript(prepared.plain, target)) return "nothing";
    if (rules.maxChars > 0 && input.length > rules.maxChars) return "tooLong";
    if (rules.maxLines > 0 && input.split(/\r\n|\r|\n/).length > rules.maxLines) return "tooManyLines";
  }
  function eligible(...args) {
    return !skipReason(...args);
  }
  function lowConfidence(result, rules) {
    return result.service === "google" && result.confidence !== void 0 && result.confidence < rules.confidence;
  }
  function displayable(result, input, target, rules, manual) {
    if (manual) return true;
    if (rules.skipSame && (googleCode(result.detected) === googleCode(target) || input.trim() === result.text.trim())) return false;
    return !lowConfidence(result, rules);
  }
  function resolve(global, overrides, channel, guild) {
    return { ...global, ...guild && overrides[`guild:${guild}`], ...overrides[`channel:${channel}`] };
  }
  function ignored(overrides, channel, guild, user) {
    return !!(overrides[`channel:${channel}`]?.ignored || guild && overrides[`guild:${guild}`]?.ignored || user && overrides[`user:${user}`]?.ignored);
  }
  function acceptAuthor(rules, account, author) {
    return !!author && !(rules.skipBots && author.bot || rules.skipOwn && author.id === account);
  }

  // src/core/providers.ts
  function redact(text, provider) {
    const secrets = /* @__PURE__ */ new Set();
    for (const raw of [provider.deepKey, provider.azureKey]) {
      for (const s of [raw, raw.trim()]) {
        if (!s) continue;
        secrets.add(s);
        const encoded = encodeURIComponent(s);
        secrets.add(encoded);
        secrets.add(encoded.replaceAll("%20", "+").replace(/[!'()~]/g, (ch) => `%${ch.charCodeAt(0).toString(16)}`));
      }
    }
    for (const value of [...secrets].sort((a, b) => b.length - a.length)) {
      if (!value.includes("%")) text = text.replaceAll(value, "[redacted]");
      else {
        const literal = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        text = text.replace(new RegExp(literal, "gi"), "[redacted]");
      }
    }
    return text;
  }
  var azureDefault = "https://api.cognitive.microsofttranslator.com";
  function azureEndpoint(value) {
    const match = /^https:\/\/([a-z0-9.-]+)(?:\/translator\/text\/v3\.0)?(?:\/translate)?\/*$/i.exec(value.trim() || azureDefault);
    if (!match) throw new Error("endpoint");
    const host = match[1].toLowerCase();
    const regional = /^api-(nam|eur|apc)\.cognitive\.microsofttranslator\.com$/.test(host);
    const custom = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:api\.cognitive\.microsofttranslator\.com|cognitiveservices\.azure\.com)$/.test(host);
    if (!regional && !custom && `https://${host}` !== azureDefault) throw new Error("endpoint");
    return `https://${host}${host.endsWith(".cognitiveservices.azure.com") ? "/translator/text/v3.0" : ""}/translate`;
  }
  var MIN_HTTP_MS = 1e3;
  var defaultRetryMs = 1e3;
  async function request(http2, operation, url, init, retry) {
    let response;
    try {
      response = await http2(url, init);
    } catch (error) {
      http2.warn?.(`${operation}: phoenix.fetch failed${error instanceof TypeError ? " (TypeError)" : ""}`);
      throw new Error("network");
    }
    if (!response.ok) {
      http2.warn?.(`${operation}: HTTP ${Number.isInteger(response.status) ? response.status : "error"}`);
      switch (response.status) {
        case 401:
        case 403:
          throw new Error(operation === "Bing" ? "bingSession" : "auth");
        case 456:
          throw new Error("quota");
        case 429: {
          if (!retry || retry.used || !retry.active()) throw new Error("rate");
          const { context, active } = retry;
          const budget = context.deadline - Date.now() - MIN_HTTP_MS;
          if (budget <= 0) throw new Error("rate");
          const seconds = String(Object.entries(response.headers ?? {}).find(([key3]) => key3.toLowerCase() === "retry-after")?.[1]).trim();
          const delay = /^\d+(?:\.\d+)?$/.test(seconds) ? Number(seconds) * 1e3 : defaultRetryMs;
          retry.used = true;
          await context.delay(Math.min(delay, budget));
          if (!active()) throw new Error("cancelled");
          if (context.deadline - Date.now() < MIN_HTTP_MS) throw new Error("rate");
          return request(http2, operation, url, init);
        }
        case 400:
          throw new Error("invalid");
        default:
          throw new Error("network");
      }
    }
    return response;
  }
  async function json(http2, operation, url, init, retry) {
    const response = await request(http2, operation, url, init, retry);
    try {
      return response.json();
    } catch {
      http2.warn?.(`${operation}: invalid JSON`);
      throw new Error("response");
    }
  }
  var bingOrigin = "https://www.bing.com";
  var bingPage = `${bingOrigin}/translator`;
  var bingAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
  var bingChunkUnits = 2800;
  var bingBodyBytes = 128 * 1024;
  var bingHtmlUnits = 2 * 1024 * 1024;
  var bingIdUnits = 1024;
  var bingTupleUnits = 8192;
  var bingTokenUnits = 4096;
  var bingResultUnits = 128e3;
  var bingDefaultLifetimeMs = 6e5;
  var bingMinLifetimeMs = 6e4;
  var bingRefreshMarginMs = 3e4;
  function encode(value) {
    try {
      return encodeURIComponent(value).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
    } catch {
      throw new Error("invalid");
    }
  }
  function bingConfig(response) {
    let html;
    try {
      html = response.text?.();
    } catch {
      throw new Error("response");
    }
    if (typeof html !== "string" || html.length > bingHtmlUnits) throw new Error("response");
    const ig = /IG:\s*"([^"]+)"/.exec(html)?.[1];
    const iid = /data-iid="([^"]+)"/.exec(html)?.[1];
    const raw = /params_AbusePreventionHelper\s*=\s*(\[[^\]]+\])/.exec(html)?.[1];
    if (!ig || ig.length > bingIdUnits || !iid || iid.length > bingIdUnits || !raw || raw.length > bingTupleUnits || !/^\[\s*[1-9]\d*\s*,/.test(raw)) throw new Error("response");
    let tuple;
    try {
      tuple = JSON.parse(raw);
    } catch {
      throw new Error("response");
    }
    const [key3, token, lifetime = bingDefaultLifetimeMs] = tuple;
    if (tuple.length < 2 || tuple.length > 3 || !Number.isSafeInteger(key3) || typeof token !== "string" || !token || token.length > bingTokenUnits || !Number.isFinite(lifetime) || lifetime < 0) throw new Error("response");
    return {
      ig: encode(ig),
      iid: encode(iid),
      key: key3,
      token: encode(token),
      expires: Date.now() + Math.max(bingMinLifetimeMs, lifetime) - bingRefreshMarginMs
    };
  }
  var bingSessions = /* @__PURE__ */ new WeakMap();
  async function bootstrap(http2, session, active, context) {
    while (!session.config || Date.now() >= session.config.expires) {
      if (!active()) throw new Error("cancelled");
      const pending = session.pending;
      if (pending?.active()) {
        await (context ? context.wait(pending.ready) : pending.ready);
        continue;
      }
      const page = request(http2, "Bing", bingPage, {
        method: "GET",
        headers: { Accept: "text/html", "User-Agent": bingAgent }
      });
      let release;
      const ready = new Promise((resolve2) => {
        release = resolve2;
      });
      session.pending = { active, ready };
      try {
        const response = await (context ? context.wait(page) : page);
        if (!active()) throw new Error("cancelled");
        session.config = bingConfig(response);
      } finally {
        if (session.pending?.ready === ready) delete session.pending;
        release();
      }
    }
    return session.config;
  }
  async function bing(http2, text, source, target, active, retry) {
    let session = bingSessions.get(http2);
    if (!session) {
      session = { sequence: 0 };
      bingSessions.set(http2, session);
    }
    const from = source === "auto" ? "auto-detect" : source;
    let translated = "", detected;
    for (const chunk of messageChunks(text, bingChunkUnits)) {
      const content = chunk.trim();
      if (!content) {
        translated += chunk;
        continue;
      }
      for (let retried = false; ; retried = true) {
        if (!active()) throw new Error("cancelled");
        const config = await bootstrap(http2, session, active, retry?.context);
        if (!active()) throw new Error("cancelled");
        const body = `fromLang=${encode(from)}&text=${encode(content)}&token=${config.token}&key=${config.key}&to=${encode(target)}&tryFetchingGenderDebiasedTranslations=false`;
        if (body.length > bingBodyBytes) throw new Error("tooLong");
        const url = `${bingOrigin}/ttranslatev3?isVertical=1&&IG=${config.ig}&IID=${config.iid}&SFX=${++session.sequence}&ref=TThis&edgepdftranslator=1`;
        const root = await json(http2, "Bing", url, {
          method: "POST",
          body,
          headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            Accept: "application/json",
            Origin: bingOrigin,
            Referer: bingPage,
            "User-Agent": bingAgent
          }
        }, retry);
        if (!active()) throw new Error("cancelled");
        if (!Array.isArray(root)) {
          if (!root || typeof root !== "object" || !Object.hasOwn(root, "statusCode"))
            throw new Error("response");
          if (session.config === config) delete session.config;
          if (retried) throw new Error("bingSession");
          continue;
        }
        const entries = root[0]?.translations;
        const result = entries?.[0]?.text;
        if (!Array.isArray(entries) || typeof result !== "string" || result.length > bingResultUnits || !result.trim())
          throw new Error("response");
        const language = root[0]?.detectedLanguage?.language;
        if (typeof language === "string") detected ??= language;
        const start = chunk.indexOf(content);
        translated += chunk.slice(0, start) + result + chunk.slice(start + content.length);
        break;
      }
    }
    return { translated: translated.replace(/\r\n?/g, "\n"), detected };
  }
  function key(raw) {
    const trimmed = raw.trim();
    if (!trimmed || /[\r\n]/.test(trimmed)) throw new Error("auth");
    return trimmed;
  }
  function deep(http2, provider, body) {
    const domain = provider.service === "deepl-pro" ? "api" : "api-free";
    const operation = body === void 0 ? "usage" : "translate";
    return json(http2, `DeepL ${operation}`, `https://${domain}.deepl.com/v2/${operation}`, {
      ...body === void 0 ? { method: "GET" } : { method: "POST", body },
      headers: { Authorization: `DeepL-Auth-Key ${key(provider.deepKey)}`, "Content-Type": "application/json" }
    });
  }
  async function usage(http2, provider) {
    if (!provider.service.startsWith("deepl")) throw new Error("deepOnly");
    const data = await deep(http2, provider);
    const count = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
    if (!count(data?.character_count) || !count(data.character_limit)) throw new Error("response");
    const result = { character_count: data.character_count, character_limit: data.character_limit };
    for (const key3 of ["api_key_character_count", "api_key_character_limit"]) {
      if (count(data[key3])) result[key3] = data[key3];
    }
    for (const key3 of ["start_time", "end_time"]) {
      const value = data[key3];
      if (typeof value === "string" && Number.isFinite(Date.parse(value))) result[key3] = new Date(value).toISOString();
    }
    return result;
  }
  async function translate(http2, provider, text, from, to, active = () => true, context) {
    const { service } = provider;
    const retry = context && { context, active, used: false };
    const source = normalize(from, service, true);
    const target = normalize(to, service);
    let translated, detected, confidence;
    if (service === "google") {
      const data = await json(http2, "Google", `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&dj=1&sl=${source}&tl=${target}&q=${encodeURIComponent(text)}`, void 0, retry);
      if (!Array.isArray(data?.sentences)) throw new Error("response");
      translated = data.sentences.map((s) => typeof s?.trans === "string" ? s.trans : "").join("");
      detected = data.src ?? data.ld_result?.srclangs?.[0];
      confidence = data.confidence ?? data.ld_result?.srclangs_confidences?.[0];
    } else if (service === "bing") {
      ({ translated, detected } = await bing(http2, text, source, target, active, retry));
    } else if (service === "azure") {
      const url = `${azureEndpoint(provider.endpoint)}?api-version=3.0&to=${target}${source === "auto" ? "" : `&from=${source}`}`;
      const headers = { "Content-Type": "application/json", "Ocp-Apim-Subscription-Key": key(provider.azureKey) };
      if (provider.region.trim()) headers["Ocp-Apim-Subscription-Region"] = key(provider.region);
      const data = await json(
        http2,
        "Azure",
        url,
        { method: "POST", headers, body: [{ Text: text }] }
      );
      translated = data?.[0]?.translations?.[0]?.text;
      detected = data?.[0]?.detectedLanguage?.language;
    } else {
      try {
        const data = await deep(http2, provider, {
          text: [text],
          target_lang: target,
          ...source === "auto" ? {} : { source_lang: source }
        });
        translated = data?.translations?.[0]?.text;
        detected = data?.translations?.[0]?.detected_source_language;
      } catch (error) {
        if (provider.fallback && error instanceof Error && error.message === "quota" && active())
          return translate(http2, { ...provider, service: "google" }, text, from, to, active, context);
        throw error;
      }
    }
    if (typeof translated !== "string" || !translated.trim()) throw new Error("response");
    return {
      text: translated,
      service,
      detected: typeof detected === "string" ? detected : source,
      confidence: Number.isFinite(confidence) ? confidence : void 0
    };
  }

  // src/core/cache.ts
  function cyrb64(input) {
    let a = 3735928559, b = 1103547991;
    for (let i = 0; i < input.length; i++) {
      a = Math.imul(a ^ input.charCodeAt(i), 2654435761);
      b = Math.imul(b ^ input.charCodeAt(i), 1597334677);
    }
    a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
    b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
    return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
  }
  function identity(provider, account, channel, from, to, text) {
    const service = provider.service;
    const credentials = keyless(service) ? [] : service === "azure" ? [cyrb64(provider.azureKey.trim()), azureEndpoint(provider.endpoint), provider.region.trim()] : [cyrb64(provider.deepKey.trim()), provider.fallback];
    const target = normalize(to, service);
    const tuple = JSON.stringify([account, service, credentials, normalize(from, service, true), target, channel, cyrb64(text)]);
    return { key: cyrb64(tuple), channel, language: googleCode(target) };
  }
  function validEntry(entry) {
    const result = entry?.result;
    return typeof entry?.key === "string" && /^[0-9a-f]{16}$/.test(entry.key) && typeof entry.channel === "string" && typeof entry.language === "string" && !!entry.language && Number.isFinite(entry.created) && entry.created >= 0 && typeof result?.text === "string" && !!result.text.trim() && typeof result.detected === "string" && typeof result.service === "string" && Object.hasOwn(services, result.service) && (result.confidence === void 0 || Number.isFinite(result.confidence));
  }
  var namespace = "ct:cache:";
  var dayMs = 864e5;
  var hitPersistMs = 6e4;
  var writeDelayMs = 3e3;
  var maxWriteDelayMs = 15e3;
  var Cache = class {
    store;
    scheduler;
    now;
    key = "";
    max = 1500;
    ttl = 30 * dayMs;
    entries = /* @__PURE__ */ new Map();
    hits = 0;
    misses = 0;
    pending;
    dirty = false;
    lastWrite = 0;
    saveSoon;
    onStorageError;
    constructor(store, scheduler, now = Date.now, onStorageError) {
      this.store = store;
      this.scheduler = scheduler;
      this.now = now;
      this.onStorageError = onStorageError;
      this.saveSoon = scheduler.debounce(writeDelayMs, maxWriteDelayMs, () => this.flush());
    }
    configure(account, max = 1500, days = 30) {
      const key3 = account ? namespace + account : "";
      this.max = Math.min(5e3, Math.max(0, Math.floor(max)));
      this.ttl = Math.max(0, days) * dayMs;
      let cleanup = false;
      if (this.key !== key3) {
        this.flush();
        this.dirty = false;
        this.lastWrite = 0;
        this.key = key3;
        this.hits = this.misses = 0;
        this.entries.clear();
        if (key3) {
          let stored;
          try {
            stored = this.store.get(key3);
          } catch (error) {
            this.key = "";
            if (!this.onStorageError) throw error;
            this.onStorageError();
            return;
          }
          if (Array.isArray(stored)) {
            for (const entry of stored) {
              if (!validEntry(entry) || this.expired(entry)) {
                cleanup = true;
                continue;
              }
              if (this.entries.delete(entry.key)) cleanup = true;
              this.entries.set(entry.key, entry);
            }
          } else if (stored !== void 0) {
            this.onStorageError?.();
            cleanup = true;
          }
        }
      } else {
        for (const entry of this.entries.values()) if (this.expired(entry)) {
          this.entries.delete(entry.key);
          cleanup = true;
        }
      }
      while (this.entries.size > this.max) {
        this.entries.delete(this.entries.keys().next().value);
        cleanup = true;
      }
      if (cleanup) this.changed();
    }
    expired(entry) {
      return this.now() - entry.created >= this.ttl;
    }
    get(id) {
      const entry = this.entries.get(id.key);
      if (!entry || this.expired(entry)) {
        if (this.entries.delete(id.key)) this.changed();
        this.misses++;
        return;
      }
      this.hits++;
      this.entries.delete(id.key);
      this.entries.set(id.key, entry);
      this.dirty = true;
      if (!this.pending) {
        this.pending = this.scheduler.after(Math.max(writeDelayMs, this.lastWrite + hitPersistMs - this.now()), () => this.flush());
      }
      return entry.result;
    }
    put(id, result, provider) {
      if (!this.key || !this.max || !this.ttl || result.service !== provider.service) return;
      if (result.text !== redact(result.text, provider) || result.detected !== redact(result.detected, provider)) return;
      this.entries.delete(id.key);
      this.entries.set(id.key, { ...id, created: this.now(), result });
      if (this.entries.size > this.max) this.entries.delete(this.entries.keys().next().value);
      this.changed();
    }
    stats() {
      const expired = [...this.entries.values()].filter((entry) => this.expired(entry)).length;
      return { entries: this.entries.size, expired, hits: this.hits, misses: this.misses };
    }
    clear(scope, value) {
      if (scope === "all") {
        for (const key3 of this.store.keys()) if (key3.startsWith(namespace) && key3 !== this.key) this.store.delete(key3);
      }
      const remaining = new Map(this.entries);
      for (const entry of remaining.values()) {
        if (scope === "account" || scope === "all" || (scope === "expired" ? this.expired(entry) : entry[scope] === value))
          remaining.delete(entry.key);
      }
      this.persist(remaining);
      this.entries = remaining;
      if (scope === "account" || scope === "all") this.hits = this.misses = 0;
    }
    changed() {
      this.dirty = true;
      this.saveSoon.schedule();
    }
    cancelScheduled() {
      this.saveSoon.cancel();
      this.pending?.();
      this.pending = void 0;
    }
    persist(entries) {
      if (!this.key) return;
      if (entries.size) this.store.set(this.key, [...entries.values()]);
      else this.store.delete(this.key);
      this.cancelScheduled();
      this.dirty = false;
      this.lastWrite = this.now();
    }
    flush() {
      if (!this.dirty) return;
      try {
        this.persist(this.entries);
      } catch (error) {
        this.cancelScheduled();
        if (!this.onStorageError) throw error;
        this.onStorageError();
      }
    }
  };

  // src/core/i18n.ts
  var labels = {
    general: ["General", "일반"],
    showAdvanced: ["Show advanced settings", "고급 설정 보기"],
    advancedHint: ["Filters, limits and cache. Hidden settings stay active.", "필터, 제한 및 캐시를 관리합니다. 숨겨도 설정은 유지됩니다."],
    incomingHint: ["Translate messages in the open channel.", "현재 보고 있는 채널의 메시지를 번역합니다."],
    outgoingHint: ["Translate messages before sending. Use the composer for channel exceptions.", "전송 전에 번역합니다. 입력창에서 채널별로 변경할 수 있습니다."],
    displayHint: ["Choose how to show translations.", "번역문 표시 방식을 선택합니다."],
    replaceMessageContent: ["Replace message body locally", "내 화면에서 메시지 본문 교체"],
    showOriginal: ["Show original below replaced text", "교체 시 원문 아래에 표시"],
    showOriginalHint: ["Show the original text beneath messages replaced inline", "본문을 번역문으로 교체했을 때 원문을 아래에 함께 표시합니다"],
    replaceHint: [
      "No Discord server edits. Queued for all signed-in accounts: normally immediate on macOS, next gateway event on iOS. Turning this off or unloading requests restoration.",
      "서버가 아닌 로그인된 계정들의 로컬 본문을 바꿉니다. macOS는 보통 즉시, iOS는 다음 게이트웨이 이벤트에 적용합니다. 끄거나 종료하면 원문 복원을 요청합니다."
    ],
    folded: ["Collapsed", "접힘"],
    localError: ["Could not update the local message.", "로컬 메시지를 변경할 수 없습니다."],
    previewHint: ["Choose the translation or original before sending.", "번역문과 원문 중 보낼 내용을 선택합니다."],
    mobileHint: ["Always asks before sending. Keep replies and files with the default mode.", "항상 전송 전에 확인합니다. 기본 방식은 답장과 첨부를 유지합니다."],
    fallbackHint: ["Also shares messages with Google if your quota runs out.", "할당량이 소진되면 메시지가 Google에도 전송됩니다."],
    auto: ["Automatic", "자동"],
    locale: ["Interface language", "화면 언어"],
    service: ["Translation service", "번역 서비스"],
    incoming: ["Auto-translate received messages", "받은 메시지 자동 번역"],
    outgoing: ["Auto-translate sent messages", "보낼 메시지 자동 번역"],
    inFrom: ["Received · source", "수신 · 원문 언어"],
    inTo: ["Incoming language", "수신 번역 언어"],
    outFrom: ["Sent · source", "발신 · 원문 언어"],
    outTo: ["Outgoing language", "발신 번역 언어"],
    display: ["Display mode", "표시 방식"],
    dual: ["Original and translation", "원문과 번역문"],
    translated: ["Emphasize translation", "번역문 강조"],
    toggle: ["Toggle per message", "메시지별 전환"],
    compact: ["Compact", "간단히"],
    simpleMode: ["Hide language labels", "언어 표시 숨기기"],
    collapseAt: ["Collapse after characters (0: off)", "접을 글자 수 (0: 해제)"],
    status: ["Quick settings and status", "빠른 설정 및 상태"],
    channelSettings: ["This channel", "이 채널"],
    globalSettings: ["Global settings", "전역 설정"],
    tools: ["Tools", "도구"],
    allSettings: ["All settings", "전체 설정"],
    backToQuick: ["Back to quick settings", "빠른 설정으로 돌아가기"],
    appearance: ["Translation display", "번역 표시"],
    filters: ["Filters and diagnostics", "필터 및 진단"],
    limits: ["API keys and limits", "API 키 및 제한"],
    configured: ["Configured", "설정됨"],
    notConfigured: ["Not configured", "미설정"],
    editLimits: [
      "Edit API keys and limits in User Settings → Sunbird → Plugins → ChatTranslator.",
      "API 키와 수치 제한은 사용자 설정 → Sunbird → 플러그인 → ChatTranslator에서 변경하세요."
    ],
    channelHint: ["Open a channel to see its translation switches here.", "채널을 열면 여기에 해당 채널의 자동 번역 스위치가 표시됩니다."],
    loadChannelSettings: ["Load channel settings", "채널 설정 불러오기"],
    credentials: ["API settings · keys are stored in plain text", "API 설정 · 키는 평문으로 저장됩니다"],
    deepKey: ["DeepL API key", "DeepL API 키"],
    azureKey: ["Azure subscription key", "Azure 구독 키"],
    endpointLabel: ["Azure endpoint (HTTPS)", "Azure 엔드포인트 (HTTPS)"],
    region: ["Azure region", "Azure 지역"],
    fallback: ["Use Google when DeepL quota runs out", "DeepL 할당량 소진 시 Google 사용"],
    fallbackUsed: ["DeepL quota exceeded · Google used", "DeepL 할당량 소진 · Google로 번역함"],
    connection: ["Test connection", "연결 테스트"],
    connected: ["Connection successful", "연결 성공"],
    usage: ["DeepL usage", "DeepL 사용량"],
    used: ["Characters used", "사용 문자 수"],
    remaining: ["Remaining", "남은 문자 수"],
    keyQuota: ["API key quota", "API 키 할당량"],
    billing: ["Billing period", "청구 기간"],
    close: ["Close", "닫기"],
    copy: ["Copy", "복사"],
    preview: ["Preview before sending", "전송 전 미리보기"],
    mobileMode: ["Mobile interception", "모바일 전송 방식"],
    request: ["Preserve replies and attachments", "답장·첨부 유지"],
    send: ["Plain text only (loses replies and files)", "텍스트만 전송 (답장·첨부 손실)"],
    skipCode: ["Skip code blocks", "코드 블록 제외"],
    skipBots: ["Skip bots", "봇 제외"],
    skipOwn: ["Skip my messages", "내 메시지 제외"],
    skipSame: ["Skip same-language messages", "같은 언어 제외"],
    skipTranslated: ["Skip messages marked as translated", "이미 번역된 메시지 제외"],
    showFailureReasons: ["Show automatic translation failure and skip reasons", "자동 번역 실패·건너뛴 이유 표시"],
    tooLong: ["Character limit exceeded", "글자 수 제한 초과"],
    tooManyLines: ["Line limit exceeded", "줄 수 제한 초과"],
    codeBlock: ["Skipped code block", "코드 블록 제외"],
    lowConfidence: ["Low Google confidence", "Google 번역 신뢰도 낮음"],
    maxChars: ["Auto-translate character limit (0: none)", "자동 번역 글자 제한 (0: 없음)"],
    maxLines: ["Auto-translate line limit (0: none)", "자동 번역 줄 제한 (0: 없음)"],
    confidence: ["Minimum Google confidence", "Google 최소 신뢰도"],
    loose: ["Loose · 0.5", "느슨함 · 0.5"],
    balanced: ["Balanced · 0.8", "균형 · 0.8"],
    strict: ["Strict · 0.9", "엄격함 · 0.9"],
    concurrency: ["Concurrent requests", "동시 요청 수"],
    maxEntries: ["Cache entries (0–5000)", "캐시 항목 수 (0~5000)"],
    ttlDays: ["Cache lifetime in days (0: off)", "캐시 보관 일수 (0: 사용 안 함)"],
    cacheStats: ["Cache status", "캐시 상태"],
    cache: ["Manage cache", "캐시 관리"],
    entries: ["Entries", "항목"],
    hits: ["Hits", "적중"],
    misses: ["Misses", "미적중"],
    expired: ["Expired", "만료됨"],
    account: ["Current account", "현재 계정"],
    all: ["All accounts", "전체 계정"],
    channel: ["Channel", "채널"],
    guild: ["Server", "서버"],
    user: ["Author", "작성자"],
    currentLanguage: ["Current target language", "현재 번역 언어"],
    clear: ["Clear cache", "캐시 삭제"],
    cleared: ["Cache cleared", "캐시를 삭제했습니다"],
    clearFailed: ["Could not finish clearing the cache. Try again.", "캐시 삭제를 완료하지 못했습니다. 다시 시도하세요."],
    export: ["Copy settings without keys", "키를 제외한 설정 복사"],
    copied: ["Copied", "복사 완료"],
    translate: ["Translate", "번역하기"],
    copyTranslation: ["Copy translation", "번역문 복사"],
    copyOriginal: ["Copy original", "원문 복사"],
    hide: ["Hide translation", "원문만 보기"],
    showTranslation: ["Show translation", "번역문 보기"],
    menu: ["Translator options…", "번역 설정…"],
    retranslate: ["Retranslate", "다시 번역"],
    expand: ["Expand fully", "전체 펼치기"],
    collapse: ["Collapse", "접기"],
    collapsed: ["Collapsed · Expand from the message menu", "접힘 · 메시지 메뉴에서 펼치기"],
    languages: ["Change channel languages…", "채널 언어 설정…"],
    guildLanguages: ["Change server languages…", "서버 언어 변경…"],
    reset: ["Use defaults", "기본값 사용"],
    resetChannel: ["Reset channel settings", "채널 설정 초기화"],
    resetGuild: ["Reset server settings", "서버 설정 초기화"],
    ignoreChannel: ["Ignore this channel", "이 채널 무시"],
    ignoreGuild: ["Ignore this server", "이 서버 무시"],
    ignoreUser: ["Ignore author", "작성자 무시"],
    ignoreList: ["Ignore list", "무시 목록 관리"],
    ignoreScope: ["Ignore type", "무시 대상"],
    add: ["Add", "추가"],
    ignoreHelp: [
      "Use /ct ignore <user|channel|guild> <id> or /ct unignore <user|channel|guild> <id>.",
      "/ct ignore <user|channel|guild> <ID> 또는 /ct unignore <user|channel|guild> <ID>를 사용하세요."
    ],
    clearIgnores: ["Clear all ignores for this account", "현재 계정의 무시 목록 비우기"],
    noIgnores: ["No ignored entries", "무시 목록이 비어 있습니다"],
    ignored: ["Ignored", "무시 목록에 추가함"],
    unignore: ["Stop ignoring", "무시 해제"],
    setKorean: ["Set Korean", "한국어로 설정"],
    shortcuts: ["Keyboard shortcuts", "키보드 단축키"],
    shortcutHint: ["⌘⇧T: toggle incoming translation · ⌘⌥T: translate next message (1×)", "⌘⇧T: 수신 자동 번역 전환 · ⌘⌥T: 다음 1회 번역 전환"],
    oncePanel: ["Translate next (1×)", "다음 1회 번역 (1×)"],
    globalIn: ["Global received auto-translate", "전체 수신 자동 번역"],
    globalOut: ["Global sent auto-translate", "전체 발신 자동 번역"],
    channelIn: ["Auto-translate incoming in this channel", "이 채널 수신 자동 번역"],
    channelAuto: ["Auto-translate this channel", "이 채널 자동 번역"],
    thisLanguages: ["Change this channel’s languages…", "이 채널 언어 변경…"],
    channelOut: ["Auto-translate outgoing in this channel", "이 채널 발신 자동 번역"],
    receive: ["Incoming", "수신"],
    sendLabel: ["Outgoing", "발신"],
    autoIn: ["Auto-translate incoming", "수신 자동 번역"],
    autoOut: ["Auto-translate outgoing", "발신 자동 번역"],
    serverSettings: ["Server settings", "서버 설정"],
    choiceFailed: ["Could not open the selection menu.", "선택 메뉴를 열 수 없습니다."],
    on: ["On", "켜짐"],
    off: ["Off", "꺼짐"],
    noChannel: ["Open a channel or use /ct there first.", "먼저 채널을 열거나 해당 채널에서 /ct를 사용하세요."],
    noAccount: ["Waiting for Discord account.", "Discord 계정 정보를 기다리는 중입니다."],
    storageError: ["Could not access translator storage.", "번역기 저장소에 접근하지 못했습니다."],
    duplicate: ["Duplicate send blocked.", "중복 전송을 차단했습니다."],
    noGuild: ["Could not verify channel settings.", "채널 설정을 확인할 수 없습니다."],
    noMessage: ["Message unavailable", "메시지를 찾지 못했습니다"],
    nothing: ["No translatable text", "번역할 문자가 없습니다"],
    original: ["Original", "원문"],
    previewTitle: ["Review translation", "번역 미리보기"],
    translatedSend: ["Send translated", "번역문 전송"],
    originalSend: ["Send original", "원문 전송"],
    retry: ["Retry", "다시 시도"],
    cancel: ["Cancel", "취소"],
    failed: ["Translation failed", "번역 실패"],
    sendFailed: ["Could not confirm delivery. Check the channel.", "전송 결과를 확인할 수 없습니다. 채널을 확인하세요."],
    language: ["Unsupported language for this provider", "이 서비스에서 지원하지 않는 언어입니다"],
    auth: ["Check the API key and subscription", "API 키와 구독을 확인하세요"],
    endpoint: ["Untrusted Azure endpoint", "허용되지 않은 Azure 엔드포인트입니다"],
    deepOnly: ["Select DeepL Free or Pro", "DeepL Free 또는 Pro를 선택하세요"],
    quota: ["Quota exceeded", "할당량을 초과했습니다"],
    rate: ["Too many requests", "요청이 너무 많습니다"],
    invalid: ["Provider rejected the request", "번역 서비스가 요청을 거절했습니다"],
    network: ["Service unavailable", "서비스에 연결할 수 없습니다"],
    bingSession: ["Bing rejected the translation session. Try again later.", "Bing에서 번역 세션을 거부했습니다. 잠시 후 다시 시도하세요."],
    response: ["Invalid response", "잘못된 응답입니다"],
    timeout: ["Request timed out", "요청 시간이 초과되었습니다"],
    queueTimeout: ["Queue wait timed out", "대기 시간이 초과되었습니다"],
    cancelled: ["Cancelled", "취소됨"],
    busy: ["Queue full", "대기열이 가득 찼습니다"],
    integrity: ["Protected text was modified", "보호된 문자열이 변경되었습니다"],
    privacy: ["Enabled messages are shared with the selected provider.", "번역하는 메시지는 선택한 서비스로 전송됩니다."],
    command: ["Translate text or use send, preview, toggle, status, lang, usage, ignore, unignore", "텍스트 번역 또는 send, preview, toggle, status, lang, usage, ignore, unignore 사용"]
  };
  function localeOf(choice, locale) {
    return choice === "auto" ? /^ko(?:-|_|$)/i.test(locale ?? "") ? "ko" : "en" : choice;
  }
  function label(locale, key3) {
    return labels[key3][locale === "en" ? 0 : 1];
  }
  function failure(locale, error) {
    const key3 = error instanceof Error ? error.message : "";
    return label(locale, Object.hasOwn(labels, key3) ? key3 : "failed");
  }

  // src/core/queue.ts
  var Scheduler = class {
    tasks = /* @__PURE__ */ new Set();
    sleep;
    disposed = false;
    constructor(sleep) {
      this.sleep = sleep;
    }
    after(ms, callback) {
      if (this.disposed) throw new Error("cancelled");
      const cancel = () => {
        this.tasks.delete(cancel);
      };
      this.tasks.add(cancel);
      void this.sleep(ms).then(() => {
        if (this.tasks.delete(cancel)) callback();
      });
      return cancel;
    }
    debounce(ms, maxWaitMs2, callback) {
      let idle, ceiling;
      function cancel() {
        idle?.();
        ceiling?.();
        idle = ceiling = void 0;
      }
      function fire() {
        cancel();
        callback();
      }
      return {
        schedule: () => {
          idle?.();
          idle = this.after(ms, fire);
          ceiling ??= this.after(maxWaitMs2, fire);
        },
        cancel
      };
    }
    race(work, ms) {
      return new Promise((resolve2, reject) => {
        const abort = () => reject(new Error("cancelled"));
        const cancel = this.after(ms, () => {
          this.tasks.delete(abort);
          reject(new Error("timeout"));
        });
        this.tasks.add(abort);
        work.then(resolve2, reject).finally(() => {
          this.tasks.delete(abort);
          cancel();
        });
      });
    }
    dispose() {
      this.disposed = true;
      for (const cancel of this.tasks) cancel();
      this.tasks.clear();
    }
  };
  var Queue = class {
    scheduler;
    jobs = /* @__PURE__ */ new Map();
    waiting = { interactive: /* @__PURE__ */ new Set(), background: /* @__PURE__ */ new Set() };
    running = /* @__PURE__ */ new Set();
    disposed = false;
    options;
    constructor(scheduler, options = {
      concurrency: 4,
      interactive: 32,
      background: 96,
      queueMs: 1e4,
      requestMs: 15e3
    }) {
      this.scheduler = scheduler;
      this.options = options;
    }
    setConcurrency(limit) {
      if (!Number.isInteger(limit) || limit < 1) throw new Error("concurrency");
      this.options.concurrency = limit;
      this.pump();
    }
    request(sharedKey, priority, work) {
      const key3 = sharedKey ?? /* @__PURE__ */ Symbol();
      let cancel = () => {
      };
      const promise = new Promise((resolve2, reject) => {
        if (this.disposed) throw new Error("cancelled");
        const lane = this.waiting[priority];
        const existing = this.jobs.get(key3);
        const promote = existing && priority === "interactive" && this.waiting.background.has(existing);
        if ((!existing || promote) && lane.size >= this.options[priority]) throw new Error("busy");
        const job = existing ?? {
          key: key3,
          work,
          subscribers: /* @__PURE__ */ new Set(),
          stopTimer: this.scheduler.after(this.options.queueMs, () => this.fail(job, "queueTimeout"))
        };
        if (!existing || promote) {
          if (promote) this.waiting.background.delete(job);
          lane.add(job);
          this.jobs.set(key3, job);
        }
        const subscriber = { resolve: resolve2, reject };
        job.subscribers.add(subscriber);
        cancel = () => {
          if (!job.subscribers.delete(subscriber)) return;
          reject(new Error("cancelled"));
          if (!job.subscribers.size) this.remove(job);
        };
        this.pump();
      });
      return { promise, cancel: () => cancel() };
    }
    remove(job) {
      job.stopTimer();
      this.jobs.delete(job.key);
      this.waiting.interactive.delete(job);
      this.waiting.background.delete(job);
      job.subscribers.clear();
      job.interrupt?.();
      if (this.running.delete(job)) this.pump();
    }
    fail(job, reason) {
      for (const sub of job.subscribers) sub.reject(new Error(reason));
      this.remove(job);
    }
    pump() {
      while (this.running.size < this.options.concurrency) {
        const lane = this.waiting.interactive.size ? this.waiting.interactive : this.waiting.background;
        const job = lane.values().next().value;
        if (!job) break;
        lane.delete(job);
        this.running.add(job);
        job.stopTimer();
        job.stopTimer = this.scheduler.after(this.options.requestMs, () => this.fail(job, "timeout"));
        void this.run(job);
      }
    }
    async run(job) {
      const active = () => this.jobs.get(job.key) === job;
      function wait(promise, stop) {
        return new Promise((resolve2, reject) => {
          job.interrupt = () => {
            stop?.();
            reject(new Error("cancelled"));
          };
          promise.then(resolve2, reject);
          if (!active()) job.interrupt();
        }).finally(() => {
          job.interrupt = void 0;
        });
      }
      try {
        const value = await job.work(active, {
          deadline: Date.now() + this.options.requestMs,
          wait,
          delay: (ms) => {
            let stop;
            const timer = new Promise((resolve2) => {
              stop = this.scheduler.after(ms, resolve2);
            });
            return wait(timer, stop);
          }
        });
        for (const sub of job.subscribers) sub.resolve(value);
      } catch (error) {
        for (const sub of job.subscribers) sub.reject(error instanceof Error ? error : new Error("network"));
      } finally {
        if (active()) this.remove(job);
      }
    }
    invalidate() {
      this.waiting.interactive.clear();
      this.waiting.background.clear();
      for (const job of this.jobs.values()) this.fail(job, "cancelled");
    }
    dispose() {
      this.disposed = true;
      this.invalidate();
    }
  };

  // src/sunbird/settings.ts
  function settings(locale, service, mobile, changed, redrawOriginals, open, previous) {
    const t = (key3) => label(locale, key3);
    const toggle = (key3, value, hint) => ({
      type: "switch",
      title: t(key3),
      default: value,
      onChange: changed,
      ...hint && { description: t(hint) }
    });
    const number = (key3, value) => ({ type: "number", title: t(key3), default: value, onChange: changed });
    const button = (key3) => ({ type: "button", title: t(key3), onPress: () => open(key3) });
    const select = (key3, options, value) => ({ type: "select", title: t(key3), options, default: value, onChange: changed });
    const choice = (key3, values2, value) => select(key3, values2.map((value2) => ({ value: value2, label: t(value2) })), value);
    const languages = (key3, source, value) => select(key3, languageOptions(locale, service, source), value);
    const deep2 = {
      deepKey: { type: "secret", title: t("deepKey"), default: "", onChange: changed },
      fallback: toggle("fallback", false, "fallbackHint"),
      usage: button("usage")
    };
    const azure = {
      azureKey: { type: "secret", title: t("azureKey"), default: "", onChange: changed },
      region: { type: "text", title: t("region"), default: "", onChange: changed },
      endpoint: { type: "text", title: t("endpointLabel"), default: azureDefault, onChange: changed }
    };
    const main = {
      general: { type: "notice", title: t("general"), description: t("privacy") },
      locale: select("locale", [
        { value: "auto", label: t("auto") },
        { value: "ko", label: "한국어" },
        { value: "en", label: "English" }
      ], "auto"),
      service: select("service", Object.keys(services).map((value) => ({ value, label: services[value] })), "google"),
      credentials: { type: "notice", title: t("credentials") },
      ...deep2,
      ...azure,
      incoming: toggle("incoming", false, "incomingHint"),
      inFrom: languages("inFrom", true, "auto"),
      inTo: languages("inTo", false, service.startsWith("deepl") ? "KO" : "ko"),
      outgoing: toggle("outgoing", false, "outgoingHint"),
      outFrom: languages("outFrom", true, "auto"),
      outTo: languages("outTo", false, service.startsWith("deepl") ? "EN-US" : "en"),
      preview: toggle("preview", true, "previewHint"),
      replaceMessageContent: toggle("replaceMessageContent", true, "replaceHint"),
      showOriginal: { ...toggle("showOriginal", false, "showOriginalHint"), onChange: redrawOriginals },
      display: { ...choice("display", ["translated", "dual", "toggle", "compact"], "translated"), description: t("displayHint") },
      status: button("status"),
      ignoreList: button("ignoreList"),
      shortcuts: toggle("shortcuts", true, "shortcutHint"),
      connection: button("connection"),
      showAdvanced: toggle("showAdvanced", false, "advancedHint")
    };
    const legacy = phoenix.settings.define({ ...main, confidence: number("confidence", 0) }).confidence;
    const thresholds = [
      { value: "0", label: t("off") },
      { value: "0.5", label: t("loose") },
      { value: "0.8", label: t("balanced") },
      { value: "0.9", label: t("strict") }
    ];
    const custom = Number.isFinite(legacy) && legacy > 0 && legacy <= 1 && !thresholds.some((item) => item.value === String(legacy));
    if (custom) thresholds.push({ value: String(legacy), label: String(legacy) });
    const advanced = {
      simpleMode: toggle("simpleMode", false),
      mobileMode: { ...choice("mobileMode", ["request", "send"], "request"), description: t("mobileHint") },
      skipCode: toggle("skipCode", true),
      skipBots: toggle("skipBots", true),
      skipOwn: toggle("skipOwn", true),
      skipSame: toggle("skipSame", true),
      skipTranslated: toggle("skipTranslated", true),
      showFailureReasons: toggle("showFailureReasons", false),
      maxChars: number("maxChars", 2e3),
      maxLines: number("maxLines", 20),
      collapseAt: number("collapseAt", 480),
      confidence: select("confidence", thresholds, custom ? String(legacy) : "0"),
      concurrency: number("concurrency", 4),
      maxEntries: number("maxEntries", 1500),
      ttlDays: number("ttlDays", 30),
      cache: button("cache"),
      export: button("export")
    };
    const schema = { ...main, ...advanced };
    const converted = {};
    if (previous) for (const field of ["inFrom", "inTo", "outFrom", "outTo"]) {
      const next = languageOptionCode(previous[field], service);
      if (next && schema[field].options.some((option) => option.value === next)) converted[field] = next;
      else phoenix.ui.toast(t("language"));
    }
    const full = phoenix.settings.define(schema);
    if (legacy > 0 && legacy <= 1 && !custom) full.confidence = String(legacy);
    const { showAdvanced, fallback, replaceMessageContent } = full;
    const hidden = /* @__PURE__ */ new Set();
    if (!replaceMessageContent) hidden.add("showOriginal");
    if (keyless(service) && !full.deepKey && !full.azureKey) hidden.add("credentials");
    if (!service.startsWith("deepl")) for (const key3 of Object.keys(deep2)) hidden.add(key3);
    if (service !== "azure") for (const key3 of Object.keys(azure)) hidden.add(key3);
    const inactiveSecrets = ["deepKey", "azureKey"].filter((key3) => hidden.has(key3) && full[key3]);
    for (const key3 of inactiveSecrets) hidden.delete(key3);
    if (!(service === "google" || service.startsWith("deepl") && fallback)) hidden.add("confidence");
    hidden.add(mobile ? "preview" : "mobileMode");
    if (mobile) hidden.add("shortcuts");
    const controls2 = Object.fromEntries(Object.entries(schema).filter(
      ([key3, spec]) => !hidden.has(key3) && (spec.type === "switch" || spec.type === "select")
    ));
    if (!showAdvanced) for (const key3 of Object.keys(advanced)) hidden.add(key3);
    const snapshot = {};
    for (const key3 of hidden) {
      if (["button", "notice"].includes(schema[key3].type)) continue;
      snapshot[key3] = { value: full[key3], enumerable: true };
    }
    const visible = Object.fromEntries(Object.entries(schema).filter(([key3]) => !hidden.has(key3)));
    const live = phoenix.settings.define(visible);
    Object.assign(live, converted);
    const values = Object.create(live, snapshot);
    function write(key3, value) {
      const spec = schema[key3];
      if (spec.type === "switch" ? typeof value !== "boolean" : !spec.options.some((item) => item.value === value))
        throw new TypeError(`Invalid choice for ${key3}`);
      const target = hidden.has(key3) ? phoenix.settings.define(schema) : values;
      Object.assign(target, { [key3]: value });
    }
    function limit(key3) {
      const value = values[key3];
      return Number.isFinite(value) ? value : schema[key3].default;
    }
    function exportConfig() {
      const output = {};
      for (const key3 of Object.keys(schema)) {
        if (["secret", "button", "notice"].includes(schema[key3].type)) continue;
        const value = values[key3];
        output[key3] = typeof value === "string" ? redact(value, values) : value;
      }
      return JSON.stringify(output, null, 2);
    }
    const needsRefresh = () => showAdvanced !== values.showAdvanced || fallback !== values.fallback || replaceMessageContent !== values.replaceMessageContent || inactiveSecrets.some((key3) => !values[key3]);
    return { service, needsRefresh, values, controls: controls2, write, hidden, exportConfig, limit };
  }

  // src/sunbird/recovery.ts
  var key2 = "ct:replaced";
  var maxEntries = 200;
  var maxVariants = 4;
  var idleMs = 250;
  var maxWaitMs = 1e3;
  function recent(bodies) {
    return [...new Set(bodies)].slice(0, maxVariants);
  }
  var Recovery = class {
    loaded = false;
    entries = /* @__PURE__ */ new Map();
    dirty = false;
    save;
    warn;
    constructor(scheduler, warn) {
      this.warn = warn;
      this.save = scheduler.debounce(idleMs, maxWaitMs, () => this.flush());
    }
    load() {
      if (this.loaded) return;
      try {
        const saved = phoenix.storage.get(key2);
        for (const [id, entry] of Object.entries(saved ?? {}).slice(-maxEntries)) {
          if (typeof entry?.original !== "string" || typeof entry.translated !== "string" || !(entry.editedTimestamp === null || typeof entry.editedTimestamp === "string")) continue;
          const { original, translated, editedTimestamp, detected, target } = entry;
          const variants = Array.isArray(entry.variants) ? entry.variants.filter((body) => typeof body === "string") : [entry.displayed ?? translated];
          this.entries.set(id, { original, translated, editedTimestamp, detected, target, variants: recent(variants) });
        }
        this.loaded = true;
      } catch {
        this.warn();
      }
    }
    get ready() {
      return this.loaded;
    }
    has(id) {
      return this.entries.has(id);
    }
    observe(message, authoritative, canConfirmOriginal) {
      const { id, content } = message;
      const edited = message.edited_timestamp ?? null;
      const entry = this.entries.get(id);
      if (!entry) return;
      const matches = content === entry.translated || entry.variants.includes(content);
      if (edited !== entry.editedTimestamp) {
        if (entry.editedTimestamp && (edited === null || Date.parse(edited) < Date.parse(entry.editedTimestamp))) return;
        this.forget(id);
        return;
      }
      if (content === entry.original) {
        if (canConfirmOriginal) this.forget(id);
        return;
      }
      if (matches) {
        this.entries.delete(id);
        this.entries.set(id, entry);
        return entry;
      }
      if (authoritative) this.forget(id);
    }
    put(id, { displayed, ...entry }) {
      const previous = this.entries.get(id);
      const variants = previous?.editedTimestamp === entry.editedTimestamp ? previous.variants : [];
      this.entries.delete(id);
      this.entries.set(id, { ...entry, variants: recent([displayed, ...variants]) });
      if (this.entries.size > maxEntries) this.entries.delete(this.entries.keys().next().value);
      this.dirty = true;
      if (this.entries.size === 1) this.flush();
      else this.save.schedule();
    }
    forget(id) {
      if (!this.entries.delete(id)) return;
      this.dirty = true;
      this.save.schedule();
    }
    flush() {
      this.save.cancel();
      if (!this.dirty) return;
      try {
        if (this.entries.size) phoenix.storage.set(key2, Object.fromEntries(this.entries));
        else phoenix.storage.delete(key2);
        this.dirty = false;
      } catch {
        this.warn();
      }
    }
    clear() {
      for (const stored of phoenix.storage.keys()) {
        if (stored === key2 || stored.startsWith(`${key2}:`)) phoenix.storage.delete(stored);
      }
      this.save.cancel();
      this.entries.clear();
      this.dirty = false;
      this.loaded = true;
    }
  };

  // src/sunbird/runtime.ts
  var http = (url, init) => init === void 0 ? phoenix.fetch(url) : phoenix.fetch(url, init);
  http.warn = (message) => phoenix.log.warn(message);
  var firstAccountRetryMs = 250;
  var maxAccountRetryMs = 8e3;
  var messagesFilter = { pathPrefix: "/channels/", pathSuffix: "/messages" };
  var channelOf = (path) => /^\/channels\/(\d+)\/messages(?:\?|$)/.exec(path)?.[1];
  function on(event, run) {
    const signal = phoenix.gateway[event];
    if (signal) phoenix.on(signal, run);
  }
  var Runtime = class {
    mobile = phoenix.platform === "ios" || phoenix.platform === "android";
    scheduler = new Scheduler((ms) => phoenix.sleep(ms));
    queue = new Queue(this.scheduler);
    cache = new Cache(phoenix.storage, this.scheduler, Date.now, () => phoenix.log.warn(this.t("storageError")));
    recovery = new Recovery(this.scheduler, () => phoenix.log.warn(this.t("storageError")));
    once = /* @__PURE__ */ new Set();
    handles = [];
    guilds = /* @__PURE__ */ new Map();
    guildLookups = /* @__PURE__ */ new Map();
    guildRules = false;
    incomingOverride = false;
    guildOutgoing = false;
    account = "";
    active = "";
    activeEpoch = 0;
    channelEpoch = 0;
    viewResolution;
    generation = 0;
    disposed = false;
    locale = "en";
    overrides = {};
    overridesLoaded = false;
    userLocale;
    accountProbe;
    retryAccount;
    retryDelayMs = firstAccountRetryMs;
    schema = this.define("google");
    reset = [];
    relabel = /* @__PURE__ */ new Set();
    uiRefresh = () => {
    };
    redrawOriginals = () => {
    };
    panel = () => {
    };
    get config() {
      return this.schema.values;
    }
    get controls() {
      return this.schema.controls;
    }
    setSetting(key3, value) {
      const { hidden, write, service } = this.schema;
      try {
        write(key3, value);
      } finally {
        if (hidden.has(key3)) this.schema = this.define(service);
      }
      if (key3 === "showOriginal") this.redrawOriginals();
      else this.configure();
    }
    get rules() {
      const { limit, values: { skipBots, skipOwn, skipCode, skipSame, skipTranslated } } = this.schema;
      const confidence = Number(this.config.confidence);
      return {
        skipBots,
        skipOwn,
        skipCode,
        skipSame,
        skipTranslated,
        maxChars: limit("maxChars"),
        maxLines: limit("maxLines"),
        confidence: Number.isFinite(confidence) && confidence >= 0 && confidence <= 1 ? confidence : 0
      };
    }
    get collapseAt() {
      return this.schema.limit("collapseAt");
    }
    exportConfig() {
      return this.schema.exportConfig();
    }
    t = (key3) => label(this.locale, key3);
    error(error) {
      return failure(this.locale, error);
    }
    notify(key3) {
      phoenix.ui.toast(this.t(key3));
    }
    valid(epoch) {
      return !this.disposed && epoch === this.generation;
    }
    onReset(callback) {
      this.reset.push(callback);
    }
    localized(register2) {
      let remove = register2();
      this.relabel.add(() => {
        remove();
        remove = register2();
      });
      this.handles.push(() => remove());
    }
    define(service, previous) {
      const afterChange = (apply) => () => {
        void Promise.resolve().then(() => {
          if (!this.disposed) apply();
        });
      };
      return settings(
        this.locale,
        service,
        this.mobile,
        afterChange(() => this.configure()),
        afterChange(() => this.redrawOriginals()),
        (key3) => this.panel(key3),
        previous
      );
    }
    start(panel, refresh) {
      this.panel = panel;
      this.uiRefresh = refresh;
      this.configure(true);
      on("ready", (event) => {
        if (this.mobile || this.account === event.user.id) this.identify(event.user);
        else if (!this.account) void this.ensureAccount();
      });
      on("userUpdate", (user) => {
        if (user.id === this.account) this.identify(user);
      });
      on("guildCreate", (guild) => {
        for (const channel of guild.channels ?? []) this.recordGuild(channel.id, guild.id);
      });
      if (!this.mobile) phoenix.onAccountSwitch?.((id) => {
        this.cancelDiscovery();
        this.identify({ id });
        void this.ensureAccount(true);
      });
      void this.ensureAccount();
      phoenix.onUnload(() => {
        this.disposed = true;
        this.cancelDiscovery();
        this.viewResolution = void 0;
        this.queue.dispose();
        for (const clear of this.reset) clear();
        this.once.clear();
        this.guilds.clear();
        this.guildLookups.clear();
        this.overrides = {};
        this.scheduler.dispose();
        this.relabel.clear();
        for (const remove of this.handles.splice(0).reverse()) remove();
        this.cache.configure("");
      });
    }
    cancelDiscovery() {
      this.accountProbe = void 0;
      this.retryAccount?.();
      this.retryAccount = void 0;
      this.retryDelayMs = firstAccountRetryMs;
    }
    async ensureAccount(refresh = false) {
      if (this.disposed || this.accountProbe || this.account && !refresh) return;
      this.retryAccount?.();
      this.retryAccount = void 0;
      const probe = this.accountProbe = /* @__PURE__ */ Symbol();
      let user;
      try {
        user = await phoenix.discord.me();
      } catch {
        if (this.accountProbe === probe && this.retryDelayMs === firstAccountRetryMs)
          phoenix.log.warn(this.t("noAccount"));
        user = null;
      }
      if (this.disposed || this.accountProbe !== probe) return;
      this.accountProbe = void 0;
      if (user && (!this.account || user.id === this.account)) this.identify(user);
      if (this.account) return;
      this.retryAccount = this.scheduler.after(this.retryDelayMs, () => void this.ensureAccount());
      this.retryDelayMs = Math.min(maxAccountRetryMs, this.retryDelayMs * 2);
    }
    identify(user) {
      if (!user.id || this.disposed) return;
      const changed = user.id !== this.account;
      if (changed) {
        this.cancelDiscovery();
        if (this.account) {
          this.guilds.clear();
          if (this.active) this.channelEpoch++;
          this.active = "";
          this.activeEpoch++;
        }
        this.once.clear();
        this.userLocale = user.locale;
      } else if (user.locale) this.userLocale = user.locale;
      if (changed || localeOf(this.config.locale, this.userLocale) !== this.locale) this.configure(false, user.id);
    }
    configure(initial = false, account = this.account) {
      this.invalidate(account);
      const locale = localeOf(this.config.locale, this.userLocale);
      const changed = locale !== this.locale;
      this.locale = locale;
      const switching = this.schema.service !== this.config.service;
      if (changed || switching || this.schema.needsRefresh())
        this.schema = this.define(this.config.service, switching && !initial ? this.config : void 0);
      if (changed) for (const relabel of this.relabel) relabel();
      const { limit } = this.schema;
      this.cache.configure(this.account, limit("maxEntries"), limit("ttlDays"));
      this.queue.setConcurrency(Math.max(1, Math.floor(limit("concurrency"))));
      this.uiRefresh();
    }
    invalidate(account = this.account) {
      this.generation++;
      this.viewResolution = void 0;
      this.queue.invalidate();
      this.guildLookups.clear();
      if (account !== this.account) {
        this.loadOverrides(account);
        this.recovery.load();
        this.account = account;
      }
      for (const clear of this.reset) clear();
    }
    applyOverrides(overrides) {
      this.overrides = overrides;
      this.guildRules = Object.keys(this.overrides).some((key3) => key3.startsWith("guild:"));
      this.incomingOverride = Object.entries(this.overrides).some(([key3, rule]) => (key3.startsWith("channel:") || key3.startsWith("guild:")) && rule.incoming === true);
      this.guildOutgoing = Object.entries(this.overrides).some(([key3, rule]) => key3.startsWith("guild:") && rule.outgoing === true);
    }
    observeUser(currentUserId) {
      if (currentUserId && this.mobile) this.identify({ id: currentUserId });
      if (!this.account) void this.ensureAccount();
    }
    context(ctx) {
      this.observeUser(ctx.currentUserId);
      this.track(ctx.channelId || this.active);
      return this.active;
    }
    get viewPending() {
      return this.viewResolution !== void 0;
    }
    reserveView(resolve2) {
      this.viewResolution = resolve2;
      this.changeView("");
      return this.activeEpoch;
    }
    track(channel) {
      const resolve2 = this.viewResolution;
      this.viewResolution = void 0;
      this.changeView(channel);
      resolve2?.(channel);
    }
    changeView(channel) {
      this.activeEpoch++;
      if (this.active !== channel) {
        this.channelEpoch++;
        this.active = channel;
        this.uiRefresh();
      }
    }
    recordGuild(channel, guild) {
      const changed = this.guilds.get(channel) !== guild;
      this.guilds.set(channel, guild);
      if (changed && channel === this.active) this.uiRefresh();
    }
    get mayReceive() {
      return this.overridesLoaded && (this.config.incoming || this.incomingOverride);
    }
    maySend(channel) {
      if (!this.overridesLoaded) return false;
      if (!this.needsGuild(channel)) return this.preferences(channel).outgoing && !this.ignored(channel);
      const rule = this.overrides[`channel:${channel}`];
      return !rule?.ignored && (rule?.outgoing ?? (this.config.outgoing || this.guildOutgoing));
    }
    needsGuild(channel) {
      return this.guildRules && !this.guilds.has(channel);
    }
    resolveGuild(channel) {
      const pending = this.guildLookups.get(channel);
      if (pending) return pending;
      const epoch = this.generation;
      const task = phoenix.stores.sql(
        "SELECT k FROM channels WHERE k LIKE ? LIMIT 1",
        "%:" + channel.padStart(20, "0")
      ).then((rows) => {
        if (!this.valid(epoch)) return false;
        if (this.guilds.has(channel)) return true;
        const key3 = rows[0]?.k;
        if (!key3 || !/^\d+:\d+$/.test(key3)) return false;
        this.recordGuild(channel, key3.split(":")[0].replace(/^0+/, "") || void 0);
        return true;
      }, () => {
        if (this.valid(epoch)) phoenix.log.warn(this.t("noGuild"));
        return false;
      }).finally(() => {
        if (this.valid(epoch)) this.guildLookups.delete(channel);
      });
      this.guildLookups.set(channel, task);
      return task;
    }
    autoReceive(channel) {
      if (!this.overridesLoaded) return false;
      const guild = this.guilds.get(channel);
      return this.overrides[`channel:${channel}`]?.incoming ?? (guild ? this.overrides[`guild:${guild}`]?.incoming : void 0) ?? (this.config.incoming && this.active === channel);
    }
    overrideKey(account) {
      return `ct:overrides:${account}`;
    }
    loadOverrides(account) {
      let overrides = {};
      try {
        overrides = phoenix.storage.get(this.overrideKey(account)) ?? {};
        this.overridesLoaded = true;
      } catch {
        this.overridesLoaded = false;
        phoenix.log.warn(this.t("storageError"));
      }
      this.applyOverrides(overrides);
    }
    get overridesReady() {
      return !!this.account && this.overridesLoaded;
    }
    ensureOverrides() {
      if (!this.account) {
        this.notify("noAccount");
        return false;
      }
      if (!this.overridesLoaded) {
        this.loadOverrides(this.account);
        if (this.overridesLoaded) this.uiRefresh();
        else this.notify("storageError");
      }
      return this.overridesLoaded;
    }
    set(scope, id, update) {
      if (!this.ensureOverrides()) return false;
      const key3 = `${scope}:${id}`;
      const next = { ...this.overrides, [key3]: { ...this.overrides[key3], ...update } };
      for (const field of Object.keys(next[key3])) {
        if (next[key3][field] === void 0) delete next[key3][field];
      }
      if (!Object.keys(next[key3]).length) delete next[key3];
      return this.saveOverrides(next);
    }
    clearIgnores() {
      if (!this.ensureOverrides()) return;
      const next = {};
      for (const [key3, { ignored: ignored2, ...prefs }] of Object.entries(this.overrides)) {
        if (Object.keys(prefs).length) next[key3] = prefs;
      }
      this.saveOverrides(next);
    }
    saveOverrides(next) {
      try {
        phoenix.storage.set(this.overrideKey(this.account), next);
      } catch {
        this.notify("storageError");
        return false;
      }
      this.applyOverrides(next);
      this.invalidate();
      this.uiRefresh();
      return true;
    }
    preferences(channel, guild = this.guilds.get(channel)) {
      const { incoming: incoming2, outgoing: outgoing2, inFrom, inTo, outFrom, outTo } = this.config;
      return resolve({ incoming: incoming2, outgoing: outgoing2, inFrom, inTo, outFrom, outTo }, this.overrides, channel, guild);
    }
    ignored(channel, user) {
      return ignored(this.overrides, channel, this.guilds.get(channel), user);
    }
    refresh() {
      this.uiRefresh();
    }
    request(channel, text, masked, from, to, interactive, refresh = false) {
      const { service, deepKey, azureKey, region, endpoint, fallback } = this.config;
      const provider = { service, deepKey, azureKey, region, endpoint, fallback };
      const id = identity(provider, this.account, channel, from, to, text);
      const hit = !refresh && this.cache.get(id);
      if (hit) return { promise: Promise.resolve(hit), cancel() {
      } };
      return this.queue.request(id.key, interactive ? "interactive" : "background", async (active, context) => {
        const result = await translate(http, provider, masked.body, from, to, active, context);
        result.text = masked.restore(result.text);
        if (active()) {
          if (service !== result.service) this.notify("fallbackUsed");
          if (displayable(result, text, to, this.rules, interactive)) this.cache.put(id, result, provider);
        }
        return result;
      });
    }
  };

  // src/sunbird/controls.ts
  var icon = "res://ic_mana_language";
  var icons = {
    receive: "res://ic_mana_download",
    send: "res://ic_mana_send",
    view: "res://ic_mana_eye",
    settings: "res://ic_mana_settings",
    refresh: "res://ic_mana_refresh",
    block: "res://ic_mana_block",
    copy: "message.actions.copy",
    remove: "message.actions.delete"
  };
  var toolIcons = {
    connection: icons.refresh,
    usage: icons.view,
    ignoreList: icons.block,
    cache: icons.remove,
    export: icons.copy
  };
  var settingGroups = [
    { title: "general", icon: icons.settings, hint: "privacy", keys: ["locale", "service", "fallback", "confidence", "showAdvanced"] },
    { title: "receive", icon: icons.receive, hint: "incomingHint", keys: ["incoming", "inFrom", "inTo"] },
    { title: "sendLabel", icon: icons.send, hint: "outgoingHint", keys: ["outgoing", "outFrom", "outTo", "preview", "mobileMode", "shortcuts"] },
    { title: "appearance", icon: icons.view, hint: "displayHint", keys: ["replaceMessageContent", "showOriginal", "display", "simpleMode"] },
    { title: "filters", icon: icons.settings, keys: ["skipCode", "skipBots", "skipOwn", "skipSame", "skipTranslated", "showFailureReasons"] }
  ];
  var mark = (label2, active) => active ? `✓ ${label2}` : label2;
  var block = (title, text) => `── ${title} ──
${text}`;
  var svg = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2 5h13M8 2v3m4 0c-1 6-5 10-10 12m3-9c1 3 4 6 7 7m0 7 5-13 5 13m-8-5h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function iconTint(incoming2, outgoing2, once) {
    if (once) return 4293964338;
    if (incoming2) return outgoing2 ? 4289222135 : 4280526169;
    return outgoing2 ? 4281908728 : null;
  }
  var scopes = ["guild", "channel", "user"];
  var validId = /^[1-9]\d{0,19}$/;
  async function storedName(scope, id) {
    const table = { guild: "guilds", channel: "channels", user: "users" }[scope];
    const padded = id.padStart(20, "0");
    try {
      const [row] = await phoenix.stores.sql(
        `SELECT CAST(v AS TEXT) AS v FROM ${table} WHERE k = ? OR k = ? OR k LIKE ? LIMIT 1`,
        id,
        padded,
        "%:" + padded
      );
      if (!row) return;
      const data = JSON.parse(row.v);
      const name = scope === "user" ? data.global_name || data.username : data.name;
      return typeof name === "string" && name.trim() ? name : void 0;
    } catch {
      return;
    }
  }
  async function displayName(scope, id) {
    const name = await storedName(scope, id);
    return name ? `${name} · ${id}` : id;
  }
  var Controls = class {
    rt;
    get richPage() {
      return !this.rt.mobile && typeof phoenix.ui.showFloatingPanel === "function";
    }
    header;
    composer;
    buttonState = /* @__PURE__ */ new Map();
    sheet;
    page;
    awaitingAccount = false;
    shortcuts = [];
    names = /* @__PURE__ */ new Map();
    namesAccount = "";
    constructor(rt) {
      this.rt = rt;
      this.header = phoenix.ui.addHeaderButton({
        icon,
        label: rt.t("incoming"),
        onPress: (ctx) => {
          const channel = rt.context(ctx);
          if (!channel) return rt.notify("noChannel");
          this.toggle("channel", channel, "incoming");
        }
      });
      this.composer = phoenix.ui.addComposerButton({
        icon: rt.mobile ? icon : svg,
        label: rt.t("menu"),
        onPress: (ctx) => this.quick(rt.context(ctx))
      });
      rt.handles.push(this.header, this.composer);
      rt.handles.push(() => this.removeShortcuts());
      rt.onReset(() => {
        if (rt.disposed || this.namesAccount !== rt.account) {
          this.names = /* @__PURE__ */ new Map();
          this.namesAccount = rt.account;
        }
        const pending = this.awaitingAccount;
        this.awaitingAccount = false;
        if (pending && rt.account && !rt.disposed) return;
        this.sheet = void 0;
        this.page?.close();
        this.page = void 0;
      });
      if (!rt.mobile) for (const target of ["user", "channel", "guild"]) {
        const remove = phoenix.ui.addMenuAction?.({
          target,
          label: "ChatTranslator",
          onPress: (ctx) => {
            rt.context({ channelId: ctx.channelId ?? null, currentUserId: ctx.currentUserId });
            if (target === "user") return this.ignore(target, ctx.id).run();
            if (target === "channel" && ctx.guildId) rt.recordGuild(ctx.id, ctx.guildId);
            void this.choose(this.scopeOptions(target, ctx.id));
          }
        });
        if (remove) rt.handles.push(remove);
      }
    }
    refresh() {
      const { active, once, t } = this.rt;
      if (!this.rt.mobile) {
        if (!this.rt.config.shortcuts) this.removeShortcuts();
        else if (!this.shortcuts.length) {
          for (const modifiers of [{ shift: true }, { alt: true }]) {
            const remove = phoenix.ui.addShortcut?.({
              key: "t",
              ctrl: true,
              ...modifiers,
              run: () => {
                const { active: active2, account } = this.rt;
                if (!account || !active2) return this.rt.notify(!account ? "noAccount" : "noChannel");
                if (modifiers.shift) this.toggle("channel", active2, "incoming");
                else this.shot(active2).run();
              }
            });
            if (remove) this.shortcuts.push(remove);
          }
        }
      }
      const { incoming: incoming2, outgoing: outgoing2 } = this.rt.preferences(active);
      const tint = iconTint(incoming2, outgoing2, once.has(active));
      this.updateButton(this.header, { label: `${t("incoming")} · ${t(incoming2 ? "on" : "off")}`, tint });
      this.updateButton(this.composer, {
        label: `${t("menu")}${once.has(active) ? " · 1×" : ""}`,
        tint
      });
    }
    loadNames(channel) {
      const { names: names2 } = this;
      const load = async (scope, id) => {
        const key3 = `${scope}:${id}`;
        if (names2.has(key3)) return;
        names2.set(key3, void 0);
        await Promise.resolve();
        if (this.names !== names2) return;
        const name = await storedName(scope, id);
        if (this.names !== names2) return;
        if (name) names2.set(key3, scope === "channel" ? `#${name}` : name);
        else names2.delete(key3);
      };
      void load("channel", channel);
      const guild = this.rt.guilds.get(channel);
      if (guild) void load("guild", guild);
    }
    place(channel) {
      const { t, guilds } = this.rt;
      const guild = guilds.get(channel);
      const name = (scope, id) => `${t(scope)}: ${this.names.get(`${scope}:${id}`) ?? (id || "—")}`;
      return name("channel", channel) + (guild ? `
${name("guild", guild)}` : "");
    }
    updateButton(button, patch) {
      const previous = this.buttonState.get(button);
      if (previous && previous.label === patch.label && previous.tint === patch.tint) return;
      button.update?.(patch);
      this.buttonState.set(button, patch);
    }
    removeShortcuts() {
      for (const remove of this.shortcuts.splice(0)) remove();
    }
    async choose(options, current = () => true, origin, sheet) {
      const epoch = this.rt.generation;
      const valid = () => origin && this.rt.mobile ? origin.current() : this.rt.valid(epoch) && (!origin || origin.current());
      let index;
      if (origin) origin.pending++;
      try {
        const items = options.map(({ run, ...item }) => item);
        index = await (sheet ? phoenix.ui.showSheet({ ...sheet, monospace: false, options: items }) : phoenix.ui.choose({ title: "ChatTranslator", options: items }));
      } catch {
        if (valid()) this.rt.notify("choiceFailed");
        return;
      } finally {
        if (origin) origin.pending--;
      }
      if (!valid() || !current() || !options[index]) return;
      const before = this.rt.generation;
      options[index].run(origin);
      if (origin && this.rt.generation !== before && !this.rt.disposed && !this.page) origin.refresh();
    }
    mobileSheet(title, text, options, refresh, channelEpoch) {
      this.awaitingAccount = !this.rt.account;
      const current = () => this.sheet === origin && (channelEpoch === void 0 || channelEpoch === this.rt.channelEpoch);
      const origin = { current, refresh, pending: 0 };
      this.sheet = origin;
      void this.choose(options, void 0, origin, { title, text });
    }
    ignore(scope, id) {
      const { overrides, t } = this.rt;
      const ignored2 = !!overrides[`${scope}:${id}`]?.ignored;
      return {
        label: ignored2 ? `${t("unignore")} · ${t(scope)}` : t(scope === "channel" ? "ignoreChannel" : scope === "guild" ? "ignoreGuild" : "ignoreUser"),
        icon: icons.block,
        danger: !ignored2,
        run: () => this.rt.set(scope, id, { ignored: ignored2 ? void 0 : true })
      };
    }
    editIgnore(scope, id, ignored2) {
      if (!this.rt.account) return this.rt.notify("noAccount");
      const target = scopes.find((item) => item === scope);
      if (!target || !validId.test(id)) return this.rt.notify("ignoreHelp");
      if (this.rt.set(target, id, { ignored: ignored2 || void 0 })) this.rt.notify(ignored2 ? "ignored" : "unignore");
    }
    async ignoreList() {
      if (!this.rt.ensureOverrides()) return;
      if (this.rt.mobile) this.sheet = void 0;
      const { generation, t, overrides } = this.rt;
      const entries = scopes.flatMap((scope) => Object.keys(overrides).filter((key3) => key3.startsWith(`${scope}:`) && overrides[key3].ignored).map((key3) => ({ scope, id: key3.slice(scope.length + 1) })));
      const names2 = await Promise.all(entries.map(({ scope, id }) => displayName(scope, id)));
      if (!this.rt.valid(generation)) return;
      if (this.rt.mobile) {
        if (this.sheet) return;
        const options = entries.map(({ scope, id }, i) => ({
          label: `${t("unignore")} · ${t(scope)} · ${names2[i]}`,
          icon: icons.block,
          run: () => this.editIgnore(scope, id, false)
        }));
        if (entries.length) options.push({ label: t("clearIgnores"), icon: icons.remove, danger: true, run: () => this.rt.clearIgnores() });
        this.mobileSheet(
          t("ignoreList"),
          t("ignoreHelp") + (entries.length ? "" : `

${t("noIgnores")}`),
          options,
          () => this.ignoreList()
        );
        return;
      }
      const change = (run) => {
        if (!this.rt.valid(generation) || this.page !== page) return;
        run();
        if (!this.rt.valid(generation)) void this.ignoreList();
      };
      const sections = [];
      if (!this.richPage) sections.push({ type: "text", text: t("ignoreHelp") });
      else {
        let scope = "user", id = "";
        sections.push(
          {
            type: "select",
            title: t("ignoreScope"),
            value: scope,
            options: scopes.map((value) => ({ value, label: t(value) })),
            onChange: (value) => {
              scope = value;
            }
          },
          { type: "field", title: "Discord ID", onInput: (text) => {
            id = text.trim();
          } },
          { type: "buttons", buttons: [{
            label: t("add"),
            primary: true,
            onPress: () => change(() => this.editIgnore(scope, id, true))
          }] }
        );
      }
      if (!entries.length) sections.push({ type: "text", text: t("noIgnores") });
      entries.forEach(({ scope, id }, i) => sections.push(
        { type: "text", title: t(scope), text: names2[i] },
        { type: "buttons", buttons: [{ label: t("unignore"), onPress: () => change(() => this.editIgnore(scope, id, false)) }] }
      ));
      if (entries.length) sections.push({ type: "buttons", buttons: [
        { label: t("clearIgnores"), danger: true, onPress: () => change(() => this.rt.clearIgnores()) }
      ] });
      this.page?.close();
      const page = this.page = phoenix.ui.openPage({ title: t("ignoreList"), sections });
    }
    values(scope, id) {
      return scope === "channel" ? this.rt.preferences(id) : this.rt.preferences("", id);
    }
    toggle(scope, id, key3, displayed) {
      if (!this.rt.ensureOverrides()) return;
      const enabled = !(displayed ?? this.values(scope, id)[key3]);
      if (this.rt.set(scope, id, { [key3]: enabled }))
        phoenix.ui.toast(`${this.rt.t(key3)} · ${this.rt.t(enabled ? "on" : "off")}`);
    }
    toggleOption(scope, id, key3, title) {
      const { t } = this.rt;
      const name = title ?? `${t(scope)} ${t(key3 === "incoming" ? "autoIn" : "autoOut")}`;
      const displayed = this.values(scope, id)[key3];
      return {
        label: `${name} · ${t(displayed ? "on" : "off")}`,
        icon: key3 === "incoming" ? icons.receive : icons.send,
        run: () => this.toggle(scope, id, key3, displayed)
      };
    }
    korean(channel) {
      return { label: this.rt.t("setKorean"), icon, run: () => this.rt.set("channel", channel, { inTo: languageOptionCode("ko", this.rt.config.service) }) };
    }
    async languages(scope, id, origin) {
      const { t, locale, config } = this.rt;
      const values = this.values(scope, id);
      const options = ["inFrom", "inTo", "outFrom", "outTo"].map((key3) => ({
        label: `${t(key3)} · ${languageName(values[key3], locale)}`,
        icon,
        run: () => {
          const options2 = languageOptions(locale, config.service, key3.endsWith("From"));
          const active = languageOptionCode(values[key3], config.service);
          void this.choose([
            { label: t("reset"), run: () => this.rt.set(scope, id, { [key3]: void 0 }) },
            ...options2.map(({ value, label: label2 }) => ({
              label: mark(label2, value === active),
              run: () => this.rt.set(scope, id, { [key3]: value })
            }))
          ], void 0, origin);
        }
      }));
      if (scope === "channel") options.push(this.korean(id));
      await this.choose(options, void 0, origin);
    }
    resetOption(scope, id) {
      return {
        label: this.rt.t(scope === "channel" ? "resetChannel" : "resetGuild"),
        icon: icons.refresh,
        danger: true,
        run: () => this.rt.set(scope, id, {
          incoming: void 0,
          outgoing: void 0,
          inFrom: void 0,
          inTo: void 0,
          outFrom: void 0,
          outTo: void 0
        })
      };
    }
    scopeOptions(scope, id) {
      const { t } = this.rt;
      return [
        this.toggleOption(scope, id, "incoming"),
        this.toggleOption(scope, id, "outgoing"),
        { label: t(scope === "channel" ? "languages" : "guildLanguages"), icon, run: (origin) => this.languages(scope, id, origin) },
        this.ignore(scope, id),
        this.resetOption(scope, id),
        ...scope === "channel" ? [this.korean(id)] : []
      ];
    }
    summary(channel) {
      const { t, locale, config } = this.rt;
      const prefs = channel === void 0 ? config : this.rt.preferences(channel);
      const pair = (enabled, from, to) => `${t(enabled ? "on" : "off")} · ${languageName(from, locale)} → ${languageName(to, locale)}`;
      return { type: "text", title: services[config.service], text: (channel === void 0 ? "" : `${this.place(channel)}
`) + `${t("receive")}: ${pair(prefs.incoming, prefs.inFrom, prefs.inTo)}
${t("sendLabel")}: ${pair(prefs.outgoing, prefs.outFrom, prefs.outTo)}` };
    }
    quick(channel) {
      if (this.rt.mobile) this.quickSheet(channel);
      else this.statusPage(channel);
      if (!this.rt.account) void this.rt.ensureAccount();
    }
    shot(channel) {
      const { t, once } = this.rt;
      return {
        label: `${t("oncePanel")} · ${t(once.has(channel) ? "on" : "off")}`,
        icon: icons.send,
        run: (origin) => {
          if (!this.rt.ensureOverrides()) return;
          if (!once.delete(channel)) once.add(channel);
          this.refresh();
          origin?.refresh();
        }
      };
    }
    cacheSummary() {
      const { t, cache } = this.rt;
      const stats = cache.stats();
      return `${t("entries")}: ${stats.entries} · ${t("expired")}: ${stats.expired}
${t("hits")}: ${stats.hits} · ${t("misses")}: ${stats.misses}`;
    }
    mobileTool(panel) {
      return {
        label: this.rt.t(panel === "cache" ? "clear" : panel),
        icon: toolIcons[panel],
        run: async (origin) => {
          await this.open(panel, origin);
          if (origin?.current() && (panel === "connection" || panel === "export")) origin.refresh();
        }
      };
    }
    settingOption(key3, icon2) {
      const { t, config, controls: controls2 } = this.rt;
      const spec = controls2[key3];
      const title = key3 === "incoming" ? t("globalIn") : key3 === "outgoing" ? t("globalOut") : spec.title;
      const value = config[key3];
      if (spec.type === "switch") return {
        label: `${title} · ${t(value ? "on" : "off")}`,
        icon: icon2,
        run: (origin) => {
          this.rt.setSetting(key3, !value);
          if (origin?.current()) origin.refresh();
        }
      };
      return {
        label: `${title} · ${spec.options.find((item) => item.value === value)?.label}`,
        icon: icon2,
        run: (origin) => this.choose(spec.options.map((item) => ({
          label: mark(item.label, item.value === value),
          run: () => this.rt.setSetting(key3, item.value)
        })), void 0, origin)
      };
    }
    quickSheet(requestedChannel) {
      const { t, overridesReady, guilds } = this.rt;
      const channel = overridesReady && requestedChannel;
      const summary = this.summary(channel || void 0);
      const blocks = [block(summary.title, summary.text)];
      const options = [];
      if (channel) {
        options.push(
          this.toggleOption("channel", channel, "incoming", t("channelIn")),
          this.toggleOption("channel", channel, "outgoing", t("channelOut")),
          this.shot(channel),
          { label: t("languages"), icon, run: (origin) => this.languages("channel", channel, origin) },
          this.korean(channel)
        );
        if (!guilds.has(channel) || guilds.get(channel)) options.push({
          label: t("serverSettings"),
          icon: icons.settings,
          run: async (origin) => {
            if (!guilds.has(channel)) await this.rt.resolveGuild(channel);
            if (!origin?.current()) return;
            const guild = guilds.get(channel);
            if (guild) await this.choose(this.scopeOptions("guild", guild), void 0, origin);
            else {
              this.rt.notify("noGuild");
              origin.refresh();
            }
          }
        });
        options.push(this.ignore("channel", channel), this.resetOption("channel", channel));
      } else {
        blocks.push(block(t("general"), t(overridesReady ? "channelHint" : this.rt.account ? "storageError" : "noAccount")));
        if (!overridesReady) options.push({
          label: t("loadChannelSettings"),
          icon: icons.refresh,
          run: async (origin) => {
            if (!this.rt.account) await this.rt.ensureAccount();
            if (origin?.current() && this.rt.ensureOverrides()) origin.refresh();
          }
        });
        options.push(this.settingOption("incoming", icons.receive), this.settingOption("outgoing", icons.send));
      }
      blocks.push(block(t("cacheStats"), this.cacheSummary()));
      options.push(
        { label: t("allSettings"), icon: icons.settings, run: () => this.settingsSheet() },
        this.mobileTool("connection"),
        this.mobileTool("cache"),
        this.mobileTool("ignoreList")
      );
      this.mobileSheet(
        t("status"),
        blocks.join("\n\n"),
        options,
        () => this.quickSheet(this.rt.active),
        channel ? this.rt.channelEpoch : void 0
      );
      if (channel) this.loadNames(channel);
    }
    settingsSheet() {
      const { t, config, controls: controls2 } = this.rt;
      const summary = this.summary();
      const options = settingGroups.flatMap(({ keys, icon: icon2 }) => keys.filter((key3) => controls2[key3]).map((key3) => this.settingOption(key3, icon2)));
      options.push(this.mobileTool("connection"));
      if (config.service.startsWith("deepl")) options.push(this.mobileTool("usage"));
      options.push(
        this.mobileTool("ignoreList"),
        this.mobileTool("cache"),
        this.mobileTool("export"),
        { label: t("backToQuick"), icon: icons.settings, run: () => this.quick(this.rt.active) }
      );
      const text = [
        block(summary.title, summary.text),
        block(t("limits"), `${this.settingsDetails()}

${t("editLimits")}`),
        block(t("cacheStats"), this.cacheSummary())
      ].join("\n\n");
      this.mobileSheet(t("allSettings"), text, options, () => this.settingsSheet());
    }
    settingsDetails() {
      const { t, config } = this.rt;
      return [
        ...["deepKey", "azureKey"].map((key3) => `${t(key3)}: ${t(config[key3] ? "configured" : "notConfigured")}`),
        ...config.service === "azure" ? [
          `${t("region")}: ${redact(config.region.trim(), config) || t("notConfigured")}`,
          `${t("endpointLabel")}: ${redact(config.endpoint.trim() || azureDefault, config)}`
        ] : [],
        ...["maxChars", "maxLines", "collapseAt", "concurrency", "maxEntries", "ttlDays"].map((key3) => `${t(key3)}: ${config[key3]}`)
      ].join("\n");
    }
    switchButton(title, value, change) {
      return { label: `${title} · ${this.rt.t(value ? "on" : "off")}`, primary: value, onPress: () => change(!value) };
    }
    statusPage(requestedChannel) {
      const { t, config, guilds, generation, activeEpoch, overridesReady } = this.rt;
      const rich = this.richPage;
      const channel = overridesReady ? requestedChannel : void 0;
      const guild = channel && guilds.get(channel);
      const current = () => this.page === page;
      const origin = { current, refresh: () => this.statusPage(channel ?? this.rt.active), pending: 0 };
      const change = (run) => {
        if (!current()) return;
        run();
        origin.refresh();
      };
      const button = ({ run, ...spec }) => ({ ...spec, onPress: () => change(run) });
      const sections = [this.summary(channel)];
      const directions = ["incoming", "outgoing"];
      if (!channel) {
        const failed = !overridesReady && !!this.rt.account;
        const notice = { title: t("general"), text: t(overridesReady ? "channelHint" : failed ? "storageError" : "noAccount") };
        sections.push(rich ? { type: "notice", ...notice, ...failed && { variant: "danger" } } : { type: "text", ...notice });
      }
      if (!overridesReady) sections.push({ type: "buttons", buttons: [{
        label: t("loadChannelSettings"),
        primary: true,
        onPress: () => {
          if (!current()) return;
          if (!this.rt.account) void this.rt.ensureAccount();
          if (this.rt.ensureOverrides()) origin.refresh();
        }
      }] });
      if (channel) {
        sections.push({ type: "text", title: t("channelSettings"), text: "" });
        const prefs = this.rt.preferences(channel);
        const buttons = [];
        for (const key3 of directions) {
          const title = t(key3 === "incoming" ? "channelIn" : "channelOut");
          if (!rich) buttons.push({ ...button(this.toggleOption("channel", channel, key3, title)), primary: prefs[key3] });
          else sections.push({
            type: "switch",
            title,
            value: prefs[key3],
            onToggle: (value) => change(() => this.rt.set("channel", channel, { [key3]: value }))
          });
        }
        if (rich) sections.push(...this.channelTargets(channel, change));
        else sections.push({ type: "buttons", buttons });
        const shot = button(this.shot(channel));
        sections.push({ type: "buttons", buttons: [
          rich ? { ...shot, primary: true, size: "medium" } : { ...shot, label: t("oncePanel"), primary: this.rt.once.has(channel) },
          { label: t("languages"), icon, onPress: () => {
            if (current()) void this.languages("channel", channel, origin);
          } },
          button(this.korean(channel))
        ] });
        sections.push({ type: "buttons", align: "spread", buttons: [
          button(this.resetOption("channel", channel)),
          button(this.ignore("channel", channel))
        ] });
      }
      sections.push({ type: "text", title: t("globalSettings"), text: "" });
      const globals = [];
      const globalSwitch = (key3, title) => {
        const onToggle = (value) => change(() => this.rt.setSetting(key3, value));
        if (!rich) globals.push(this.switchButton(title, config[key3], onToggle));
        else sections.push({ type: "switch", title, value: config[key3], onToggle });
      };
      globalSwitch("incoming", t("globalIn"));
      globalSwitch("outgoing", t("globalOut"));
      globalSwitch("preview", t("preview"));
      if (!rich) sections.push({ type: "buttons", buttons: globals });
      const clear = { label: t("clear"), onPress: () => {
        if (current()) void this.open("cache", origin);
      } };
      const ignoreList = { label: t("ignoreList"), onPress: () => {
        if (current()) void this.open("ignoreList");
      } };
      const connection = { label: t("connection"), onPress: () => {
        if (current()) void this.open("connection");
      } };
      const allSettings = { label: t("allSettings"), onPress: () => {
        if (current()) this.settingsPage();
      } };
      sections.push(
        { type: "code", title: t("cacheStats"), text: this.cacheSummary() },
        { type: "buttons", title: t("tools"), buttons: [
          allSettings,
          ...guild ? [{ label: t("serverSettings"), onPress: () => {
            if (current()) void this.choose(this.scopeOptions("guild", guild), void 0, origin);
          } }] : []
        ] },
        { type: "buttons", align: "spread", buttons: [ignoreList, connection, clear] }
      );
      this.page?.close();
      const page = this.page = phoenix.ui.openPage({ title: t("status"), sections });
      this.awaitingAccount = !this.rt.account;
      if (channel) this.loadNames(channel);
      if (channel && !guilds.has(channel)) {
        void this.rt.resolveGuild(channel).then((resolved) => {
          if (resolved && guilds.get(channel) && this.rt.valid(generation) && current() && !origin.pending && this.rt.active === channel && this.rt.activeEpoch === activeEpoch) origin.refresh();
        });
      }
    }
    settingsPage() {
      const { t, config, controls: controls2 } = this.rt;
      const rich = this.richPage;
      const current = () => this.page === page;
      const sections = [];
      for (const { title: heading, hint, keys } of settingGroups) {
        if (rich && heading === "general") sections.push({ type: "notice", title: t(heading), text: t("privacy") });
        else sections.push({ type: "text", title: t(heading), text: !rich && hint ? t(hint) : "" });
        for (const key3 of keys) {
          const spec = controls2[key3];
          if (!spec) continue;
          const title = key3 === "incoming" ? t("globalIn") : key3 === "outgoing" ? t("globalOut") : spec.title;
          const description = "description" in spec ? spec.description : void 0;
          const value = config[key3];
          const change = (next) => {
            if (!current()) return;
            this.rt.setSetting(key3, next);
            this.settingsPage();
          };
          if (spec.type === "switch") {
            if (!rich) sections.push({ type: "buttons", buttons: [this.switchButton(title, !!value, change)] });
            else sections.push({ type: "switch", title, description, value: !!value, onToggle: change });
          } else {
            const { options } = spec;
            if (!rich) sections.push({ type: "buttons", buttons: [{
              label: `${title} · ${options.find((item) => item.value === value)?.label}`,
              onPress: () => {
                if (current()) void this.choose(options.map((item) => ({
                  label: mark(item.label, item.value === value),
                  run: () => change(item.value)
                })), current);
              }
            }] });
            else sections.push({ type: "select", title, description, value: String(value), options, onChange: change });
          }
        }
      }
      const tool = (panel) => ({
        label: t(panel === "cache" ? "clear" : panel),
        onPress: () => {
          if (current()) void this.open(panel, { current, refresh: () => this.settingsPage(), pending: 0 });
        }
      });
      sections.push(
        { type: "buttons", title: t("tools"), buttons: [{ ...tool("connection"), primary: true }, ...config.service.startsWith("deepl") ? [tool("usage")] : []] },
        { type: "buttons", align: "spread", buttons: [tool("ignoreList"), tool("export"), tool("cache")] },
        { type: "code", title: t("cacheStats"), text: this.cacheSummary() },
        { type: "text", title: t("limits"), text: this.settingsDetails() },
        { type: "text", text: t("editLimits") },
        { type: "buttons", buttons: [{ label: t("backToQuick"), primary: true, onPress: () => {
          if (current()) void this.open("status");
        } }] }
      );
      this.page?.close();
      const page = this.page = phoenix.ui.openPage({ title: t("allSettings"), sections });
      this.awaitingAccount = !this.rt.account;
    }
    channelTargets(channel, change) {
      const { t, config } = this.rt;
      const guild = this.rt.guilds.get(channel);
      const sections = [];
      const options = [{ value: "default", label: t("reset") }, ...languageOptions(this.rt.locale, config.service, false)];
      for (const key3 of ["inTo", "outTo"]) {
        const override = this.rt.overrides[`channel:${channel}`]?.[key3] ?? (guild ? this.rt.overrides[`guild:${guild}`]?.[key3] : void 0);
        const value = override ? languageOptionCode(override, config.service) : "default";
        const unsupported = override !== void 0 && !options.some((option) => option.value === value);
        sections.push({
          type: "select",
          title: t(key3),
          value: unsupported ? override : value,
          options: unsupported ? [...options, { value: override, label: `${languageName(override, this.rt.locale)} · ${t("language")}` }] : options,
          onChange: (value2) => change(() => this.rt.set("channel", channel, { [key3]: value2 === "default" ? void 0 : value2 }))
        });
      }
      return sections;
    }
    usageSummary(data) {
      const { t } = this.rt;
      function quota(used, limit) {
        let text = `${used ?? "—"} / ${limit ?? "—"}`;
        if (used !== void 0 && limit !== void 0) {
          if (limit > 0) text += ` (${(100 * used / limit).toFixed(1)}%)`;
          text += `
${t("remaining")}: ${Math.max(0, limit - used)}`;
        }
        return text;
      }
      const lines = [`${t("used")}: ${quota(data.character_count, data.character_limit)}`];
      if (data.api_key_character_count !== void 0 || data.api_key_character_limit !== void 0)
        lines.push(`${t("keyQuota")}: ${quota(data.api_key_character_count, data.api_key_character_limit)}`);
      if (data.start_time || data.end_time) {
        const time = (value) => value ? value.replace("T", " ").replace(/\.000Z$/, " UTC") : "—";
        lines.push(`${t("billing")}
${time(data.start_time)} → ${time(data.end_time)}`);
      }
      return lines.join("\n\n");
    }
    async open(panel, origin) {
      if (panel === "ignoreList") return this.ignoreList();
      const { t, config, active, cache, generation } = this.rt;
      if (panel === "status") return this.quick(active);
      if (panel === "export") {
        phoenix.ui.copy(this.rt.exportConfig());
        return this.rt.notify("copied");
      }
      if (panel === "cache") {
        const prefs = this.rt.preferences(active);
        let index;
        if (origin) origin.pending++;
        try {
          index = await phoenix.ui.showSheet({
            title: t("clear"),
            text: this.cacheSummary(),
            options: [t("channel"), t("currentLanguage"), t("expired"), t("account"), t("all")]
          });
        } catch {
          if (this.rt.valid(generation)) this.rt.notify("choiceFailed");
          return;
        } finally {
          if (origin) origin.pending--;
        }
        const scope = ["channel", "language", "expired", "account", "all"][index];
        if (!scope || !this.rt.valid(generation) || origin && !origin.current()) return;
        if (!this.rt.account && scope !== "all") return this.rt.notify("noAccount");
        if (scope === "channel" && !active) return this.rt.notify("noChannel");
        try {
          cache.clear(scope, scope === "language" ? googleCode(prefs.inTo) : active);
          this.rt.invalidate();
          if (scope === "all") this.rt.recovery.clear();
        } catch {
          return this.rt.notify("clearFailed");
        }
        if (origin && !this.rt.disposed && !this.page) origin.refresh();
        return this.rt.notify("cleared");
      }
      if (panel === "usage" || panel === "connection") {
        try {
          const message = await this.rt.queue.request(null, "interactive", (active2, context) => panel === "usage" ? usage(http, config).then((data) => this.usageSummary(data)) : translate(http, {
            service: config.service,
            deepKey: config.deepKey,
            azureKey: config.azureKey,
            endpoint: config.endpoint,
            region: config.region,
            fallback: false
          }, "Hello", "en", "ko", active2, context).then(() => t("connected"))).promise;
          if (!this.rt.valid(generation) || this.rt.mobile && origin && !origin.current()) return;
          if (panel === "connection") return phoenix.ui.toast(message);
          let choice;
          try {
            choice = await phoenix.ui.showSheet({
              title: t("usage"),
              text: message,
              monospace: false,
              options: [t("close"), t("copy")]
            });
          } catch {
            if (this.rt.valid(generation)) this.rt.notify("choiceFailed");
            return;
          }
          if (choice === 1 && this.rt.valid(generation)) {
            phoenix.ui.copy(message);
            this.rt.notify("copied");
          }
          if (choice >= 0 && this.rt.mobile && origin?.current()) origin.refresh();
        } catch (error) {
          if (this.rt.valid(generation)) phoenix.ui.toast(this.rt.error(error));
        }
        return;
      }
    }
  };

  // src/sunbird/incoming.ts
  var retainedMessages = 1500;
  var editDelayMs = 350;
  function format(text, quoted, limit) {
    const collapsed = limit > 0 && text.length > limit;
    if (collapsed) {
      let end = limit;
      if (text[end - 1] === "|" && text[end] === "|") end--;
      for (const token of text.matchAll(/\\.|(`+)[^\r\n]*?\1/g)) {
        if (token.index >= end) break;
        if (token.index + token[0].length > end) end = token.index;
      }
      text = text.slice(0, end).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
    }
    let block2 = "";
    let spoiler = false;
    let hiddenFence = "";
    let pending = "";
    const lines = text.split(/\r\n?|\n/).flatMap((line, index, source) => {
      const match = spoiler ? null : fence.exec(line);
      if (block2) {
        if (match && match[1].startsWith(block2) && !match[2].trim()) block2 = "";
        return line;
      }
      if (match && !match[2].includes(match[1])) {
        block2 = match[1];
        return line;
      }
      if (!hiddenFence && spoiler) pending = "||";
      for (const part of line.split(/(`{3,})/)) {
        if (hiddenFence) {
          if (part.startsWith(hiddenFence)) hiddenFence = "";
          continue;
        }
        if (spoiler && part.startsWith("```")) {
          hiddenFence = part;
          pending += "▰▰▰";
          continue;
        }
        for (const token of part.matchAll(/\\.|(`+).*?\1|\|\|/g)) {
          if (token[0] === "||") spoiler = !spoiler;
        }
        pending += part;
      }
      if (hiddenFence && index < source.length - 1) return [];
      const content = pending + (spoiler ? "||" : "");
      pending = "";
      return (quoted ? "> " : "") + (content === "||||" ? "" : content);
    });
    if (block2) lines.push(block2);
    if (collapsed && fence.test(lines.at(-1) ?? "")) lines.push("");
    return lines.join("\n") + (collapsed ? "…" : "");
  }
  function incoming(rt, controls2) {
    const { t, recovery } = rt;
    const rows = /* @__PURE__ */ new Map();
    const lookups = /* @__PURE__ */ new Map();
    const held = /* @__PURE__ */ new Set();
    const pending = [];
    let cancelDrain;
    const deleted = /* @__PURE__ */ new Set();
    const redraw = (id) => accessory.update?.(id);
    const collapsible = (text) => rt.collapseAt > 0 && text.length > rt.collapseAt;
    const accessoryText = (text) => rt.mobile ? mobileText(text) : text;
    const showsOriginal = (row) => row.replaced !== void 0 && row.shown && rt.config.showOriginal && rt.config.replaceMessageContent && rt.config.display !== "compact" && rt.config.display !== "dual";
    function complete(raw) {
      return typeof raw.id === "string" && !!raw.id && typeof raw.channel_id === "string" && !!raw.channel_id && typeof raw.content === "string" && typeof raw.timestamp === "string" && !!raw.timestamp && (raw.edited_timestamp == null || typeof raw.edited_timestamp === "string") && typeof raw.author === "object" && !Array.isArray(raw.author) && typeof raw.author?.id === "string" && !!raw.author.id && typeof raw.author.username === "string" && !!raw.author.username && [raw.tts, raw.mention_everyone, raw.pinned].every((value) => value === void 0 || typeof value === "boolean") && [raw.type, raw.flags].every((value) => value === void 0 || Number.isFinite(value)) && [raw.mentions, raw.mention_roles, raw.attachments, raw.embeds, raw.components].every((value) => value === void 0 || Array.isArray(value));
    }
    function local(raw) {
      if (!complete(raw) || !phoenix.messages?.updateLocal) return false;
      try {
        return phoenix.messages.updateLocal({
          ...raw,
          edited_timestamp: raw.edited_timestamp ?? null,
          tts: raw.tts ?? false,
          mention_everyone: raw.mention_everyone ?? false,
          pinned: raw.pinned ?? false,
          type: raw.type ?? 0,
          flags: raw.flags ?? 0,
          mentions: raw.mentions ?? [],
          mention_roles: raw.mention_roles ?? [],
          attachments: raw.attachments ?? [],
          embeds: raw.embeds ?? [],
          components: raw.components ?? []
        });
      } catch {
        phoenix.log.warn(t("localError"));
      }
      return false;
    }
    function restore(row) {
      if (row.replaced === void 0) return true;
      if (!local(row.raw)) return false;
      row.replaced = void 0;
      row.replacing = false;
      return true;
    }
    function present(row) {
      const { raw, result } = row;
      const { replaceMessageContent, display } = rt.config;
      if (row.shown && result && replaceMessageContent && display !== "dual" && recovery.ready && complete(raw)) {
        const displayed = format(result.text, false, row.expanded ? 0 : rt.collapseAt);
        const entry = {
          original: raw.content,
          editedTimestamp: raw.edited_timestamp ?? null,
          translated: result.text,
          displayed,
          detected: result.detected,
          target: row.target
        };
        if (Object.values(entry).every((value) => typeof value !== "string" || redact(value, rt.config) === value) && local({ ...raw, content: displayed })) {
          row.replaced = displayed;
          row.replacing = true;
          row.collapsed = !row.expanded && collapsible(result.text);
          recovery.put(raw.id, entry);
          redraw(raw.id);
          return;
        }
      }
      if (!restore(row)) {
        row.shown = true;
        rt.notify("localError");
      }
      recovery.flush();
      redraw(raw.id);
    }
    function drop(id) {
      const row = rows.get(id);
      if (row) {
        held.delete(row);
        const index = pending.indexOf(row);
        if (index >= 0) pending.splice(index, 1);
        if (!pending.length) {
          cancelDrain?.();
          cancelDrain = void 0;
        }
      }
      row?.ticket?.cancel();
      row?.cancelEdit?.();
      rows.delete(id);
      lookups.delete(id);
    }
    function remove(id) {
      drop(id);
      recovery.forget(id);
      deleted.add(id);
      if (deleted.size > retainedMessages) deleted.delete(deleted.values().next().value);
      redraw(id);
    }
    async function run(row, manual, refresh = false, visibleOnly = false) {
      const { id, content, channel_id: channel } = row.raw;
      const epoch = rt.generation;
      if (!rt.account || !manual && (!rt.mayReceive || row.attempted || row.cancelEdit || !acceptAuthor(rt.rules, rt.account, row.author))) return;
      if (rt.needsGuild(channel)) {
        const resolved = await rt.resolveGuild(channel);
        if (!rt.valid(epoch) || rows.get(id) !== row || !manual && (row.attempted || !resolved)) return;
      }
      if (!manual && (visibleOnly && rt.active !== channel || !rt.autoReceive(channel) || rt.ignored(channel, row.author?.id))) return;
      const { inFrom, inTo } = rt.preferences(channel);
      row.attempted = true;
      function explain(reason) {
        if (!rt.config.showFailureReasons) return;
        row.reason = reason;
        redraw(id);
      }
      const masked = prepare(content);
      const skip = skipReason(content, masked, inTo, rt.rules, manual);
      if (skip) {
        if (manual) rt.notify("nothing");
        else if (skip !== "nothing") explain(t(skip));
        return;
      }
      row.cancelEdit?.();
      let ticket;
      try {
        ticket = rt.request(channel, content, masked, inFrom, inTo, manual, refresh);
        row.ticket?.cancel();
        row.ticket = ticket;
        const result = await ticket.promise;
        if (!rt.valid(epoch) || rows.get(id) !== row || row.ticket !== ticket) return;
        if (!displayable(result, content, inTo, rt.rules, manual)) {
          if (lowConfidence(result, rt.rules)) explain(t("lowConfidence"));
          return;
        }
        row.reason = void 0;
        row.result = result;
        row.target = inTo;
        row.shown = manual || rt.config.display !== "toggle";
        present(row);
      } catch (error) {
        if (rt.valid(epoch) && rows.get(id) === row && (!ticket || ticket === row.ticket)) {
          if (manual) phoenix.ui.toast(rt.error(error));
          else explain(rt.error(error));
        }
      } finally {
        if (row.ticket === ticket) row.ticket = void 0;
      }
    }
    function remember(message, mode) {
      const old = rows.get(message.id);
      if (old && mode === "edit" && !complete(message)) message = { ...old.raw, ...message };
      const { id, channel_id: channel, guild_id: guild, content } = message;
      if (!id || !channel || typeof content !== "string" || deleted.has(id)) return;
      if (guild) rt.recordGuild(channel, guild);
      const previous = old?.raw.edited_timestamp ?? null;
      const edited = message.edited_timestamp ?? null;
      const revisionChanged = edited !== previous;
      if (old && revisionChanged && previous && (!edited || Date.parse(edited) < Date.parse(previous))) return old;
      const recovered = recovery.observe(message, mode !== "sql", rt.mobile && !old?.replacing);
      if (old && !revisionChanged && (mode === "sql" || content === old.raw.content || content === old.replaced || recovered)) {
        if (content === old.replaced) old.replacing = false;
        if (content === old.raw.content && !old.replacing && !recovered) old.replaced = void 0;
        const upgrade = !complete(old.raw) && complete(message);
        if (content === old.raw.content && (mode !== "context" && mode !== "sql" || upgrade)) {
          old.raw = complete(message) ? message : { ...old.raw, ...message };
          old.author = old.raw.author ?? old.author;
          if (old.shown && complete(message) && (old.replaced !== void 0 || upgrade)) present(old);
        }
        if (mode === "live") void run(old, false);
        return old;
      }
      drop(id);
      const row = {
        raw: recovered ? { ...message, content: recovered.original } : message,
        author: message.author ?? old?.author,
        attempted: false,
        expanded: false,
        shown: false
      };
      rows.set(id, row);
      if (rows.size > retainedMessages) {
        const first = rows.values().next().value;
        restore(first);
        drop(first.raw.id);
      }
      if (recovered) {
        row.attempted = true;
        row.replaced = content;
        row.result = { text: recovered.translated, detected: recovered.detected ?? "auto", service: rt.config.service };
        row.target = recovered.target ?? rt.preferences(channel).inTo;
        row.collapsed = content !== recovered.translated && content !== format(recovered.translated, false, 0);
        row.expanded = !row.collapsed && collapsible(recovered.translated);
        row.shown = rt.config.display !== "toggle";
        if (!row.shown || !rt.config.replaceMessageContent || rt.config.display === "dual") present(row);
        else redraw(id);
        return row;
      }
      if (mode === "edit") row.cancelEdit = rt.scheduler.after(editDelayMs, () => {
        row.cancelEdit = void 0;
        void run(row, false);
      });
      else if (mode === "live") void run(row, false);
      if (old?.result || old?.reason) redraw(id);
      return row;
    }
    function lookup(ctx) {
      const id = ctx.messageId;
      const known = rows.get(id);
      if (deleted.has(id)) return Promise.resolve(void 0);
      if (ctx.message?.id === id) return Promise.resolve(remember(ctx.message, "context"));
      if (known) return Promise.resolve(known);
      const existing = lookups.get(id);
      if (existing) return existing;
      const epoch = rt.generation;
      const task = phoenix.stores.sql(
        "SELECT CAST(v AS TEXT) AS v FROM messages WHERE k LIKE ? LIMIT 1",
        "%:" + id.padStart(20, "0")
      ).then((data) => {
        if (!rt.valid(epoch) || !data.length || lookups.get(id) !== task) return;
        const message = JSON.parse(data[0].v);
        if (message.id === id) return remember(message, "sql");
      }).catch(() => {
        if (rt.valid(epoch)) phoenix.log.warn(t("noMessage"));
        return void 0;
      }).finally(() => {
        if (lookups.get(id) === task) lookups.delete(id);
      });
      lookups.set(id, task);
      return task;
    }
    function drain() {
      const row = pending.pop();
      cancelDrain = pending.length ? rt.scheduler.after(0, drain) : void 0;
      if (rt.viewPending) held.add(row);
      else if (row.raw.channel_id === rt.active) void run(row, false, false, true);
    }
    function enqueue(row) {
      if (row.attempted || row.cancelEdit || !rt.mayReceive || pending.includes(row)) return;
      const { id } = row.raw;
      const digits = (value) => /^\d+$/.test(value) ? value.length : 0;
      const length = digits(id);
      let index = pending.length;
      while (index) {
        const previous = pending[index - 1].raw.id;
        const size = digits(previous);
        if (size < length || size === length && previous <= id) break;
        index--;
      }
      pending.splice(index, 0, row);
      cancelDrain ??= rt.scheduler.after(0, drain);
    }
    function releaseHeld(channel) {
      for (const row of held) {
        if (row.raw.channel_id === channel && rows.get(row.raw.id) === row) enqueue(row);
      }
      held.clear();
    }
    const accessory = phoenix.ui.addMessageAccessory({
      placement: "content",
      priority: 10,
      render(ctx) {
        if (rt.disposed) return;
        rt.observeUser(ctx.currentUserId);
        let row = rows.get(ctx.messageId);
        const channel = ctx.channelId || row?.raw.channel_id || ctx.message?.channel_id;
        if (channel) rt.track(channel);
        if (!row) {
          if (!rt.account || !rt.mayReceive && !recovery.has(ctx.messageId) || deleted.has(ctx.messageId)) return;
          const epoch = rt.generation;
          const view = channel ? void 0 : rt.reserveView(releaseHeld);
          void lookup(ctx).then(() => {
            if (!rt.valid(epoch)) return;
            const current = rows.get(ctx.messageId);
            if (rt.viewPending) {
              if (current) held.add(current);
              if (view === rt.activeEpoch) rt.track(current?.raw.channel_id ?? "");
            } else if (current && current.raw.channel_id === rt.active) {
              enqueue(current);
            }
          });
          return;
        }
        if (ctx.message?.id === ctx.messageId) row = remember(ctx.message, "context") ?? row;
        enqueue(row);
        if (row.reason) return { markup: !rt.mobile, text: (rt.mobile ? "" : "-# ") + row.reason };
        if (!row.result || !row.shown) return;
        const { detected } = row.result;
        const { display, simpleMode } = rt.config;
        const pair = display === "compact" || simpleMode ? "" : `${languageName(detected, rt.locale)} → ${languageName(row.target, rt.locale)}`;
        const original = showsOriginal(row);
        if (row.replaced !== void 0 && !original) {
          if (!pair) return;
          return { text: `${rt.mobile ? "" : "-# "}${pair}${row.collapsed ? ` · ${t("folded")}` : ""}`, markup: !rt.mobile };
        }
        const text = accessoryText(original ? row.raw.content : row.result.text);
        const collapsed = !row.expanded && collapsible(text);
        const footer = original && simpleMode ? "" : collapsed || original && row.collapsed ? t("collapsed") : pair;
        const formatted = rt.mobile ? (collapsed ? text.slice(0, rt.collapseAt).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + "…" : text).replace(/^/gm, "│ ") : format(text, true, row.expanded ? 0 : rt.collapseAt);
        return {
          text: formatted + (footer ? `
${rt.mobile ? "" : "-# "}${footer}` : ""),
          markup: !rt.mobile,
          ...!original && display === "translated" && !rt.mobile ? { textColor: 2574809208 } : {}
        };
      }
    });
    rt.handles.push(accessory);
    rt.redrawOriginals = () => {
      for (const [id, row] of rows) if (row.replaced !== void 0 && row.shown) redraw(id);
    };
    rt.onReset(() => {
      for (const [id, row] of rows) {
        restore(row);
        drop(id);
      }
      recovery.flush();
      lookups.clear();
      held.clear();
      deleted.clear();
      if (!rt.disposed) accessory.update?.();
    });
    on("messageCreate", (message) => {
      remember(message, "live");
    });
    on("messageUpdate", (message) => {
      if (typeof message.content === "string") remember(message, "edit");
      else {
        const row = rows.get(message.id);
        if (!row) return;
        if (message.edited_timestamp && message.edited_timestamp !== row.raw.edited_timestamp) {
          if (row.raw.edited_timestamp && Date.parse(message.edited_timestamp) < Date.parse(row.raw.edited_timestamp)) return;
          drop(message.id);
          recovery.forget(message.id);
          redraw(message.id);
        } else row.raw = { ...row.raw, ...message, content: row.raw.content };
      }
    });
    on("messageDelete", (event) => remove(event.id));
    on("messageDeleteBulk", (event) => event.ids.forEach(remove));
    if (phoenix.discord.onResponse) rt.handles.push(phoenix.discord.onResponse({ method: "GET", ...messagesFilter }, (response) => {
      const channel = channelOf(response.path);
      if (!channel || response.status !== 200) return;
      if (!rt.account) void rt.ensureAccount();
      rt.track(channel);
      const list = response.json();
      if (!Array.isArray(list)) return;
      for (const message of list) if (message?.channel_id === channel) remember(message, "history");
    }));
    function action(key3, icon2, visible, press) {
      rt.localized(() => phoenix.ui.addMessageAction({
        label: t(key3),
        icon: icon2,
        visible: (ctx) => visible(rows.get(ctx.messageId)),
        async onPress(ctx) {
          rt.context(ctx);
          const epoch = rt.generation;
          const view = rt.activeEpoch;
          const row = await lookup(ctx);
          if (!rt.valid(epoch)) return;
          if (!row || rows.get(ctx.messageId) !== row) return rt.notify("noMessage");
          if (!ctx.channelId && view === rt.activeEpoch) rt.track(row.raw.channel_id);
          press(row);
        }
      }));
    }
    action("translate", "res://ic_mana_language", (row) => !row?.result, (row) => void run(row, true));
    action("copyTranslation", "message.actions.copy", (row) => !!row?.shown, (row) => {
      if (!row.result) return;
      phoenix.ui.copy(row.result.text);
      rt.notify("copied");
    });
    function flip(row) {
      row.shown = !row.shown;
      present(row);
    }
    action("hide", "res://ic_mana_eye_slash", (row) => !!row?.shown, flip);
    action("showTranslation", "res://ic_mana_eye", (row) => !!row?.result && !row.shown, flip);
    action("menu", "res://ic_mana_settings", () => true, (row) => {
      const { channel_id: channel, id } = row.raw;
      const guild = rt.guilds.get(channel);
      const longTranslation = row.result && (row.collapsed || collapsible(row.replaced === void 0 ? accessoryText(row.result.text) : row.result.text));
      const longOriginal = showsOriginal(row) && collapsible(accessoryText(row.raw.content));
      const options = [
        { label: t("retranslate"), icon: "res://ic_mana_refresh", run: () => void run(row, true, true) },
        ...longTranslation || longOriginal ? [{
          label: t(row.expanded ? "collapse" : "expand"),
          icon: row.expanded ? "res://ic_mana_chevron_up" : "res://ic_mana_chevron_down",
          run() {
            row.expanded = !row.expanded;
            row.shown = true;
            if (longTranslation) present(row);
            else redraw(id);
          }
        }] : [],
        controls2.toggleOption("channel", channel, "incoming", t("channelAuto")),
        { label: t("thisLanguages"), icon: "res://ic_mana_language", run: () => controls2.languages("channel", channel) },
        controls2.korean(channel),
        ...row.author ? [controls2.ignore("user", row.author.id)] : [],
        controls2.ignore("channel", channel)
      ];
      if (guild) options.push(controls2.ignore("guild", guild));
      void controls2.choose(options, () => rows.get(id) === row);
    });
  }

  // src/sunbird/outgoing.ts
  var desktopDeadlineMs = 55e3;
  var maxCompleted = 256;
  var replayWindowMs = 10 * 60 * 1e3;
  function outgoing(rt, controls2) {
    const { t } = rt;
    const queues = /* @__PURE__ */ new Map();
    const bypass = /* @__PURE__ */ new Set();
    const completed = /* @__PURE__ */ new Map();
    const pending = /* @__PURE__ */ new Map();
    const cancelChoices = /* @__PURE__ */ new Set();
    let sequence = 0;
    let owner = rt.account;
    function prune(now) {
      for (const [key3, entry] of completed) {
        if (completed.size <= maxCompleted && entry.expires > now) break;
        completed.delete(key3);
      }
    }
    function finishNonce(key3) {
      const entry = pending.get(key3);
      pending.delete(key3);
      if (!entry) return;
      const now = Date.now();
      completed.set(key3, { notified: entry.notified, expires: now + replayWindowMs });
      prune(now);
    }
    rt.onReset(() => {
      queues.clear();
      bypass.clear();
      if (rt.disposed || owner !== rt.account) {
        completed.clear();
        pending.clear();
        owner = rt.account;
      } else {
        for (const key3 of pending.keys()) finishNonce(key3);
      }
      for (const cancel of cancelChoices) cancel();
      cancelChoices.clear();
    });
    function serial(channel, run) {
      const result = (queues.get(channel) ?? Promise.resolve()).then(run);
      const done = result.then(finish, finish);
      function finish() {
        if (queues.get(channel) === done) queues.delete(channel);
      }
      queues.set(channel, done);
      return result;
    }
    function repostToken(channel, payload) {
      return JSON.stringify([channel, String(payload.nonce), payload.content]);
    }
    async function post(channel, payload) {
      const body = String(payload.nonce ?? "") ? payload : { ...payload, nonce: `${Date.now()}${++sequence}` };
      const key3 = repostToken(channel, body);
      bypass.add(key3);
      try {
        const response = await phoenix.discord.post(`/channels/${channel}/messages`, body);
        if (!response.ok) rt.notify("sendFailed");
      } catch {
        rt.notify("sendFailed");
      } finally {
        bypass.delete(key3);
      }
    }
    function intercept(channel, payload, origin) {
      const epoch = rt.generation;
      const content = payload.content ?? "";
      const nonce = String(payload.nonce ?? "");
      const key3 = nonce && JSON.stringify([channel, nonce]);
      if (key3) {
        prune(Date.now());
        const replay = pending.get(key3) ?? completed.get(key3);
        if (replay) {
          if (!replay.notified) {
            rt.notify("duplicate");
            replay.notified = true;
          }
          return false;
        }
      }
      const command = origin === "command";
      const mobileRequest = origin === "request" && rt.mobile;
      const ordered = mobileRequest && queues.has(channel);
      const once = rt.once.has(channel);
      const enabled = !(mobileRequest && rt.config.mobileMode === "send") && (command || once || (rt.account ? rt.maySend(channel) : rt.config.outgoing));
      if (!enabled && !ordered) return;
      if (!rt.account) {
        rt.notify("noAccount");
        return false;
      }
      const masked = prepare(content);
      const unknownGuild = rt.needsGuild(channel);
      const translate2 = enabled && eligible(content, masked, unknownGuild ? "" : rt.preferences(channel).outTo, rt.rules, command);
      if (!translate2 && !ordered) {
        if (command) rt.notify("nothing");
        return;
      }
      if (key3) pending.set(key3, { notified: false });
      if (translate2 && rt.once.delete(channel)) rt.refresh();
      const repost = rt.mobile || command || !phoenix.discord.onResponse;
      let expired = false;
      const current = () => rt.valid(epoch) && !expired;
      let cancelChoice;
      function choice(selection) {
        return new Promise((resolve2, reject) => {
          cancelChoice = () => resolve2(-1);
          cancelChoices.add(cancelChoice);
          selection.then(resolve2, reject);
        }).finally(() => {
          if (cancelChoice) cancelChoices.delete(cancelChoice);
          cancelChoice = void 0;
        });
      }
      async function original() {
        if (!repost) return;
        await post(channel, payload);
        return false;
      }
      async function dispatch() {
        if (!current()) return false;
        if (!translate2) return original();
        if (unknownGuild) {
          const resolved = !rt.needsGuild(channel) || await rt.resolveGuild(channel);
          if (!current()) return false;
          if (!resolved) {
            rt.notify("noGuild");
            return false;
          }
          if (!command && !once && !rt.maySend(channel)) return original();
          if (!eligible(content, masked, rt.preferences(channel).outTo, rt.rules, command)) return original();
        }
        return attempt(false);
      }
      async function attempt(retry) {
        if (!current()) return false;
        const { outFrom, outTo } = rt.preferences(channel);
        const comparison = (outcome) => `${languageName(outFrom, rt.locale)} → ${languageName(outTo, rt.locale)}
${outcome}

${t("original")}
${content}`;
        let text;
        try {
          text = (await rt.request(channel, content, masked, outFrom, outTo, true, retry).promise).text;
        } catch (error) {
          if (!current()) return false;
          const action = await choice(phoenix.ui.showSheet({
            title: t("failed"),
            text: comparison(rt.error(error)),
            monospace: false,
            options: [t("retry"), t("originalSend"), t("copyOriginal"), t("cancel")]
          }));
          if (!current()) return false;
          if (action === 0) return attempt(true);
          if (action === 1) return original();
          if (action === 2) phoenix.ui.copy(content);
          return false;
        }
        if (!current()) return false;
        if (repost || rt.config.preview) {
          const options = [t("translatedSend"), t("originalSend"), t("copyTranslation"), t("cancel")];
          const action = await choice(repost ? phoenix.ui.showSheet({ title: t("previewTitle"), text: comparison(text), monospace: false, options }) : phoenix.ui.choose({ title: t("previewTitle"), message: comparison(text), options: options.slice(0, 3) }));
          if (!current()) return false;
          if (action === 1) text = content;
          else if (action === 2) {
            phoenix.ui.copy(text);
            return false;
          } else if (action !== 0) return false;
        }
        const body = { ...payload, content: text };
        if (!repost) return { body };
        await post(channel, body);
        return false;
      }
      const deadline = Date.now() + desktopDeadlineMs;
      const work = serial(channel, () => {
        if (repost) return dispatch();
        const remaining = deadline - Date.now();
        if (remaining <= 0 || !current()) return Promise.resolve(false);
        return rt.scheduler.race(dispatch(), remaining);
      });
      const result = work.catch((error) => {
        expired = true;
        cancelChoice?.();
        if (rt.valid(epoch)) phoenix.ui.toast(rt.error(error));
        return false;
      }).finally(() => {
        if (key3 && rt.valid(epoch)) finishNonce(key3);
      });
      return repost ? false : result;
    }
    rt.handles.push(phoenix.discord.onRequest({ method: "POST", ...messagesFilter }, (req) => {
      const channel = channelOf(req.path);
      if (!channel || rt.disposed) return;
      if (!rt.account) void rt.ensureAccount();
      const payload = req.json();
      if (!payload || typeof payload !== "object" || payload.content != null && typeof payload.content !== "string") return;
      if (bypass.delete(repostToken(channel, payload))) return;
      rt.track(channel);
      return intercept(channel, payload, "request");
    }));
    rt.handles.push(phoenix.messages.onSend((text, ctx) => {
      if (!rt.mobile || rt.config.mobileMode !== "send" || rt.disposed) return;
      rt.context(ctx);
      if (!ctx.channelId) {
        rt.notify("noChannel");
        return false;
      }
      if (intercept(ctx.channelId, { content: text }, "composer") === false) return false;
    }));
    rt.localized(() => phoenix.commands.register({
      name: "ct",
      description: t("command"),
      options: [{ name: "text", type: "text", description: t("command") }],
      execute(args, ctx) {
        const channel = rt.context(ctx);
        const input = args.trim();
        if (!input || input === "status") return controls2.open("status");
        if (input === "usage") return controls2.open("usage");
        if (/^(?:un)?ignore(?:\s|$)/i.test(input)) {
          const [command, scope, id, extra2] = input.toLowerCase().split(/\s+/);
          if (extra2) return rt.notify("ignoreHelp");
          return controls2.editIgnore(scope, id, command === "ignore");
        }
        if (!channel) return rt.notify("noChannel");
        if (input === "toggle") return controls2.toggle("channel", channel, "incoming");
        if (input === "lang") return controls2.languages("channel", channel);
        if (!ctx.channelId) return rt.notify("noChannel");
        if (input === "send" || input === "preview") return rt.notify("nothing");
        intercept(channel, { content: input.replace(/^(?:send|preview)\s+/i, "") }, "command");
      }
    }));
  }

  // src/index.ts
  var runtime = new Runtime();
  var controls = new Controls(runtime);
  incoming(runtime, controls);
  outgoing(runtime, controls);
  runtime.start((key3) => void controls.open(key3), () => controls.refresh());
})();
