// 3.40 (só na interna): retorno ligado à ida em mais de um ponto — a circulação volta pela ligação mais perto do aquecimento;
// ao Esfriar com a circulação ligada, a ida e o retorno depois da primeira ligação esfriam (o erro aparece na apresentação).
import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page: p, errs } = await start();
const click = async (x, y) => { const c = await pt(p, 0, x, y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y); await p.waitForTimeout(120); };
const tile = async (name) => { await p.click(`#panel .aq-tile[title='${name}']`); await p.waitForTimeout(120); };
const field = () => p.evaluate(() => { const P = window.__aqPres, an = P.an, F = P.field; return { Tring: P.sim.Tring, Ta: +P.m.par.tAmb, circ: P.sim.circ, cooling: !!P.coolAnim,
  ida: F.edges.map((e) => ({ ring: e.ring, T: Math.round(Math.min(...e.Tw) * 10) / 10, y: Math.round((e.a[1] + e.b[1]) / 2) })), ret: F.ret.map((e) => ({ live: e.live, T: Math.round(e.Tw * 10) / 10 })), short: an.short || null }; });
try {
  ok(await open(p, "areas/planta_texto.pdf"), "abre a planta"); await idle(p);
  await p.evaluate(() => EQP.setTool("agua")); await p.waitForTimeout(300);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Boiler vertical"); await click(1000, 170); await idle(p);
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  await p.click("#panel .seg button >> text=Ida (água quente)");
  await click(1000, 170); await click(1000, 300); await click(872, 300); await click(872, 420); await click(872, 610); await click(852, 610);
  await p.keyboard.press("Enter"); await idle(p);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Ducha"); await click(872, 420); await idle(p); await click(852, 610); await idle(p);
  // retorno da ducha mais longe até o boiler, com a bomba: uma ligação só
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  await p.click("#panel .seg button >> text=Retorno");
  await click(852, 610); await click(892, 622); await click(892, 312); await click(1016, 312); await click(1016, 190); await click(1008, 176);
  await p.keyboard.press("Enter"); await idle(p);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Bomba de circulação"); await click(1016, 240); await idle(p);
  await p.keyboard.press("Escape");
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(400);
  const txt1 = await p.textContent("#panel");
  ok(!/Retorno ligado à ida em/.test(txt1), "com uma ligação só não há aviso");
  // segunda ligação: da Ducha 1 (no meio da ida) até o tronco do retorno
  await p.click("#panel .seg button >> text=Desenhar"); await p.waitForTimeout(200);
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  await p.click("#panel .seg button >> text=Retorno");
  await click(872, 420); await click(892, 420); await p.keyboard.press("Enter"); await idle(p);
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(400);
  const issue = await p.$$eval("#panel .aq-issue", (l) => l.map((x) => x.textContent));
  ok(issue.some((s) => /Retorno ligado à ida em 2 pontos: a circulação volta pela ligação mais perto do boiler/.test(s)), "Dados e resultado avisa das duas ligações", issue);
  await p.click("#panel .aq-pick-b >> text=Ducha 2"); await p.waitForTimeout(250);
  await p.screenshot({ path: S + "t40_dados.png" });
  await p.click("#panel button >> text=Apresentar ao cliente · Ducha 2"); await p.waitForTimeout(900);
  await p.click(".aqp-bar .seg button >> text=Com circulação"); await p.waitForTimeout(500);
  ok(/Retorno ligado à ida em 2 pontos/.test(await p.textContent(".aqp-card")), "o quadro da apresentação explica o erro", (await p.textContent(".aqp-card")).slice(-200));
  let f = await field();
  ok(f.circ && f.short && f.short.count === 2 && f.ida.some((e) => e.ring) && f.ida.some((e) => !e.ring) && f.ret.some((e) => e.live) && f.ret.some((e) => !e.live), "com circulação: parte da ida e do retorno fica fora do anel", f);
  // Esfriar: em 5 s a água parada esfria; o anel (até a primeira ligação) continua quente
  await p.click(".aqp-esfriar"); await p.waitForTimeout(2500);
  await p.screenshot({ path: S + "t40_esfriando.png" });
  await p.waitForTimeout(3600);
  f = await field();
  ok(!f.cooling && f.ida.filter((e) => e.ring).every((e) => Math.abs(e.T - f.Tring) < 0.2) && f.ret.filter((e) => e.live).every((e) => Math.abs(e.T - f.Tring) < 0.2), "depois de esfriar: o anel até a primeira ligação continua quente", f);
  ok(f.ida.filter((e) => !e.ring).length >= 2 && f.ida.filter((e) => !e.ring).every((e) => e.T < f.Ta + 8), "a ida depois da primeira ligação esfriou", f.ida);
  ok(f.ret.filter((e) => !e.live).length >= 2 && f.ret.filter((e) => !e.live).every((e) => e.T < f.Ta + 8), "o retorno depois da primeira ligação esfriou", f.ret);
  const card = await p.textContent(".aqp-card");
  ok(/vai levar \d+ s/.test(card), "a Ducha 2 (depois da primeira ligação) volta a esperar pela água quente, mesmo com circulação", card.slice(0, 160));
  await p.screenshot({ path: S + "t40_frio.png" });
  await p.click(".aqp-pick button >> text=Ducha 1"); await p.waitForTimeout(400);
  ok(/já sai quente/.test(await p.textContent(".aqp-card")), "a Ducha 1 (na primeira ligação) tem água quente na hora");
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const fl = report();
await browser.close();
process.exit(fl ? 1 : 0);
