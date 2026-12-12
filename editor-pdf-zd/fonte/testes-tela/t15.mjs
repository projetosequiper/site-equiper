import { chromium } from "playwright";
import fs from "fs";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => {
  delete window.showOpenFilePicker; window.showOpenFilePicker = undefined;
  // "Salvar como" de mentira: guarda o que seria gravado
  window.__saved = [];
  window.showSaveFilePicker = async (o) => ({ kind: "file", name: o.suggestedName, queryPermission: async () => "granted",
    createWritable: async () => { let buf = null; return { write: async (x) => { buf = x; }, close: async () => { window.__saved.push({ name: o.suggestedName, types: JSON.stringify(o.types), bytes: Array.from(buf) }); } }; } });
});
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden); await p.waitForTimeout(450); };
const tabs = () => p.evaluate(() => [...document.querySelectorAll(".tab-n")].map((x) => x.textContent));
const toasts = () => p.evaluate(() => [...document.querySelectorAll(".toast")].map((x) => x.textContent));
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
const saved = async () => { const l = await p.evaluate(() => { const s = window.__saved; window.__saved = []; return s; }); return l; };
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  // ---- zips ruins não abrem nada e avisam
  for (const [f, re] of [["cortado.zip", /danificado|incompleto/], ["senha.zip", /senha/], ["sempdf.zip", /nenhum PDF/]]) {
    await pick("#homeOpen", [S + "zip/" + f]); await p.waitForTimeout(900);
    const t = (await toasts()).join(" | ");
    ok(re.test(t) && (await tabs()).length === 0, "aviso para " + f, t);
    await p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove()));
  }
  // ---- abrir o zip
  await pick("#homeOpen", [S + "zip/normal.zip"]);
  await p.waitForFunction(() => document.querySelectorAll(".tab").length === 3, null, { timeout: 20000 }); await idle();
  let t = await tabs();
  ok(JSON.stringify(t) === JSON.stringify(["PEDIDO_010980_A", "PEDIDO_010981_B", "Prancha A0"]), "zip abre os 3 PDFs em abas, em ordem", t);
  ok((await toasts()).some((x) => /não é PDF/.test(x)), "avisa do arquivo que não é PDF", await toasts());
  await p.screenshot({ path: S + "90_zip_aberto.png" });
  // ---- altera o primeiro (apaga uma palavra pela ferramenta)
  await p.click(".tab >> nth=0"); await idle();
  const w = await p.evaluate(async () => { let c = EQP.Words.get(0); for (let k = 0; !c && k < 60; k++) { await new Promise((r) => setTimeout(r, 50)); c = EQP.Words.get(0); } const x = c.words.find((q) => q.t === "Tecnico"); const r = EQP.PV[0].el.getBoundingClientRect(), s = EQP.View.S(); return { x: r.left + (x.q[0] + x.q[2]) / 2 * s, y: r.top + (x.q[1] + x.q[5]) / 2 * s }; });
  await p.keyboard.press("e"); await p.mouse.click(w.x, w.y); await p.waitForTimeout(200); await p.keyboard.press("Enter"); await idle();
  ok(await p.evaluate(() => document.querySelector(".tab.on").classList.contains("dirty")), "aba alterada fica marcada");
  // ---- salvar em .zip: pergunta
  await p.click("#saveMenuBtn"); await p.click("text=Salvar em .zip"); await p.waitForTimeout(400);
  ok(await p.isVisible("text=O que vai dentro do .zip?"), "pergunta o que vai dentro");
  await p.screenshot({ path: S + "91_zip_pergunta.png" });
  await p.click("#dialogs button:has-text(\"Todas as 3 abas\")"); await idle(); await p.waitForTimeout(600);
  let sv = await saved();
  ok(sv.length === 1 && sv[0].name === "normal_editado.zip" && /zip/.test(sv[0].types), "nome sugerido a partir do zip de origem", sv.map((x) => [x.name, x.types]));
  fs.writeFileSync(S + "zip/saida_todas.zip", Buffer.from(sv[0].bytes));
  ok(!(await p.evaluate(() => !!document.querySelector(".tab.dirty"))), "depois de salvar, nenhuma aba fica como não salva");
  // ---- só este arquivo
  await p.click("#saveMenuBtn"); await p.click("text=Salvar em .zip"); await p.waitForTimeout(400);
  await p.click("#dialogs button:has-text(\"Só este arquivo\")"); await idle(); await p.waitForTimeout(600);
  sv = await saved();
  ok(sv.length === 1, "salvou só um zip");
  fs.writeFileSync(S + "zip/saida_uma.zip", Buffer.from(sv[0].bytes));
  // ---- cancelar não salva
  await p.click("#saveMenuBtn"); await p.click("text=Salvar em .zip"); await p.waitForTimeout(400);
  await p.click("#dialogs button:has-text(\"Cancelar\")"); await p.waitForTimeout(500);
  ok((await saved()).length === 0, "cancelar não grava nada");
  // ---- com uma aba só não pergunta
  await p.click(".tab >> nth=2 >> .tab-x", { force: true }); await idle();
  await p.click(".tab >> nth=1 >> .tab-x", { force: true }); await idle();
  ok((await tabs()).length === 1, "ficou uma aba");
  await p.click("#saveMenuBtn"); await p.click("text=Salvar em .zip"); await idle(); await p.waitForTimeout(600);
  sv = await saved();
  ok(sv.length === 1 && !(await p.isVisible("text=O que vai dentro do .zip?")), "com uma aba salva direto, sem perguntar", sv.map((x) => x.name));
  // ---- PDF comum + zip juntos, e arrastar um zip com arquivo aberto
  await pick("#openBtn", [S + "denso.pdf", S + "zip/stored.zip"]); await idle(); await p.waitForTimeout(500);
  t = await tabs();
  ok(t.length === 3 && t.includes("denso") && t.includes("Orçamento técnico nº 3"), "PDF e zip escolhidos juntos", t);
  await p.evaluate(async () => {
    const f = new File([await (await fetch("/__t/zip/cp850.zip")).blob()], "cp850.zip", { type: "application/x-zip-compressed" });
    const dt = { types: ["Files"], items: [{ kind: "file", type: f.type, getAsFile: () => f }], files: [f] };
    const ev = new Event("drop", { bubbles: true, cancelable: true }); Object.defineProperty(ev, "dataTransfer", { value: dt }); document.body.dispatchEvent(ev);
  });
  await p.waitForTimeout(1500); await idle();
  t = await tabs();
  ok(t.length === 4 && t.some((x) => x.startsWith("Orçamento ação nº1")) && !(await p.isVisible("text=O que fazer com")), "arrastar um zip abre direto em aba (nome antigo com acento)", t);
} catch (e) { console.log("ERRO", e.message.slice(0, 300)); await p.screenshot({ path: S + "99_zip_err.png" }); }
console.log("erros:", errs.slice(0, 5), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
