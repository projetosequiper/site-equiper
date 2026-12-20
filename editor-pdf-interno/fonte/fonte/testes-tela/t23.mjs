import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const M = 20 * 72 / 25.4, X0 = 60, Y0 = 80, H = 841.8897637795277;
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 500)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 120000 }); await p.waitForTimeout(500); };
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
const room = (x, y) => [X0 + x * M, H - (Y0 + 2.2 * M + y * M)];
const scr = async (pt) => p.evaluate(([x, y]) => { const r = EQP.PV[EQP.View.page].el.getBoundingClientRect(), s = EQP.View.S(); return { x: r.left + x * s, y: r.top + y * s }; }, pt);
const click = async (pt) => { const c = await scr(pt); await p.mouse.move(c.x, c.y); await p.waitForTimeout(80); await p.mouse.click(c.x, c.y); await p.waitForTimeout(200); };
const objs = () => p.evaluate(() => EQP.Engine.call("objects", 0).then((o) => o.map((x) => ({ k: x.kind, layer: x.props && x.props.layer, name: x.props && x.props.name, text: x.props && x.props.text, w: x.bounds[2] - x.bounds[0] }))));
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await pick("#homeOpen", [S + "areas/planta_texto.pdf"]); await idle();
  // 1) equipamentos em escala
  await p.keyboard.press("k"); await p.waitForTimeout(400);
  ok(await p.isVisible("#panel >> text=Equipamentos (em escala)"), "seção de equipamentos nos carimbos");
  await p.click(".lib-item.eq[title^='Bomba (']"); await p.waitForTimeout(200);
  await click(room(2, 2)); await idle();
  await click(room(4, 2)); await idle();
  let O = await objs();
  const pumps = O.filter((o) => o.k === "image");
  ok(pumps.length === 2 && pumps[0].name === "B-01" && pumps[1].name === "B-02" && pumps[0].layer === "Hidráulica", "bombas B-01 e B-02 na camada Hidráulica", pumps);
  const expW = (0.45 / (25.4 / 72 * 50 / 1000)) * 108 / 100;
  ok(pumps.length && Math.abs(pumps[0].w - expW) < 1.5, "bomba em escala (0,45 m a 1:50)", [pumps[0] && pumps[0].w, expW]);
  await p.screenshot({ path: S + "e1_equip.png" });
  // 2) nuvem de revisão numerada
  await p.keyboard.press("Escape"); await p.keyboard.press("c"); await p.waitForTimeout(300);
  await p.click("#panel label:has-text('Numerar a nuvem')"); await p.waitForTimeout(200);
  await p.fill("#panel input[aria-label='Descrição da revisão']", "Bomba de recalque incluída");
  const a = await scr(room(1, 1)), z = await scr(room(5, 3));
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(z.x, z.y, { steps: 6 }); await p.mouse.up(); await idle();
  O = await objs();
  ok(O.some((o) => o.k === "cloud" && o.layer === "Revisões") && O.some((o) => o.k === "image" && o.name === "Revisão 1"), "nuvem com triângulo da revisão 1", O.map((o) => o.k + ":" + (o.name || "")));
  await p.click("#panel button:has-text('Inserir tabela de revisões')"); await click(room(15, 1)); await idle();
  O = await objs();
  ok(O.some((o) => o.k === "text" && /TABELA DE REVISÕES/.test(o.text) && /Bomba de recalque incluída/.test(o.text)), "tabela de revisões com a descrição", O.filter((o) => o.k === "text").map((o) => o.text));
  await p.screenshot({ path: S + "e2_rev.png" });
  // 3) camadas: esconder Hidráulica
  await p.keyboard.press("Escape");
  await p.click("#lgLayers"); await p.waitForTimeout(600);
  await p.click(".layer-row:has-text('Hidráulica') .lay-eye input"); await p.waitForTimeout(200);
  await p.click("#dialogs button:has-text('Fechar')"); await p.waitForTimeout(200);
  const hiddenN = await p.evaluate(() => [...EQP.PV[0].objs.values()].filter((o) => o.canvas.hidden).length);
  ok(hiddenN === 2, "as 2 bombas somem da tela", hiddenN);
  ok(/oculta/.test(await p.textContent("#lgLayers")), "barra de baixo avisa camada oculta", await p.textContent("#lgLayers"));
  const outP = p.evaluate(() => EQP.buildOutput().then((o) => o && { dropped: o.dropped, n: o.bytes.length }));
  await p.waitForSelector("#dialogs >> text=Camadas escondidas"); await p.click("#dialogs button:has-text('Salvar sem as escondidas')");
  const out = await outP;
  ok(out && out.dropped === 2, "salvar sem as escondidas tira as 2 bombas", out);
  await p.evaluate(() => { EQP.Layers.hidden.clear(); EQP.layersApply(); });
  // 4) comparar: a versão "nova" é esta, com bombas e nuvem; a antiga é o original
  const bytes = await p.evaluate(async () => { const o = await EQP.Engine.call("exportDoc", { flatten: true }); return Array.from(o.bytes); });
  await p.evaluate((arr) => EQP.openPdfBytes(new Uint8Array(arr), "planta_rev1.pdf", null), bytes); await idle();
  await p.evaluate(() => EQP.setTool("compare")); await p.waitForTimeout(400);
  ok(await p.isVisible("#panel >> text=Versão antiga"), "painel Comparar");
  const sels = await p.$$("#panel select");
  const tabs = await p.evaluate(() => EQP.Tabs.list.map((t) => t.id));
  await sels[0].selectOption(String(tabs[1])); await (await p.$$("#panel select"))[1].selectOption(String(tabs[0]));
  await p.click("#panel button:has-text('Comparar')"); await idle();
  ok(await p.evaluate(() => EQP.Tabs.list.length) === 3 && /^Comparação/.test(await p.evaluate(() => EQP.Doc.name)), "comparação abre numa aba nova", await p.evaluate(() => EQP.Doc.name));
  const col = await p.evaluate(async () => {
    const pg = EQP.Doc.pages[0], k = 1;
    const r = await EQP.Engine.call("renderRegion", { page: 0, k, x: 0, y: 0, w: pg.w * k, h: pg.h * k });
    let g = 0, red = 0, gray = 0; const px = r.pixels;
    for (let q = 0; q < px.length; q += 4) { const R = px[q], G = px[q + 1], B = px[q + 2]; if (G > R + 40 && G > B + 20) g++; else if (R > G + 60 && R > B + 60) red++; else if (R < 200 && Math.abs(R - G) < 12 && Math.abs(G - B) < 12) gray++; }
    return { g, red, gray };
  });
  ok(col.g > 200 && col.gray > 200, "verde no que entrou e cinza no que ficou igual", col);
  await p.screenshot({ path: S + "e3_cmp.png" });
  // 5) lupa
  await p.keyboard.press("Escape"); await p.keyboard.press("z"); await p.waitForTimeout(200);
  const c = await scr(room(6, 2)); await p.mouse.move(c.x, c.y); await p.mouse.move(c.x + 5, c.y + 5); await p.waitForTimeout(900);
  const lp = await p.evaluate(() => { const l = document.getElementById("loupe"); if (!l || l.hidden) return null; const cv = l.querySelector("canvas"), d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; let dark = 0; for (let q = 0; q < d.length; q += 4) if (d[q] < 200) dark++; return { w: cv.width, dark }; });
  ok(lp && lp.w > 100 && lp.dark > 50, "lupa mostra a folha ampliada", lp);
  await p.screenshot({ path: S + "e4_lupa.png" });
  await p.keyboard.press("z"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.getElementById("loupe").hidden), "Z desliga a lupa");
} catch (e) { console.log("ERRO", e.message.slice(0, 500)); await p.screenshot({ path: S + "e9_err.png" }); }
console.log("erros:", errs.slice(0, 5), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
