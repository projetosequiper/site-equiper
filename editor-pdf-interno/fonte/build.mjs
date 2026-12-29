// Monta a pasta dist/ (o que vai para o GitHub Pages).
// Uso: node build.mjs
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { BRANDS, BRAND_BAR_CSS } from "./brands/brands.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, "src");
const STATIC = path.join(ROOT, "static");
const MUPDF = path.join(ROOT, "node_modules", "mupdf");

const VERSION = "3.53";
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
// reunião (convidados desenham na folha): só nas marcas com `meet`; nas outras o código nem entra na página
const comReuniao = !!B.meet, MEET_FILES = ["79_reuniao.js"];
const app = "// ===== plan.js =====\n" + read(path.join(SRC, "plan.js")) + "\n\n" + (semAgua ? "" : "// ===== aqua.js =====\n" + read(path.join(SRC, "aqua.js")) + "\n\n") + (comReuniao ? "// ===== meet.js =====\n" + read(path.join(SRC, "meet.js")) + "\n\n" : "")
  + fs.readdirSync(appDir).filter((f) => f.endsWith(".js") && !(semAgua && AGUA_FILES.includes(f)) && !(!comReuniao && MEET_FILES.includes(f))).sort()
  .map((f) => `// ===== ${f} =====\n` + read(path.join(appDir, f))).join("\n\n");
// idiomas: os dicionários (src/i18n/<idioma>.json) vão embutidos; o que não tiver tradução fica em português
const I18N_LANGS = ["es", "it", "fr", "de", "en"], i18nData = {};
for (const l of I18N_LANGS) { const f = path.join(SRC, "i18n", l + ".json"); if (fs.existsSync(f)) i18nData[l] = JSON.parse(read(f)); }
if (!app.includes("/*__I18N__*/{}")) throw new Error("marcador dos idiomas ausente em 01_i18n.js");
// as chaves (o texto em português) vão uma vez só, em "#"; cada idioma leva só as traduções, na mesma ordem
const i18nKeys = [...new Set(Object.values(i18nData).flatMap((d) => Object.keys(d)))].sort();
const i18nPack = { "#": i18nKeys };
for (const l of Object.keys(i18nData)) i18nPack[l] = i18nKeys.map((k) => i18nData[l][k] || "");
const appI18n = app.split("/*__I18N__*/{}").join(JSON.stringify(i18nPack));
let html = read(path.join(SRC, "index.template.html"));
const put = (mark, value) => {
  if (!html.includes(mark)) throw new Error("marcador ausente no modelo: " + mark);
  html = html.split(mark).join(value);
};
put("/*__CSS__*/", css);
put("__ENGINE__", safeScript(engine));
put("/*__APP__*/", safeScript(appI18n));
put("__VERSION__", VERSION);
put("__BUILD__", BUILD);
put("__MUPDF_VERSION__", MUPDF_VERSION);
const brandJs = { id: B.id, p: B.p, w: B.w || B.p, db: B.db, short: B.short, company: B.company, product: B.product || "Editor de PDF · " + B.short, program: B.product || "Editor de PDF", appIcon: B.appIcon || "brand/mark.png", logo: B.logo, iconTool: B.iconTool, gift: B.gift, guest: !!B.guest, agua: B.agua !== false, meet: B.meet ? { db: B.meet.db || "" } : null };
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
// Ícones do programa instalado com o "retrato" do arquivo no nome (icon-192-1a2b3c4d.png). O navegador só troca o ícone de um
// programa JÁ INSTALADO quando o endereço do ícone muda no manifesto (Chrome 144 em diante); trocar a imagem mantendo o nome não
// atualiza ninguém — foi o que aconteceu com o ícone novo da 3.38. Assim, mudou a imagem, mudou o nome; imagem igual, nome igual.
const iconName = {};
for (const f of ["icon-192.png", "icon-512.png", "icon-maskable-512.png"]) {
  const from = path.join(DIST, "icons", f), h = crypto.createHash("sha1").update(fs.readFileSync(from)).digest("hex").slice(0, 8);
  const nf = f.replace(/\.png$/, "-" + h + ".png");
  fs.renameSync(from, path.join(DIST, "icons", nf));
  iconName["icons/" + f] = "icons/" + nf;
}
const withIcons = (text, what) => {
  for (const [a, b] of Object.entries(iconName)) {
    if (what && !text.includes(a)) throw new Error("ícone " + a + " não aparece em " + what);
    text = text.split(a).join(b);
  }
  return text;
};
// iPhone/iPad: o ícone da tela de início não pode ser transparente (o aparelho pinta de preto). A marca que tiver ícone transparente
// traz um icons/apple-touch-icon.png com fundo; as outras continuam usando o icon-192.
const APPLE = '<link rel="apple-touch-icon" href="icons/icon-192.png">';
if (!html.includes(APPLE)) throw new Error("o modelo não tem o link do apple-touch-icon esperado");
const htmlOut = fs.existsSync(path.join(DIST, "icons", "apple-touch-icon.png")) ? html.replace(APPLE, '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">') : html;
fs.writeFileSync(path.join(DIST, "index.html"), withIcons(htmlOut));
// manifesto e service worker com o nome, a cor e o prefixo da marca
const man = JSON.parse(withIcons(read(path.join(STATIC, "manifest.json")), "manifest.json"));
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
let sw = withIcons(read(path.join(STATIC, "sw.js")), "sw.js").split('"eqp-pdf-').join(`"${B.w || B.p}-pdf-`);
const shellOld = '  "brand/mark.png",\n  "brand/logo.jpg",\n';
if (!sw.includes(shellOld)) throw new Error("lista de arquivos do service worker mudou");
sw = sw.replace(shellOld, B.shell.map((f) => `  "${f}",\n`).join("")).replace("Editor de PDF · Equiper", "Editor de PDF · " + B.short);
fs.writeFileSync(path.join(DIST, "sw.js"), sw);

// página leve do convidado da reunião (reuniao/index.html): o núcleo meet.js + a página, num arquivo só, sem o motor de PDF
if (comReuniao) {
  const RDIR = path.join(SRC, "reuniao");
  let g = read(path.join(RDIR, "index.template.html"));
  const gput = (mark, value) => { if (!g.includes(mark)) throw new Error("marcador ausente na página da reunião: " + mark); g = g.split(mark).join(value); };
  gput("/*__CSS__*/", read(path.join(RDIR, "guest.css")));
  gput("/*__MEET__*/", safeScript(read(path.join(SRC, "meet.js"))));
  gput("/*__GUEST__*/", safeScript(read(path.join(RDIR, "guest.js")).split("/*__CFG__*/{}").join(JSON.stringify({ db: B.meet.db || "", product: B.product || "Editor de PDF", promo: B.meet.promo || "", promoName: B.meet.promoName || "", version: VERSION }))
    .split("/*__GI18N__*/{}").join(read(path.join(RDIR, "i18n.json")).trim())));       // idiomas da página do convidado (src/reuniao/i18n.json)
  gput("__PRODUCT__", B.product || "Editor de PDF");
  fs.mkdirSync(path.join(DIST, "reuniao"), { recursive: true });
  fs.writeFileSync(path.join(DIST, "reuniao", "index.html"), g);
}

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
