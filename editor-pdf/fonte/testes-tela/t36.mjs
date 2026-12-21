// 3.35: (1) Editar: dividir um tubo num ponto e mudar a bitola de uma parte; (2) apresentação: a etiqueta "água quente chegando"
// acompanha a água quente que chega primeiro na ducha (ao trocar de ducha, sai de onde a água quente parou, não do aquecedor).
import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
const p = page;
const aq = async () => (await objects(p, 0)).find((o) => o.kind === "aq");
const at = async (x, y) => pt(p, 0, x, y);
const click = async (x, y) => { const c = await at(x, y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y); await p.waitForTimeout(120); };
const tile = async (name) => { await p.click(`#panel .aq-tile[title='${name}']`); await p.waitForTimeout(120); };
const pipes = async () => (await aq()).props.m.pipes.filter((x) => x.role !== "ban").map((x) => ({ id: x.id, d: x.d, a: x.pts[0], b: x.pts[x.pts.length - 1], n: x.pts.length }));
const near = (q, x, y) => Math.abs(q[0] - x) < 1.5 && Math.abs(q[1] - y) < 1.5;
try {
  ok(await open(p, "areas/planta_texto.pdf"), "abre a planta");
  await idle(p);
  await p.evaluate(() => EQP.setTool("agua")); await p.waitForTimeout(300);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Aquecedor a gás"); await click(1000, 170); await idle(p);
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  await p.click("#panel .seg button >> text=Ida (água quente)");
  await click(1000, 170); await click(1000, 300); await click(872, 300); await click(872, 610); await click(852, 610);
  await p.keyboard.press("Enter"); await idle(p);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Ducha"); await click(936, 300); await idle(p); await click(852, 610); await idle(p);
  let ps = await pipes();
  ok(ps.length === 1 && ps[0].d === 28, "um tubo só, de 28");
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  await p.click("#panel .aq-pick-b >> text=Ducha 2"); await p.waitForTimeout(250);
  const tBefore = parseInt(await p.textContent("#panel .aq-card .aq-mtx td"));

  // ---- (1) dividir o tubo e mudar a bitola de uma parte
  await p.click("#panel .seg button >> text=Desenhar"); await p.waitForTimeout(200);
  await p.click("#panel button.plan-mode >> text=Editar"); await p.waitForTimeout(150);
  ok(/dois cliques/.test(await p.textContent("#panel")), "Editar explica os dois cliques para dividir");
  await click(872, 520); await p.waitForTimeout(200);
  ok(await p.isVisible("#panel button >> text=Dividir o tubo num ponto"), "tubo escolhido: botão Dividir o tubo num ponto");
  await p.click("#panel button >> text=Dividir o tubo num ponto"); await p.waitForTimeout(150);
  ok(await p.isVisible("#panel button >> text=Clique no tubo onde dividir…"), "o botão fica ligado, esperando o clique");
  const c1 = await at(874, 452); await p.mouse.move(c1.x, c1.y); await p.waitForTimeout(200);
  ok(await p.evaluate(() => [...document.querySelectorAll("svg text")].some((n) => /dividir aqui/.test(n.textContent))), "passando o mouse, mostra “dividir aqui” em cima do tubo");
  await p.screenshot({ path: S + "t36_dividir.png" });
  await p.mouse.click(c1.x, c1.y); await idle(p); await p.waitForTimeout(300);
  ps = await pipes();
  const A1 = ps.find((x) => near(x.a, 1000, 170)), B1 = ps.find((x) => near(x.b, 852, 610));
  ok(ps.length === 2 && A1 && B1 && Math.abs(A1.b[0] - 872) < 0.5 && Math.abs(A1.b[1] - 452) < 1 && near(B1.a, A1.b[0], A1.b[1]), "dividiu em dois trechos no ponto clicado, em cima do tubo", ps);
  ok(/Tubo de água quente/.test(await p.textContent("#panel")) && (await p.$$("#panel .mklist .mk")).length === 2 && await p.evaluate(() => document.querySelectorAll("#panel .mklist .mk.on").length === 1), "o trecho de depois do ponto fica escolhido; a lista mostra dois trechos");
  // troca a bitola só do trecho escolhido (o de depois do ponto)
  await p.click("#panel .aq-bit button >> text=22"); await idle(p); await p.waitForTimeout(300);
  ps = await pipes();
  ok(ps.find((x) => near(x.a, 1000, 170)).d === 28 && ps.find((x) => near(x.b, 852, 610)).d === 22, "bitola 22 só no trecho de depois do ponto", ps.map((x) => x.d));
  // continua no modo dividir: outro ponto; depois Esc sai
  ok(await p.isVisible("#panel button >> text=Clique no tubo onde dividir…"), "continua pronto para dividir em outro ponto");
  await click(872, 540); await idle(p); await p.waitForTimeout(300);
  ps = await pipes();
  ok(ps.length === 3 && ps.filter((x) => x.d === 22).length === 2, "segundo ponto: três trechos", ps.map((x) => [x.d, x.a, x.b]));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok(await p.isVisible("#panel button >> text=Dividir o tubo num ponto"), "Esc sai do modo dividir (o tubo continua escolhido)");
  // dois cliques dividem direto; na ponta não divide
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  const c2 = await at(960, 300); await p.mouse.move(c2.x, c2.y); await p.waitForTimeout(80); await p.mouse.dblclick(c2.x, c2.y); await idle(p); await p.waitForTimeout(400);
  ps = await pipes();
  ok(ps.length === 4 && ps.some((x) => near(x.b, 960, 300)) && ps.some((x) => near(x.a, 960, 300)), "dois cliques no tubo dividem naquele ponto", ps.map((x) => [x.a, x.b]));
  const c3 = await at(852, 610); await p.mouse.dblclick(c3.x + 1, c3.y); await idle(p); await p.waitForTimeout(300);
  ok((await pipes()).length === 4, "dois cliques na ponta (em cima da ducha) não dividem");
  // dividir em cima de um ponto de uso encaixa nele
  await click(936, 300); await p.waitForTimeout(100);
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  await p.screenshot({ path: S + "t36_dividido.png" });
  // a rede continua ligada e a espera muda com a bitola menor
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  await p.click("#panel .aq-pick-b >> text=Ducha 2"); await p.waitForTimeout(250);
  const tAfter = parseInt(await p.textContent("#panel .aq-card .aq-mtx td"));
  ok(tAfter > 0 && tAfter < tBefore, "com 22 numa parte, a água quente chega antes na Ducha 2", [tBefore, tAfter]);
  // Desfazer volta a divisão
  await p.keyboard.press("Control+z"); await idle(p); await p.waitForTimeout(250);
  ok((await pipes()).length === 3, "Desfazer junta de novo (um passo por divisão)");
  await p.keyboard.press("Control+y"); await idle(p); await p.waitForTimeout(250);

  // ---- (2) apresentação: a etiqueta acompanha a água quente que chega primeiro
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  await p.click("#panel .aq-pick-b >> text=Ducha 1"); await p.waitForTimeout(250);
  await p.click("#panel button >> text=Apresentar ao cliente · Ducha 1"); await p.waitForTimeout(900);
  await p.click(".aqp-speed button >> text=5×");
  await p.click(".aqp-play"); await p.waitForTimeout(700);
  let f = await p.evaluate(() => window.__aqPres.frontAt);
  ok(f == null || f[0] > 990, "Ducha 1, tubo frio: enquanto o aquecedor acende não há água quente; depois ela sai do aquecedor", f);
  await p.waitForTimeout(5500);
  ok(/água quente chegou em/.test(await p.textContent(".aqp-card")), "água quente chegou na Ducha 1");
  // troca para a Ducha 2 (a do fim): o tronco até a Ducha 1 está quente
  await p.click(".aqp-pick button >> text=Ducha 2"); await p.waitForTimeout(400);
  await p.click(".aqp-speed button >> text=1×");
  await p.click(".aqp-play"); await p.waitForTimeout(450);
  f = await p.evaluate(() => window.__aqPres.frontAt);
  ok(f && f[0] < 940 && f[1] >= 299, "Ducha 2: a etiqueta sai de onde a água quente parou (depois da Ducha 1), não do aquecedor", f);
  await p.screenshot({ path: S + "t36_frente.png" });
  const f1 = f; await p.waitForTimeout(900);
  f = await p.evaluate(() => window.__aqPres.frontAt);
  ok(f && (f[0] < f1[0] - 2 || f[1] > f1[1] + 2), "e anda com a água quente em direção à ducha", [f1, f]);
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const f = report();
await browser.close();
process.exit(f ? 1 : 0);
