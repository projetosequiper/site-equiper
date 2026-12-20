import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { delete window.showOpenFilePicker; window.showOpenFilePicker = undefined; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1])); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden); await p.waitForTimeout(400); };
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click("#homeOpen")]);
  await fc.setFiles([S + "doc_a4.pdf", S + "denso.pdf", S + "prancha_A0.pdf"]);
  await p.waitForFunction(() => document.querySelectorAll(".tab").length === 3, null, { timeout: 30000 }); await idle();
  ok(true, "3 abas");
  ok(await p.evaluate(() => EQP.Doc.name) === "prancha_A0.pdf", "a última aberta fica ativa", await p.evaluate(() => EQP.Doc.name));
  await p.screenshot({ path: S + "80_tabs.png" });
  // aproxima a prancha, volta depois
  await p.evaluate(() => { document.getElementById("zoomIn").click(); document.getElementById("zoomIn").click(); });
  await p.waitForTimeout(300);
  const zA0 = await p.evaluate(() => EQP.View.zoom);
  // vai para a primeira aba e apaga uma palavra
  await p.click(".tab >> nth=0"); await idle();
  ok(await p.evaluate(() => EQP.Doc.name) === "doc_a4.pdf" && await p.evaluate(() => EQP.Doc.count) === 3, "troca para doc_a4");
  ok(await p.evaluate(() => document.querySelectorAll(".pg").length) === 3, "mostra as 3 folhas do doc_a4");
  const n0 = await p.evaluate(() => EQP.Engine.call("words", 0).then((r) => r.words.length));
  await p.evaluate(async () => { const c = await EQP.Engine.call("words", 0); const w = c.words.find((x) => x.t === "Tecnico"); await EQP.Engine.call("erase", { marks: [{ page: 0, kind: "word", quads: [w.q] }] }); });
  await p.evaluate(() => EQP.historyStep && null);
  await p.evaluate(async () => { /* marca como alterado como a interface faria */ const d = EQP.Doc; d.changeId++; });
  await p.click(".tab >> nth=1"); await idle();
  ok(await p.evaluate(() => EQP.Doc.name) === "denso.pdf", "troca para denso");
  ok(await p.evaluate(() => EQP.Engine.call("journal").then((j) => !j.canUndo)), "denso não herdou o desfazer do doc_a4");
  await p.click(".tab >> nth=0"); await idle();
  ok(await p.evaluate(() => EQP.Engine.call("words", 0).then((r) => r.words.length)) === n0 - 1, "doc_a4 manteve a edição");
  ok(await p.evaluate(() => EQP.Engine.call("journal").then((j) => j.canUndo)), "doc_a4 mantém o desfazer");
  ok(await p.evaluate(() => document.querySelector(".tab.on").classList.contains("dirty")), "aba mostra alteração não salva");
  await p.click(".tab >> nth=2"); await idle();
  ok(Math.abs(await p.evaluate(() => EQP.View.zoom) - zA0) < 0.001, "prancha volta com o mesmo zoom", [await p.evaluate(() => EQP.View.zoom), zA0]);
  // abrir de novo um arquivo já aberto só troca de aba
  const [fc2] = await Promise.all([p.waitForEvent("filechooser"), p.click("#openBtn")]);
  await fc2.setFiles([S + "denso.pdf"]); await idle();
  ok(await p.evaluate(() => document.querySelectorAll(".tab").length) === 3 && await p.evaluate(() => EQP.Doc.name) === "denso.pdf", "arquivo repetido não abre aba nova");
  // fechar a aba com alteração pede confirmação
  await p.hover(".tab >> nth=0"); await p.click(".tab >> nth=0 >> .tab-x", { force: true }); await p.waitForTimeout(400);
  ok(await p.isVisible("text=Fechar sem salvar"), "pergunta antes de fechar aba não salva");
  await p.click("#dialogs button:has-text(\"Fechar sem salvar\")"); await idle();
  ok(await p.evaluate(() => document.querySelectorAll(".tab").length) === 2, "aba fechada");
  // fecha o resto
  await p.click(".tab >> nth=0 >> .tab-x", { force: true }); await idle();
  await p.click(".tab >> nth=0 >> .tab-x", { force: true }); await idle();
  ok(await p.evaluate(() => document.body.classList.contains("no-doc")), "sem abas volta para a tela inicial");
} catch (e) { console.log("ERRO", e.message); await p.screenshot({ path: S + "89_err.png" }); }
console.log("erros:", errs.slice(0, 6), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
