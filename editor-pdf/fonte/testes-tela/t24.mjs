import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const M = 20 * 72 / 25.4, X0 = 60, Y0 = 80, H = 841.8897637795277;
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 60000 }); await p.waitForTimeout(500); };
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
const room = (x, y) => [X0 + x * M, H - (Y0 + 2.2 * M + y * M)];
const scr = async (pt) => p.evaluate(([x, y]) => { const r = EQP.PV[0].el.getBoundingClientRect(), s = EQP.View.S(); return { x: r.left + x * s, y: r.top + y * s }; }, pt);
const click = async (pt) => { const c = await scr(pt); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y); await p.waitForTimeout(160); };
const objs = () => p.evaluate(() => EQP.Engine.call("objects", 0).then((o) => o.map((x) => ({ id: x.id, k: x.kind, text: x.props && x.props.text, name: x.props && x.props.name, w: x.bounds[2] - x.bounds[0] }))));
const texts = async () => (await objs()).filter((o) => o.k === "text").map((o) => o.text);
const pumpW = async () => (await objs()).find((o) => o.name === "B-01").w;
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await pick("#homeOpen", [S + "areas/planta_texto.pdf"]); await idle();
  // bomba em escala (1:50)
  await p.keyboard.press("k"); await p.waitForTimeout(300);
  await p.click(".lib-item.eq[title^='Bomba (']"); await p.waitForTimeout(300); await click(room(2, 2)); await idle();
  await p.waitForFunction(() => EQP.Engine.call("objects", 0).then((o) => o.length > 0), null, { timeout: 15000, polling: 300 }).catch(() => {});
  for (let k = 0; k < 20 && !(await objs()).length; k++) await p.waitForTimeout(250);
  const w50 = await pumpW();
  // trajeto AF 3,00 m com o comprimento escrito, legenda e quadro
  await p.keyboard.press("Escape"); await p.keyboard.press("m"); await p.waitForTimeout(300);
  await p.click(".mode-grid button:has(span:text-is('Trajeto'))"); await p.selectOption("#panel select >> nth=0", "af");
  await click(room(0, 0)); await click(room(3, 0)); await p.keyboard.press("Enter"); await idle();
  await p.click(".mode-grid button:has(span:text-is('Distância'))"); await click(room(6.2, 0)); await click(room(13.2, 0));
  await p.click("#panel button:has-text('Inserir legenda')"); await click(room(15, 8)); await idle();
  await p.keyboard.press("m"); await p.waitForTimeout(200);
  await p.click("#panel button:has-text('Inserir na folha')"); await click(room(15, 3)); await idle();
  await p.keyboard.press("m"); await p.waitForTimeout(300);
  let T = await texts();
  ok(T.includes("AF 3,00 m") && T.some((t) => /Água fria \(AF\) — 3,00 m/.test(t)) && T.some((t) => /Distância 1: 7,00 m/.test(t)), "na folha: comprimento, legenda e quadro a 1:50", T);
  // trocar para 1:100: tudo dobra; a bomba fica com metade do tamanho
  await p.selectOption("#panel select >> nth=1", "100").catch(async () => { await p.selectOption("#panel select", "100"); }); await idle();
  T = await texts();
  ok(T.includes("AF 6,00 m") && T.some((t) => /— 6,00 m/.test(t)) && T.some((t) => /Distância 1: 14,00 m/.test(t) && /Água fria: 6,00 m/.test(t)), "trocar a escala atualiza textos da folha", T);
  const w100 = await pumpW();
  ok(Math.abs(w100 - w50 / 2) < 0.6, "bomba redimensionada para a nova escala", [w50, w100]);
  // editar o quadro à mão: não pode ser sobrescrito
  const board = (await objs()).find((o) => o.k === "text" && /Distância 1/.test(o.text || ""));
  await p.evaluate((id) => EQP.Engine.call("updateObject", 0, id, { text: "QUADRO EDITADO" }), board.id);
  // calibrar na parede de 7,00 m da sala → volta a 1:50
  await p.click("#panel button:has-text('Calibrar')"); await p.waitForTimeout(200);
  await click(room(6.2, 0)); await click(room(13.2, 0));
  await p.fill("#dialogs input", "7,00"); await p.keyboard.press("Enter"); await idle();
  T = await texts();
  ok(T.includes("AF 3,00 m") && T.some((t) => /— 3,00 m/.test(t)), "calibrar atualiza trajeto e legenda", T);
  ok(T.includes("QUADRO EDITADO"), "quadro editado à mão fica como está", T);
  const wc = await pumpW();
  ok(Math.abs(wc - w50) < 0.6, "bomba volta ao tamanho de 1:50", [w50, wc]);
  const toast = await p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" | "));
  ok(/recalculad/.test(toast) && /atualizad/.test(toast) && /redimensionad/.test(toast) && /à mão/.test(toast), "aviso diz o que foi ajustado", toast);
  const tb = await p.evaluate(() => EQP.surveyTables());
  ok(Math.abs(tb.find((t) => t.title === "Distâncias").rows[0][1] - 7) < 0.02, "lista recalculada", tb);
} catch (e) { console.log("ERRO", e.message.slice(0, 500)); await p.screenshot({ path: S + "f9_err.png" }); }
console.log("erros:", errs.slice(0, 5), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
