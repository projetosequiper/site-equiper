// Monta a pasta dist/ (o que vai para o GitHub Pages).
// Uso: node build.mjs
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { BRANDS, BRAND_BAR_CSS } from "./brands/brands.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, "src");
const STATIC = path.join(ROOT, "static");
const MUPDF = path.join(ROOT, "node_modules", "mupdf");

const VERSION = "3.43";
// carimbo da montagem (horário de Brasília): é por ele que o programa sabe que há versão nova
const BUILD = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
const MUPDF_VERSION = JSON.parse(fs.readFileSync(path.join(MUPDF, "package.json"), "utf8")).version;
const read = (p) => fs.readFileSync(p, "utf8");
const safeScript = (s) => s.replace(/<\/script/gi, "<\\/script");

const copyDir = (from, to) => {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
};

function buildBrand(B) {
const DIST = path.join(ROOT, B.out);
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// 1) index.html: estilo, motor (para o worker) e aplicação num arquivo só
const css = read(path.join(SRC, "styles.css")) + (B.css ? "\n/* marca: " + B.id + " */\n" + BRAND_BAR_CSS + "\n" + B.css + "\n" : "");
const engine = read(path.join(SRC, "plan.js")) + "\n" + read(path.join(SRC, "aqua.js")) + "\n" + read(path.join(SRC, "engine.js")) + "\n" + read(path.join(SRC, "worker.js"));
const appDir = path.join(SRC, "app");
// sem a Água quente (versão para amigos e parceiros): o código dela nem entra na página
const semAgua = B.agua === false, AGUA_FILES = ["71_aguaquente.js", "72_aguaquente_apres.js", "73_aguaquente_banho.js", "74_aguaquente_cruza.js"];
const app = "// ===== plan.js =====\n" + read(path.join(SRC, "plan.js")) + "\n\n" + (semAgua ? "" : "// ===== aqua.js =====\n" + read(path.join(SRC, "aqua.js")) + "\n\n") + fs.readdirSync(appDir).filter((f) => f.endsWith(".js") && !(semAgua && AGUA_FILES.includes(f))).sort()
  .map((f) => `// ===== ${f} =====\n` + read(path.join(appDir, f))).join("\n\n");
let html = read(path.join(SRC, "index.template.html"));
const put = (mark, value) => {
  if (!html.includes(mark)) throw new Error("marcador ausente no modelo: " + mark);
  html = html.split(mark).join(value);
};
put("/*__CSS__*/", css);
put("__ENGINE__", safeScript(engine));
put("/*__APP__*/", safeScript(app));
put("__VERSION__", VERSION);
put("__BUILD__", BUILD);
put("__MUPDF_VERSION__", MUPDF_VERSION);
const brandJs = { id: B.id, p: B.p, w: B.w || B.p, db: B.db, short: B.short, company: B.company, product: B.product || "Editor de PDF · " + B.short, program: B.product || "Editor de PDF", appIcon: B.appIcon || "brand/mark.png", logo: B.logo, iconTool: B.iconTool, gift: B.gift, guest: !!B.guest, agua: B.agua !== false };
const DESC = B.guest ? `Editor de PDF cedido pela ${B.company} a amigos e parceiros. Os arquivos são processados neste computador.`
  : `Editor de PDF de uso interno da ${B.company}. Os arquivos são processados neste computador.`;
put("__BRAND_JSON__", JSON.stringify(brandJs));
put("__BRAND_HEADER__", B.header);
// ícone do programa no carimbo da tela inicial (à direita de Programa e Empresa): o ícone do programa; sem ele, a marca da empresa
put("__BRAND_APPICON__", `<img src="${B.appIcon || "brand/mark.png"}" alt="${B.short}" width="84" height="84">`);
put("__BRAND_GIFT__", B.gift ? `\n          <div class="tb-cell wide gift"><img src="brand/equiper.png" alt="" width="28" height="28"><span>Um presente da <b>Equiper Engenharia</b> para a ${B.company}</span></div>`
  : B.guest ? `\n          <div class="tb-cell wide gift"><img src="brand/mark.png" alt="" width="28" height="28"><span>Um presente da <b>Equiper Engenharia</b> para amigos e parceiros</span></div>` : "");
put("__BRAND_USE__", B.guest ? "<small>Cedido a</small><b>amigos e parceiros</b>" : "<small>Uso</small><b>interno</b>");
put("__BRAND_DESC__", DESC);
put("__BRAND_USE_TB__", B.guest ? "<small>Cedido a</small><b>Parceiros</b>" : "<small>Uso</small><b>Interno</b>");
put("__BRAND_W__", B.w || B.p);
put("__BRAND_PROGRAM__", B.product || "Editor de PDF");
put("__BRAND_SHORT__", B.short);
put("__BRAND_COMPANY__", B.company);
put("__BRAND_THEME__", B.theme);
put("__BRAND_P__", B.p);
fs.writeFileSync(path.join(DIST, "index.html"), html);
fs.writeFileSync(path.join(DIST, "version.json"), JSON.stringify({ version: VERSION, build: BUILD, mupdf: MUPDF_VERSION }) + "\n");

// 2) arquivos estáticos
copyDir(STATIC, DIST);
fs.rmSync(path.join(DIST, "logo.svg"), { force: true });
if (!B.equiperAssets) {
  // arquivos da marca por cima; o ajuste do ícone da Equiper não vai junto
  fs.rmSync(path.join(DIST, "brand", "logo.jpg"), { force: true });
  fs.rmSync(path.join(DIST, "ferramentas"), { recursive: true, force: true });
  copyDir(path.join(ROOT, "brands", B.id, "static"), DIST);
}
else if (fs.existsSync(path.join(ROOT, "brands", B.id, "static"))) {
  // a marca usa os arquivos da Equiper e troca só alguns (ex.: o ícone "Professional" da versão interna)
  copyDir(path.join(ROOT, "brands", B.id, "static"), DIST);
}
// manifesto e service worker com o nome, a cor e o prefixo da marca
const man = JSON.parse(read(path.join(STATIC, "manifest.json")));
man.name = B.name || "Editor de PDF · " + B.short;
man.description = DESC;
if (B.product) man.short_name = B.product;
man.background_color = man.theme_color = B.theme;
fs.writeFileSync(path.join(DIST, "manifest.json"), JSON.stringify(man, null, 2) + "\n");
// o mesmo manifesto no modo "o editor vem para a frente" (Configurações; a página escolhe qual dos dois apresenta).
// Só muda o modo de abertura: o identificador (id) é o mesmo, então o navegador entende que é o mesmo programa.
const front = JSON.parse(JSON.stringify(man));
front.launch_handler = { client_mode: "focus-existing" };
front.related_applications = [{ platform: "webapp", url: "manifest-frente.json" }, { platform: "webapp", url: "manifest.json" }];
fs.writeFileSync(path.join(DIST, "manifest-frente.json"), JSON.stringify(front, null, 2) + "\n");
// caches com o prefixo das janelas (w): a versão interna e a para amigos ficam no mesmo site e uma não apaga a da outra
let sw =read(path.join(STATIC, "sw.js")).split('"eqp-pdf-').join(`"${B.w || B.p}-pdf-`);
const shellOld = '  "brand/mark.png",\n  "brand/logo.jpg",\n';
if (!sw.includes(shellOld)) throw new Error("lista de arquivos do service worker mudou");
sw = sw.replace(shellOld, B.shell.map((f) => `  "${f}",\n`).join("")).replace("Editor de PDF · Equiper", "Editor de PDF · " + B.short);
fs.writeFileSync(path.join(DIST, "sw.js"), sw);

// 3) motor de PDF (MuPDF, compilado para WebAssembly)
for (const f of ["mupdf.js", "mupdf-wasm.js", "mupdf-wasm.wasm"]) fs.copyFileSync(path.join(MUPDF, "dist", f), path.join(DIST, f));
fs.copyFileSync(path.join(MUPDF, "LICENSE"), path.join(DIST, "LICENSE.txt"));

// 4) código-fonte junto (a licença AGPL do MuPDF pede o código disponível)
const fonte = path.join(DIST, "fonte");
copyDir(SRC, path.join(fonte, "src"));
fs.copyFileSync(path.join(ROOT, "build.mjs"), path.join(fonte, "build.mjs"));
// e o que outra pessoa (ou outro Claude) precisa para continuar: documento de continuidade, testes e arquivos fixos
for (const f of ["LEIA-ME_CONTINUIDADE.md", "package.json", "README.md"]) if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(fonte, f));
for (const d of ["static", "brands", "test", "testes-tela", "testes-instalado"]) if (fs.existsSync(path.join(ROOT, d))) copyDir(path.join(ROOT, d), path.join(fonte, d));
fs.copyFileSync(path.join(ROOT, "README.md"), path.join(DIST, "README.md"));
fs.writeFileSync(path.join(DIST, ".nojekyll"), "");

return DIST;
}
const size = (p) => (fs.statSync(p).size / 1024).toFixed(0) + " KB";
const only = process.argv[2];
for (const B of Object.values(BRANDS)) {
  if (only && only !== B.id) continue;
  const DIST = buildBrand(B);
  console.log(`${B.out}/ pronto — index.html ${size(path.join(DIST, "index.html"))}, motor ${size(path.join(DIST, "mupdf-wasm.wasm"))} (MuPDF ${MUPDF_VERSION})`);
}
