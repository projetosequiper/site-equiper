// Água quente: equipamentos, tubos com bitola por trecho, retorno com bomba, dados, resultado e apresentação.
import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
const p = page;
const aq = async () => (await objects(p, 0)).find((o) => o.kind === "aq");
const click = async (x, y) => { const c = await pt(p, 0, x, y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y); await p.waitForTimeout(120); };
const tile = async (name) => { await p.click(`#panel .aq-tile[title='${name}']`); await p.waitForTimeout(120); };
try {
  ok(await open(p, "areas/planta_texto.pdf"), "abre a planta (1:50 escrita na folha)");
  await idle(p);
  await p.evaluate(() => EQP.setTool("agua")); await p.waitForTimeout(300);
  ok(await p.isVisible("#panel >> text=Dados e resultado"), "painel com as abas Desenhar e Dados");
  ok((await p.inputValue("#panel select[aria-label='Escala da folha']")) === "50" && (await p.textContent("#panel")).includes("lida da folha"), "escala 1:50 lida da folha");
  // 1) equipamentos
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Boiler vertical");
  await p.selectOption("#panel select[aria-label='Volume do boiler']", "300"); await p.waitForTimeout(150);
  await click(1000, 170); await idle(p); await p.waitForTimeout(200);
  ok(await p.isVisible(".aq-fb"), "botões de girar aparecem logo depois de colocar");
  await p.click(".aq-fb button[title^='Girar 90° para a direita']"); await idle(p); await p.waitForTimeout(200);
  let o = await aq();
  ok(o.props.m.eq[0].rot === 90 && o.props.m.eq[0].vol === 300, "boiler 300 L (linha Solis) girado 90°", o.props.m.eq[0]);
  await p.screenshot({ path: S + "aq0_girar.png" });
  await tile("Aquecedor a gás");
  await p.click("#panel .seg button:has-text('Grande 40/43 L')"); await p.waitForTimeout(150);
  await click(1064, 170); await idle(p);
  o = await aq();
  const aqc = o.props.m.eq.find((e) => e.type === "aquecedor");
  ok(o && o.props.m.eq.length === 2 && o.props.m.eq[0].type === "boilerV" && o.props.layer === "Água quente", "boiler e aquecedor gravados (camada Água quente)", o && o.props.m.eq);
  ok(aqc.model === "grande" && aqc.rot === 90, "aquecedor grande, já no mesmo giro do anterior", aqc);
  await p.keyboard.press("Shift+R"); await idle(p);
  o = await aq();
  ok(o.props.m.eq.find((e) => e.type === "aquecedor").rot === 0, "Shift+R gira o que acabou de colocar", o.props.m.eq.map((e) => e.rot));
  // 2) tubo de ida: 28 até o lavatório, 22 até a ducha (troca a bitola no meio)
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  await p.click("#panel .seg button >> text=Ida (água quente)");
  await p.click("#panel .aq-bit button >> text=28"); await p.waitForTimeout(100);
  await click(1000, 170); await click(1000, 300); await click(872, 300); await click(872, 420);
  await p.click("#panel .aq-bit button >> text=22"); await p.waitForTimeout(150);
  ok(await p.isVisible("#panel >> text=troque antes do próximo clique"), "aviso da bitola durante o desenho");
  await click(872, 610); await click(852, 610);
  await p.screenshot({ path: S + "aq1_desenhando.png" });
  await p.keyboard.press("Enter"); await idle(p);
  o = await aq();
  const ida = o.props.m.pipes.filter((x) => x.role === "ida");
  ok(ida.length === 2 && ida[0].d === 28 && ida[1].d === 22 && ida[0].pts.length === 4 && ida[1].pts.length === 3, "dois trechos: 28 (4 pontos) e 22 (3 pontos)", ida.map((x) => [x.d, x.pts.length]));
  ok(Math.hypot(ida[0].pts[0][0] - 1000, ida[0].pts[0][1] - 170) < 0.01, "tubo começa no centro do boiler (encaixe)", ida[0].pts[0]);
  ok(JSON.stringify(ida[0].pts[3]) === JSON.stringify(ida[1].pts[0]), "os dois trechos ligados no mesmo ponto", [ida[0].pts[3], ida[1].pts[0]]);
  // 3) ducha e lavatório em cima do tubo
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Ducha"); await click(852, 610); await idle(p);
  await tile("Lavatório"); await click(872, 420); await idle(p);
  // sem retorno: o quadro diz o que falta para a circulação
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  const na = await p.$$eval("#panel .aq-mtx td.na", (n) => n.map((x) => x.textContent));
  ok(na.length >= 1 && /retorno/.test(na[0]), "sem retorno: o quadro explica o que falta para a circulação", na);
  await p.click("#panel .seg button >> text=Desenhar"); await p.waitForTimeout(200);
  // 4) retorno e bomba
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  await p.click("#panel .seg button >> text=Retorno"); await p.waitForTimeout(100);
  await click(852, 610); await click(892, 622); await click(892, 312); await click(1016, 312); await click(1016, 190); await click(1004, 174);
  await p.keyboard.press("Enter"); await idle(p);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Bomba de circulação"); await click(1016, 250); await idle(p);
  o = await aq();
  ok(o.props.m.pipes.filter((x) => x.role === "ret").length === 1 && o.props.m.eq.length === 5, "retorno e bomba gravados", o.props.m.eq.map((e) => e.type));
  await p.screenshot({ path: S + "aq2_circuito.png" });
  for (let k = 0; k < 4; k++) { await p.click("#zoomIn"); await p.waitForTimeout(150); }
  await p.evaluate(() => { const v = document.getElementById("viewer"), r = EQP.PV[0].el.getBoundingClientRect(), vr = v.getBoundingClientRect(), S = EQP.View.S(); v.scrollLeft += r.left + 950 * S - (vr.left + vr.width / 2); v.scrollTop += r.top + 400 * S - (vr.top + vr.height / 2); });
  await p.waitForTimeout(900);
  await p.screenshot({ path: S + "aq2b_zoom.png" });
  for (let k = 0; k < 4; k++) { await p.click("#zoomOut"); await p.waitForTimeout(150); }
  ok(await p.isVisible("#panel >> text=Espera pela água quente"), "resumo da espera aparece no Desenhar");
  const issues = await p.$$eval("#panel .aq-issue", (n) => n.map((x) => x.textContent));
  ok(issues.length === 0, "circuito completo, sem avisos", issues);
  // 5) dados e resultado
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  ok(await p.isVisible("#panel .aq-mtx"), "quadro com os quatro casos");
  const cells = await p.$$eval("#panel .aq-card .aq-mtx td", (n) => n.map((x) => x.textContent));
  ok(cells.length >= 4 && /s$/.test(cells[0]) && !/menos/.test(cells[0]), "tempos sem circulação em segundos", cells);
  await p.screenshot({ path: S + "aq3_dados.png" });
  const t0 = cells[0];
  await p.fill("#panel input[aria-label='Andares acima']", "12"); await p.press("#panel input[aria-label='Andares acima']", "Enter"); await idle(p);
  const cells2 = await p.$$eval("#panel .aq-card .aq-mtx td", (n) => n.map((x) => x.textContent));
  ok(parseInt(cells2[0]) < parseInt(t0), "mais andares acima, mais pressão: chega antes", [t0, cells2[0]]);
  o = await aq();
  ok(o.props.m.par.floors === 12, "dado gravado no PDF", o.props.m.par);
  // 6) editar: trocar a bitola de um trecho e desfazer
  await p.click("#panel .seg button >> text=Desenhar"); await p.waitForTimeout(200);
  await p.click("#panel button.plan-mode >> text=Editar"); await p.waitForTimeout(150);
  await click(872, 520);
  ok(await p.isVisible("#panel >> text=Tubo de água quente (ida)"), "clicar no tubo escolhe o trecho");
  await p.click("#panel .aq-bit button >> text=15"); await idle(p);
  o = await aq();
  ok(o.props.m.pipes.find((x) => x.role === "ida" && x.pts.length === 3).d === 15, "bitola trocada para 15");
  await p.keyboard.press("Control+z"); await idle(p);
  o = await aq();
  ok(o.props.m.pipes.find((x) => x.role === "ida" && x.pts.length === 3).d === 22, "Ctrl+Z volta para 22");
  // arrastar o boiler leva a ponta dos tubos junto
  const b0 = await pt(p, 0, 1000, 170);
  await p.mouse.move(b0.x, b0.y); await p.mouse.down(); await p.mouse.move(b0.x - 20, b0.y - 10, { steps: 5 }); await p.mouse.up(); await idle(p);
  o = await aq();
  const bl = o.props.m.eq.find((e) => e.type === "boilerV"), p1 = o.props.m.pipes.find((x) => x.d === 28);
  ok(bl.p[0] < 990 && Math.hypot(p1.pts[0][0] - bl.p[0], p1.pts[0][1] - bl.p[1]) < 0.01, "arrastar o boiler: o tubo vai junto", [bl.p, p1.pts[0]]);
  await p.keyboard.press("Control+z"); await idle(p);
  // 7) apresentação
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(250);
  await p.click("#panel button >> text=Apresentar ao cliente"); await p.waitForTimeout(900);
  ok(await p.evaluate(() => document.body.classList.contains("aq-pres")), "apresentação em tela cheia");
  ok(await p.evaluate(() => { const c = document.querySelector(".aq-pres-cv"); return !!c && c.width > 100 && c.height > 100; }), "canvas da animação por cima da folha");
  ok((await p.textContent(".aqp-card")).includes("Chuveiro fechado"), "quadro: chuveiro fechado");
  await p.screenshot({ path: S + "aq4_apres_fechado.png" });
  await p.click(".aqp-speed button >> text=5×");
  await p.click(".aqp-play"); await p.waitForTimeout(1500);
  ok((await p.textContent(".aqp-card")).includes("Chuveiro aberto há"), "abriu o chuveiro: cronômetro andando", await p.textContent(".aqp-card"));
  await p.click(".aqp-play"); await p.waitForTimeout(200);
  await p.screenshot({ path: S + "aq5_apres_aberto.png" });
  await p.click(".aqp-play"); await p.waitForTimeout(6000);
  ok(/água quente chegou em/.test(await p.textContent(".aqp-card")), "água quente chegou", await p.textContent(".aqp-card"));
  await p.screenshot({ path: S + "aq6_apres_chegou.png" });
  await p.click(".aqp-bar .seg button >> text=Com circulação"); await p.waitForTimeout(400);
  ok((await p.textContent(".aqp-card")).includes("Com circulação"), "com circulação: comparação no quadro");
  await p.screenshot({ path: S + "aq7_apres_circ.png" });
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => !document.body.classList.contains("aq-pres") && !document.querySelector(".aq-pres-cv") && !document.querySelector(".aqp-card")), "Esc sai da apresentação");
  ok((await aq()).props.m.eq.length === 5, "apresentar não muda o PDF");
  // 8) calibrar a escala numa medida conhecida
  await p.click("#panel .seg button >> text=Desenhar"); await p.waitForTimeout(200);
  const L0 = (await aq()).props.m.pipes.find((x) => x.d === 28);
  await p.click("#panel button:has-text('Calibrar com uma medida')"); await p.waitForTimeout(200);
  await click(1000, 170); await click(1000, 300);
  await p.fill("#dialogs input", "2,60"); await p.keyboard.press("Enter"); await idle(p); await p.waitForTimeout(300);
  o = await aq();
  const dpt = Math.hypot(L0.pts[1][0] - L0.pts[0][0], L0.pts[1][1] - L0.pts[0][1]);
  ok(Math.abs(o.props.m.mpp / (2.6 / dpt) - 1) < 0.005 && /calibrada/.test(o.props.m.scale.src), "calibrar: escala do circuito refeita", [o.props.m.mpp, 2.6 / dpt, o.props.m.scale]);
  ok(/calibrada \(≈ 1:\d+\)/.test(await p.textContent("#panel")), "painel mostra a escala calibrada");
  const bl2 = o.props.m.eq.find((e) => e.type === "boilerV");
  ok(bl2 && bl2.vol === 300, "o boiler continua 300 L (o desenho dele segue a escala calibrada)");
  // a calibração é a mesma do Medir
  await p.evaluate(() => EQP.setTool("areas")); await p.waitForTimeout(300);
  await p.click("#panel button:has-text('Distância')"); await p.waitForTimeout(300);
  const medTxt = await p.evaluate(() => [...document.querySelectorAll("#panel select option")].map((x) => x.textContent).join("|") + " || " + document.getElementById("panel").innerText.slice(0, 400));
  ok(/Calibrada ≈ 1:|calibrada \(≈ 1:/.test(medTxt), "o Medir passa a usar a mesma calibração", medTxt);
  // e o contrário: escolher a escala no Medir refaz o circuito
  const medSel = await p.$$eval("#panel select", (n) => n.map((x) => [...x.options].map((o) => o.value)));
  await p.selectOption("#panel .sec select >> nth=0", "100").catch(async () => { await p.selectOption("#panel select >> nth=0", "100"); });
  await idle(p); await p.waitForTimeout(400);
  ok(Math.abs((await aq()).props.m.mpp - 25.4 / 72 * 100 / 1000) < 1e-9, "escala 1:100 no Medir: o circuito acompanha", [(await aq()).props.m.mpp, medSel]);
  await p.evaluate(() => EQP.setTool("agua")); await p.waitForTimeout(300);
  await p.selectOption("#panel select[aria-label='Escala da folha']", "50"); await idle(p); await p.waitForTimeout(300);
  ok(Math.abs((await aq()).props.m.mpp - 25.4 / 72 * 50 / 1000) < 1e-9, "voltar a 1:50 pela Água quente", (await aq()).props.m.mpp);
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const f = report();
await browser.close();
process.exit(f ? 1 : 0);
