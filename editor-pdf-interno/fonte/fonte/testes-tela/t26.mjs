import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x)); } };
const idle = async (pg) => { await pg.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 60000 }); await pg.waitForTimeout(500); };
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await pick("#homeOpen", [S + "doc_a4.pdf"]); await idle(p);
  await pick("#openBtn", [S + "areas/planta_texto.pdf"]); await idle(p);
  // marca algo na planta (fica com alteração não salva) e vai para a folha 1
  await p.evaluate(() => EQP.Engine.call("addObject", 0, { kind: "rect", rect: [100, 100, 200, 160], color: [1, 0, 0], width: 2 }));
  await p.evaluate(() => { EQP.Doc.changeId++; });
  // arrasta a aba da planta para baixo
  const tab = p.locator(".tab", { hasText: "planta_texto" }); const bx = await tab.boundingBox();
  await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down();
  await p.mouse.move(bx.x + bx.width / 2, bx.y + 60, { steps: 5 });
  await p.mouse.move(bx.x + bx.width / 2 + 40, bx.y + 260, { steps: 8 });
  ok(await p.isVisible(".tab-ghost.out >> text=Soltar para abrir em outra janela"), "ao arrastar para baixo, avisa que vai abrir em outra janela");
  await p.screenshot({ path: S + "h1_drag.png" });
  const [w2] = await Promise.all([ctx.waitForEvent("page"), p.mouse.up()]);
  await w2.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await w2.waitForFunction(() => window.EQP && EQP.Doc.open, null, { timeout: 30000 }); await idle(w2);
  const st = await w2.evaluate(() => ({ name: EQP.Doc.name, dirty: EQP.Doc.dirty, tabs: EQP.Tabs.list.length, url: location.search }));
  ok(st.name === "planta_texto.pdf" && st.tabs === 1 && st.dirty, "janela nova abre a planta, com a alteração não salva", st);
  ok(!/janela=/.test(st.url), "endereço limpo na janela nova", st.url);
  const objs = await w2.evaluate(() => EQP.Engine.call("objects", 0).then((o) => o.map((x) => x.kind)));
  ok(objs.includes("rect"), "a marcação foi junto", objs);
  await p.waitForTimeout(800);
  const left = await p.evaluate(() => EQP.Tabs.list.map((t) => (t.id === EQP.Tabs.active ? EQP.Doc.name : t.state.name)));
  ok(left.length === 1 && left[0] === "doc_a4.pdf", "a aba saiu da primeira janela", left);
  // arrastar só para o lado não separa; clique normal continua trocando
  await pick("#openBtn", [S + "areas/planta_texto.pdf"]); await idle(p);
  const t2 = p.locator(".tab", { hasText: "doc_a4" }); const b2 = await t2.boundingBox();
  await p.mouse.move(b2.x + 20, b2.y + 10); await p.mouse.down(); await p.mouse.move(b2.x + 80, b2.y + 12, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400);
  ok(ctx.pages().length === 2 && (await p.evaluate(() => EQP.Tabs.list.length)) === 2, "arrastar de lado não separa");
  await t2.click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => EQP.Doc.name) === "doc_a4.pdf", "clique troca de aba normalmente");
  // botão direito › Abrir em outra janela
  await p.locator(".tab", { hasText: "planta_texto" }).click({ button: "right" }); await p.waitForTimeout(200);
  const [w3] = await Promise.all([ctx.waitForEvent("page"), p.click("text=Abrir em outra janela")]);
  await w3.waitForFunction(() => window.EQP && EQP.Doc.open, null, { timeout: 30000 });
  ok(await w3.evaluate(() => EQP.Doc.name) === "planta_texto.pdf" && !(await w3.evaluate(() => EQP.Doc.dirty)), "menu do botão direito também separa (sem alteração: continua salvo)");
  await w2.screenshot({ path: S + "h2_nova.png" });
} catch (e) { console.log("ERRO", e.message.slice(0, 400)); }
console.log("erros:", errs, `OK: ${pass} passaram, ${fail} falharam`); await b.close();
