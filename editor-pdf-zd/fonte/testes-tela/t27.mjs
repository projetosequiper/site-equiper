import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const M = 20 * 72 / 25.4, X0 = 60, Y0 = 80, H = 841.8897637795277;
const room = (x, y) => [X0 + x * M, H - (Y0 + 2.2 * M + y * M)];
const oldOf = (p) => [0.97 * p[0] + 25, 0.03 * H + 0.97 * p[1] + 15];
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 120000 }); await p.waitForTimeout(500); };
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
const colors = () => p.evaluate(async () => {
  const pg = EQP.Doc.pages[0], r = await EQP.Engine.call("renderRegion", { page: 0, k: 1, x: 0, y: 0, w: pg.w, h: pg.h });
  let g = 0, red = 0; const px = r.pixels;
  for (let q = 0; q < px.length; q += 4) { const R = px[q], G = px[q + 1], B = px[q + 2]; if (G > R + 40 && G > B + 20) g++; else if (R > G + 60 && R > B + 60) red++; }
  return g + red;
});
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await pick("#homeOpen", [S + "areas/planta_antiga.pdf"]); await idle();
  await pick("#openBtn", [S + "areas/planta_texto.pdf"]); await idle();
  await p.evaluate(() => EQP.setTool("compare")); await p.waitForTimeout(400);
  const tabs = await p.evaluate(() => EQP.Tabs.list.map((t) => t.id));
  let sels = await p.$$("#panel select"); await sels[0].selectOption(String(tabs[1])); sels = await p.$$("#panel select"); await sels[2].selectOption(String(tabs[0]));
  // 1) comparação sem alinhar à mão (o automático não acerta escala): muita diferença falsa
  await p.click("#panel button:has-text('Comparar')"); await idle();
  const before = await colors();
  await p.evaluate((id) => EQP.Tabs.list.length && 0, 0);
  await p.click(".tab.on .tab-x"); await idle();
  await p.locator(".tab", { hasText: "planta_texto" }).click(); await p.waitForTimeout(300);
  await p.evaluate(() => EQP.setTool("compare")); await p.waitForTimeout(300);
  sels = await p.$$("#panel select"); await sels[0].selectOption(String(tabs[1])); sels = await p.$$("#panel select"); await sels[2].selectOption(String(tabs[0]));
  // 2) alinhar à mão com 2 pares de pontos
  await p.click("#panel button:has-text('Alinhar à mão')"); await idle();
  await p.waitForSelector("#aligner"); await p.waitForTimeout(500);
  ok(await p.isVisible("#aligner >> text=Arraste a planta"), "tela de alinhar com instrução");
  await p.screenshot({ path: S + "k1_antes.png" });
  const geo = await p.evaluate(() => { const r = document.querySelector(".al-stage").getBoundingClientRect(), pg = EQP.Doc.pages[0]; const f = Math.min(r.width / pg.w, r.height / pg.h) * 0.96; return { l: r.left + (r.width - pg.w * f) / 2, t: r.top + (r.height - pg.h * f) / 2, f }; });
  const sc = (q) => [geo.l + q[0] * geo.f, geo.t + q[1] * geo.f];
  await p.click("#aligner button:has-text('Marcar pontos')");
  // o vermelho anda depois do 1º par: o 2º ponto é clicado onde ele aparece agora
  const n1 = room(6.2, 0), b1 = [oldOf(n1)[0] - n1[0], oldOf(n1)[1] - n1[1]];
  for (const [k, n] of [room(6.2, 0), room(13.2, 5.796)].entries()) {
    const shown = k === 0 ? oldOf(n) : [oldOf(n)[0] - b1[0], oldOf(n)[1] - b1[1]];
    const a = sc(n), o = sc(shown);
    await p.mouse.click(a[0], a[1]); await p.waitForTimeout(120);
    await p.mouse.click(o[0], o[1]); await p.waitForTimeout(120);
  }
  const sc2 = await p.inputValue("#aligner input[aria-label^='Tamanho']");
  ok(Math.abs(parseFloat(sc2) - 97) < 0.6, "2 pares de pontos acham a escala (97%)", sc2);
  ok(Math.abs(parseFloat(await p.inputValue("#aligner input[aria-label^='Giro']"))) < 0.3, "giro ~0°");
  await p.screenshot({ path: S + "k2_alinhado.png" });
  // ajuste fino com a seta (e volta)
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowLeft");
  await p.click("#aligner button:has-text('Comparar assim')"); await idle();
  ok(!(await p.isVisible("#aligner")), "tela fecha e gera a comparação");
  const after = await colors();
  ok(after < before * 0.35, "com o alinhamento à mão sobra bem menos diferença falsa", { before, after });
  await p.screenshot({ path: S + "k3_resultado.png" });
  // painel lembra o alinhamento
  await p.locator(".tab", { hasText: "planta_texto" }).first().click(); await p.waitForTimeout(300);
  await p.evaluate(() => EQP.setTool("compare")); await p.waitForTimeout(300);
  // 3) arrastar a vermelha move o encaixe
  await p.click("#panel button:has-text('Alinhar à mão')"); await idle(); await p.waitForTimeout(400);
  const info0 = await p.textContent(".al-info");
  const c = sc(room(8, 3)); await p.mouse.move(c[0], c[1]); await p.mouse.down(); await p.mouse.move(c[0] + 40, c[1] + 20, { steps: 5 }); await p.mouse.up();
  ok((await p.textContent(".al-info")) !== info0, "arrastar a planta vermelha muda o deslocamento", [info0, await p.textContent(".al-info")]);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok(!(await p.isVisible("#aligner")), "Esc cancela");
} catch (e) { console.log("ERRO", e.message.slice(0, 400)); await p.screenshot({ path: S + "k9_err.png" }); }
console.log("erros:", errs, `OK: ${pass} passaram, ${fail} falharam`); await b.close();
