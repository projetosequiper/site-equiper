// Idiomas: coleta os textos que a tela pede para traduzir, andando pelo programa (versão interna, que tem tudo).
// Uso: node tools/i18n-coleta.mjs [idioma]   (padrão: en). Precisa do programa montado e servido (EQP_URL, padrão http://localhost:8765/).
// Saída: <EQP_TMP>/i18n-coleta.json — { "texto": { etapas: [...], falta: true|false } } e o resumo por etapa.
// As chaves saem exatamente como o tradutor as vê (src/app/01_i18n.js), prontas para os dicionários de src/i18n/.
import fs from "node:fs";
import { chromium } from "playwright";
const lang = process.argv[2] || "en", base = process.env.EQP_URL || "http://localhost:8765/", TMP = process.env.EQP_TMP || "/tmp/";
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const seen = {}, order = [];
const take = async (step) => {
  await p.waitForTimeout(250);
  const r = await p.evaluate(() => ({ all: [...EQP.I18n.all], miss: [...EQP.I18n.miss] }));
  let n = 0;
  for (const k of r.all) { if (!seen[k]) { seen[k] = { etapas: [], falta: false }; n++; } if (!seen[k].etapas.includes(step)) seen[k].etapas.push(step); }
  for (const k of r.miss) if (seen[k]) seen[k].falta = true;
  order.push([step, n]);
};
const esc = async () => { await p.keyboard.press("Escape"); await p.waitForTimeout(150); };
const safe = async (step, fn) => { try { await fn(); } catch (e) { console.log("  (etapa " + step + " incompleta: " + String(e.message).split("\n")[0] + ")"); } await take(step); };
await p.goto(base + "?teste&lang=" + lang + "&i18n=coleta");
await p.waitForFunction(() => window.EQP && EQP.I18n);
await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
await take("inicio");
await safe("idiomas", async () => { await p.click("#langBtn"); await p.waitForTimeout(150); await esc(); });
await safe("configuracoes", async () => { await p.click("#cfgBtn"); await p.waitForTimeout(300); await esc(); });
await safe("calculadora", async () => { await p.click("#btnCalc"); await p.waitForTimeout(300); await p.click("#btnCalc"); });
// um PDF aberto
await p.evaluate(async () => { const b = await (await fetch("/__t/doc_a4.pdf")).blob(); await EQP.openFile(new File([b], "doc_a4.pdf", { type: "application/pdf" }), null); });
await p.waitForFunction(() => EQP.Doc && EQP.Doc.open);
await take("arquivo aberto");
const tools = await p.evaluate(() => [...document.querySelectorAll("#rail button")].map((b, i) => i));
for (const i of tools) await safe("ferramenta " + i, async () => { await p.evaluate((i) => document.querySelectorAll("#rail button")[i].click(), i); await p.waitForTimeout(300); await esc(); });
await safe("menu salvar", async () => { await p.click("#saveMenuBtn"); await p.waitForTimeout(200); await esc(); });
await safe("menu zoom", async () => { await p.click("#zoomVal"); await p.waitForTimeout(200); await esc(); });
await safe("camadas", async () => { await p.click("#lgLayers"); await p.waitForTimeout(300); await esc(); });
await safe("registro", async () => { await p.click("#lgLog"); await p.waitForTimeout(300); await esc(); });
await safe("reuniao", async () => { await p.click("#meetBtn"); await p.waitForTimeout(300); await esc(); });
await safe("menu da folha", async () => { await p.click("#pages", { button: "right", position: { x: 300, y: 300 } }); await p.waitForTimeout(250); await esc(); });
await safe("miniaturas", async () => { await p.click("#thumbList", { button: "right", position: { x: 60, y: 80 } }); await p.waitForTimeout(250); await esc(); });
await safe("ajuda", async () => { await p.click("#helpBtn"); await p.waitForTimeout(500); await esc(); });
await browser.close();
fs.writeFileSync(TMP + "i18n-coleta.json", JSON.stringify(seen, null, 1));
const all = Object.keys(seen), miss = all.filter((k) => seen[k].falta);
console.log(order.map(([s, n]) => s + ": +" + n).join(" | "));
console.log(`total: ${all.length} textos; sem tradução em "${lang}": ${miss.length}; letras: ${all.reduce((a, k) => a + k.length, 0)}`);
