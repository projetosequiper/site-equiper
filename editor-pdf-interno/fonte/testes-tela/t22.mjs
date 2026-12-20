import { chromium } from "playwright";
import fs from "fs";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const M = 20 * 72 / 25.4, X0 = 60, Y0 = 80, H = 841.8897637795277;
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 500)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden); await p.waitForTimeout(450); };
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
const room = (x, y) => [X0 + x * M, H - (Y0 + 2.2 * M + y * M)];
const scr = async (pt) => p.evaluate(([x, y]) => { const r = EQP.PV[0].el.getBoundingClientRect(), s = EQP.View.S(); return { x: r.left + x * s, y: r.top + y * s }; }, pt);
const click = async (pt, opt) => { const c = await scr(pt); await p.mouse.move(c.x, c.y); await p.waitForTimeout(50); await p.mouse.click(c.x, c.y, opt); await p.waitForTimeout(140); };
const mode = (t) => p.click(`.mode-grid button:has(span:text-is('${t}'))`);
const tables = () => p.evaluate(() => EQP.surveyTables());
const objs = () => p.evaluate(() => EQP.Engine.call("objects", 0).then((o) => o.map((x) => ({ k: x.kind, layer: x.props && x.props.layer, text: x.props && x.props.text }))));
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await pick("#homeOpen", [S + "areas/planta_texto.pdf"]); await idle();
  await p.keyboard.press("m"); await p.waitForTimeout(500);
  ok(await p.isVisible(".mode-grid"), "ferramenta Medir com os 5 modos");
  // 1) área + perímetro + recorte + volume
  await mode("Área");
  for (const pt of [room(6.2, 0), room(13.2, 0), room(13.2, 5.796), room(6.2, 5.796)]) await click(pt);
  await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  await p.click("#panel .seg button:has-text('Recorte')");
  for (const pt of [room(8, 1), room(9, 1), room(9, 2), room(8, 2)]) await click(pt);
  await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  let T = await tables(), A = T.find((t) => t.title === "Áreas");
  ok(A && Math.abs(A.rows[0][1] - 40.572) < 0.02 && Math.abs(A.rows[0][2] - 25.592) < 0.03, "área 40,57 e perímetro 25,59", A && A.rows);
  ok(A && Math.abs(A.rows[1][1] + 1) < 0.01 && Math.abs(A.total[1] - 39.57) < 0.02, "recorte desconta 1,00 m²", A && [A.rows[1], A.total]);
  await p.click("#panel button.link:has-text('Pé-direito padrão')"); await p.fill("#dialogs input", "2,80"); await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  T = await tables(); A = T.find((t) => t.title === "Áreas");
  ok(A && Math.abs(A.total[A.total.length - 1] - 39.57 * 2.8) < 0.1, "volume com pé-direito padrão", A && A.total);
  await p.click("#panel .seg button:has-text('Somar')");
  // 2) distância (clique e arraste)
  await mode("Distância");
  await click(room(6.2, 0)); await click(room(13.2, 0));
  const c1 = await scr(room(0, -2)), c2 = await scr(room(0, 3));
  await p.mouse.move(c1.x, c1.y); await p.mouse.down(); await p.mouse.move(c2.x, c2.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(250);
  T = await tables(); const D = T.find((t) => t.title === "Distâncias");
  ok(D && Math.abs(D.rows[0][1] - 7) < 0.02 && Math.abs(D.rows[1][1] - 5) < 0.05, "distâncias 7,00 e 5,00 (clique e arraste)", D && D.rows);
  // 3) trajeto de água fria desenhado na folha
  await mode("Trajeto");
  await p.selectOption("#panel select >> nth=0", "af");
  await click(room(0, 0)); await click(room(3, 0)); await click(room(3, 2)); await p.keyboard.press("Enter"); await idle();
  await p.selectOption("#panel select >> nth=0", "ele");
  await click(room(0, 1)); await click(room(4, 1)); await p.keyboard.press("Enter"); await idle();
  T = await tables(); const R = T.find((t) => t.title.startsWith("Redes"));
  ok(R && R.rows.length === 2 && Math.abs(R.rows[0][2] - 5) < 0.02 && Math.abs(R.rows[1][2] - 4) < 0.02, "trajetos AF 5,00 e ELE 4,00", R && R.rows);
  let O = await objs();
  ok(O.filter((o) => o.k === "ink" && o.layer === "Hidráulica").length === 1 && O.some((o) => o.k === "text" && o.text === "AF 5,00 m" && o.layer === "Hidráulica"), "linha e comprimento desenhados na camada Hidráulica", O);
  ok(O.some((o) => o.k === "ink" && o.layer === "Elétrica"), "elétrica na camada Elétrica", O);
  await p.fill("#panel input[aria-label='Acréscimo']", "10"); await p.keyboard.press("Tab"); await p.waitForTimeout(250);
  T = await tables(); const R2 = T.find((t) => t.title.startsWith("Redes"));
  ok(R2 && Math.abs(R2.rows[0][3] - 5.5) < 0.02, "acréscimo de 10%", R2 && R2.rows);
  await p.screenshot({ path: S + "d1_trajetos.png" });
  // legenda
  await p.click("#panel button:has-text('Inserir legenda')"); await click(room(15, 8)); await idle();
  O = await objs();
  ok(O.filter((o) => o.k === "text" && /^(Água fria|Elétrica|LEGENDA)/.test(o.text || "")).length === 3, "legenda com título e 2 sistemas", O.filter((o) => o.k === "text").map((o) => o.text));
  // apagar o trajeto da lista apaga a linha da folha
  const before = (await objs()).length;
  await p.click("#panel .mk:has-text('Elétrica') .mk-x"); await idle();
  ok((await objs()).length === before - 2, "tirar o trajeto apaga a linha e o texto", [(await objs()).length, before]);
  // 4) contar
  await mode("Contar");
  await click(room(1, 1)); await click(room(2, 1)); await click(room(3, 1)); await click(room(2, 1));
  await p.click(".cat:has-text('Ralo')"); await click(room(1, 3)); await click(room(2, 3));
  T = await tables(); const C = T.find((t) => t.title === "Contagem");
  ok(C && C.rows[0][0] === "Ponto de água" && C.rows[0][1] === 2 && C.rows[1][1] === 2, "contagem: 2 pontos (um tirado) e 2 ralos", C && C.rows);
  await p.fill("#panel input[aria-label='Texto para contar']", "PD"); await p.keyboard.press("Enter"); await p.waitForTimeout(600);
  T = await tables(); const X = T.find((t) => t.title === "Textos contados");
  ok(X && X.rows[0][1] === 6, "texto “PD” aparece 6 vezes", X && X.rows);
  await p.screenshot({ path: S + "d2_contar.png" });
  // 5) Excel
  const xb = await p.evaluate(async () => Array.from(await EQP.surveyXlsxBytes()));
  fs.writeFileSync(S + "levantamento.xlsx", Buffer.from(xb));
  ok(xb.length > 1000, "planilha gerada", xb.length);
  // 6) relatório
  const html = await p.evaluate(() => EQP.surveyReportHtml());
  fs.writeFileSync(S + "relatorio.html", html);
  ok(/LEVANTAMENTO/.test(html) && /<img src="data:image\/jpeg/.test(html) && /Água fria/.test(html), "relatório com tabelas e a folha marcada", html.length);
  const rp = await ctx.newPage(); await rp.setContent(html); await rp.waitForTimeout(500);
  await rp.pdf({ path: S + "relatorio.pdf", format: "A4" }); await rp.close();
  const copied = await p.evaluate(() => EQP.areasText());
  ok(/ÁREAS/.test(copied) && /REDES/.test(copied) && /CONTAGEM/.test(copied), "copiar leva tudo", copied.slice(0, 200));
} catch (e) { console.log("ERRO", e.message.slice(0, 400)); await p.screenshot({ path: S + "d9_err.png" }); }
console.log("erros:", errs.slice(0, 5), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
