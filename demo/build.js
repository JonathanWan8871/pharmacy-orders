import { build } from "esbuild";
import { rmSync, mkdirSync, readFileSync, writeFileSync, cpSync } from "node:fs";
rmSync("demo/dist", { recursive: true, force: true });
mkdirSync("demo/dist", { recursive: true });
await build({ entryPoints: ["demo/demo.js"], bundle: true, format: "esm", outfile: "demo/dist/demo.js", external: ["node:fs", "node:crypto", "fs", "path", "crypto"], logLevel: "warning", target: "es2022" });
cpSync("public/fonts", "demo/dist/fonts", { recursive: true, filter: (f) => !f.endsWith("LICENSE") });
cpSync("public/logo.svg", "demo/dist/logo.svg");
writeFileSync("demo/dist/styles.css", readFileSync("public/styles.css", "utf8").replaceAll("url(/fonts/", "url(fonts/") + `
.demo{background:var(--mark);display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;padding:8px 20px;height:auto}
.demo span{flex:1 1 220px;font-size:16px}
.demo .seg button{min-height:44px}
#sup .chat{height:calc(100dvh - 62px)}
@media(max-width:560px){#sup .chat{height:calc(100dvh - 112px)}}
`);
writeFileSync("demo/dist/index.html", `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pharmacy order demo</title>
<meta name="claude:search" content="An Indonesian-language clickable demo of a pharmacy ordering app with sample data. The pharmacy view lists the best supplier discount for each medicine, takes quantities, writes a WhatsApp order message and shows reports. The supplier view is a simple chat for typing medicines and discount percentages. Teal and white with yellow highlights and large text.">
<link rel="stylesheet" href="styles.css">
</head>
<body>
<div class="demo"><span>Demo dengan data contoh. Tidak ada yang disimpan.</span><div class="seg"><button id="t-shop" aria-pressed="true">Apotek</button><button id="t-sup" aria-pressed="false">Supplier</button></div></div>
<p id="wait" style="padding:20px">Membuka demo…</p>
<div id="shop"></div>
<div id="sup" hidden></div>
<script type="module" src="demo.js"></script>
</body>
</html>
`);
