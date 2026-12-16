import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import pkg from "../package.json" with { type: "json" };

const banner = [
    "// @name ChatTranslator",
    `// @description ${pkg.description}`,
    `// @version ${pkg.version}`,
    `// @author ${pkg.author}`,
    "// @permissions gateway http messages discord"
].join("\n");
const outfile = "dist/chatTranslator.js";
const { outputFiles } = await build({
    entryPoints: ["src/index.ts"], outfile, bundle: true, write: false, format: "iife",
    target: "es2023", platform: "neutral", charset: "utf8", banner: { js: banner }
});
const source = outputFiles[0].text;
const header = source.match(/^(?:\/\/ @\w+ [^\r\n]+\r?\n)+/)?.[0] ?? "";
for (const key of ["name", "description", "version", "author", "permissions"]) {
    if (!new RegExp(`^// @${key} \\S`, "m").test(header)) throw new Error(`Missing Sunbird header: @${key}`);
}
if (header !== `${banner}\n`) throw new Error("Unexpected Sunbird metadata");
new Function("phoenix", source);
const forbidden = /(?<![.\w$])(?:fetch|setTimeout|clearTimeout|setInterval|clearInterval|AbortController|AbortSignal|URL|URLSearchParams|TextEncoder|TextDecoder|Intl|crypto|console|globalThis|window|document|process|require|module|exports|Buffer|import)\b/;
const found = forbidden.exec(source);
if (found) throw new Error(`Unsupported QuickJS global: ${found[0]}`);
await mkdir("dist", { recursive: true });
await writeFile(outfile, source);
console.log(`${outfile} · ${outputFiles[0].contents.length} bytes · ES2023 IIFE`);
