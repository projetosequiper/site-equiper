import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
try {
  ok(await open(page, "doc_a4.pdf"), "abre");
  await page.keyboard.press("d");
  ok(await page.evaluate(() => EQP.Tool.id) === "draw", "atalho D");
  // traço em zigue-zague
  const pts = [];
  for (let k = 0; k <= 40; k++) pts.push([90 + k * 6, 470 + Math.sin(k / 3) * 25]);
  let p = await pt(page, 0, pts[0][0], pts[0][1]);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  for (const q of pts) { const c = await pt(page, 0, q[0], q[1]); await page.mouse.move(c.x, c.y); }
  await page.screenshot({ path: S + "50_drawing.png" });
  await page.mouse.up(); await idle(page);
  let objs = await objects(page, 0);
  const ink = objs.find((o) => o.kind === "ink");
  ok(!!ink && ink.strokes[0].length >= 8 && ink.strokes[0].length < 41, "traço salvo e simplificado", ink && ink.strokes[0].length);
  // segundo traço vermelho e grosso, linha reta com Shift
  await page.click(".swatches .sw[title='Vermelho']").catch(() => {});
  await page.click("text=Extra");
  p = await pt(page, 0, 100, 560); const p2 = await pt(page, 0, 400, 600);
  await page.keyboard.down("Shift");
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move((p.x + p2.x) / 2, p.y + 40, { steps: 5 }); await page.mouse.move(p2.x, p2.y, { steps: 5 }); await page.mouse.up();
  await page.keyboard.up("Shift"); await idle(page);
  objs = await objects(page, 0);
  const inks = objs.filter((o) => o.kind === "ink");
  ok(inks.length === 2 && inks[1].strokes[0].length === 2 && inks[1].props.width === 8, "linha reta grossa", inks[1] && [inks[1].strokes[0].length, inks[1].props.width]);
  // selecionar clicando no traço
  await page.keyboard.press("v");
  const mid = inks[1].strokes[0][0], end = inks[1].strokes[0][1];
  p = await pt(page, 0, (mid[0] + end[0]) / 2, (mid[1] + end[1]) / 2);
  await page.mouse.click(p.x, p.y); await page.waitForTimeout(250);
  ok(await page.evaluate(() => EQP.Sel() && EQP.selObj() && EQP.selObj().kind) === "ink", "seleciona o traço");
  await page.screenshot({ path: S + "51_ink_selected.png" });
  // clicar no vazio dentro da caixa do zigue-zague não seleciona
  await page.keyboard.press("Escape");
  p = await pt(page, 0, 150, 520);
  await page.mouse.click(p.x, p.y); await page.waitForTimeout(150);
  ok(!(await page.evaluate(() => EQP.Sel())), "clique fora do traço não seleciona");
  const out = await page.evaluate(async () => (await EQP.buildOutput()).baked);
  ok(out >= 2, "desenhos incorporados ao salvar", out);
} catch (e) { console.log("ERRO:", e.message); }
console.log("erros:", errs.slice(0, 6)); report(); await browser.close();
