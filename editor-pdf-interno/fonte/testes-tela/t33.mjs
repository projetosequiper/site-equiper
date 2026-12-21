// 3.33: duchas numeradas (Ducha 1, 2, 3), escolher qual testar em Dados e resultado e na apresentação, e o botão Esfriar a água no tubo.
import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
const p = page;
const aq = async () => (await objects(p, 0)).find((o) => o.kind === "aq");
const click = async (x, y) => { const c = await pt(p, 0, x, y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y); await p.waitForTimeout(120); };
const tile = async (name) => { await p.click(`#panel .aq-tile[title='${name}']`); await p.waitForTimeout(120); };
const duchas = async () => (await aq()).props.m.eq.filter((e) => e.type === "ducha").map((e) => e.n);
const cardTemp = () => p.evaluate(() => { const r = [...document.querySelectorAll(".aqp-card .aqp-r")].find((x) => /Água na ducha/.test(x.textContent)); return r ? parseInt(r.querySelector("b").textContent) : null; });
try {
  ok(await open(p, "areas/planta_texto.pdf"), "abre a planta");
  await idle(p);
  await p.evaluate(() => EQP.setTool("agua")); await p.waitForTimeout(300);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Boiler vertical"); await click(1000, 170); await idle(p);
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  await p.click("#panel .seg button >> text=Ida (água quente)");
  await click(1000, 170); await click(1000, 300); await click(872, 300); await click(872, 610); await click(852, 610);
  await p.keyboard.press("Enter"); await idle(p);
  // três duchas: a primeira já entra como Ducha 1
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Ducha");
  const c1 = await pt(p, 0, 936, 300); await p.mouse.move(c1.x, c1.y); await p.waitForTimeout(200);
  await click(936, 300); await idle(p);
  await click(872, 420); await idle(p);
  await click(852, 610); await idle(p);
  ok(JSON.stringify(await duchas()) === "[1,2,3]", "duchas entram numeradas 1, 2, 3", await duchas());
  await p.screenshot({ path: S + "t33_duchas.png" });
  // Dados e resultado: escolher a ducha do teste
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  const pick = await p.$$eval("#panel .aq-pick .aq-pick-b", (n) => n.map((x) => x.textContent));
  ok(pick.join(",") === "Ducha 1,Ducha 2,Ducha 3", "botões Testar: Ducha 1, Ducha 2, Ducha 3", pick);
  ok((await p.textContent("#panel .aq-pick-b.on")) === "Ducha 1" && (await p.textContent("#panel .aq-card .aq-ptitle")).includes("Ducha 1"), "começa na Ducha 1", await p.textContent("#panel .aq-card .aq-ptitle"));
  const t1 = await p.textContent("#panel .aq-card .aq-mtx td");
  await p.click("#panel .aq-pick-b >> text=Ducha 3"); await p.waitForTimeout(250);
  const t3 = await p.textContent("#panel .aq-card .aq-mtx td");
  ok((await p.textContent("#panel .aq-card .aq-ptitle")).includes("Ducha 3") && (await p.$$("#panel .aq-card")).length === 1, "escolheu a Ducha 3: o quadro mostra só ela");
  ok(parseInt(t3) > parseInt(t1), "a Ducha 3 (mais longe) espera mais que a Ducha 1", [t1, t3]);
  ok(await p.isVisible("#panel button >> text=Apresentar ao cliente · Ducha 3"), "botão Apresentar diz qual ducha");
  await p.screenshot({ path: S + "t33_dados.png" });
  // apresentação: começa na Ducha 3, troca no quadro
  await p.click("#panel button >> text=Apresentar ao cliente · Ducha 3"); await p.waitForTimeout(900);
  ok((await p.$$eval(".aqp-pick button", (n) => n.map((x) => x.textContent))).join(",") === "Ducha 1,Ducha 2,Ducha 3", "quadro da apresentação com Testar");
  ok((await p.textContent(".aqp-pick button.on")) === "Ducha 3" && (await p.textContent(".aqp-card")).includes("Água na ducha 3"), "apresentação começa na Ducha 3");
  await p.click(".aqp-pick button >> text=Ducha 2"); await p.waitForTimeout(400);
  ok((await p.textContent(".aqp-pick button.on")) === "Ducha 2" && (await p.textContent(".aqp-card")).includes("Água na ducha 2"), "trocou para a Ducha 2");
  // abrir até chegar a quente e esfriar de novo
  await p.click(".aqp-speed button >> text=5×");
  await p.click(".aqp-play"); await p.waitForTimeout(6500);
  ok(/água quente chegou em/.test(await p.textContent(".aqp-card")), "água quente chegou na Ducha 2");
  const hot = await cardTemp();
  ok(hot >= 38, "ducha quente depois do banho", hot);
  // trocar de ducha não tira a água quente do tubo
  const levar = async () => { const m = (await p.textContent(".aqp-card")).match(/vai levar (\d+) s/); return m ? +m[1] : (/já sai quente/.test(await p.textContent(".aqp-card")) ? 0 : null); };
  await p.click(".aqp-pick button >> text=Ducha 3"); await p.waitForTimeout(400);
  const l3 = await levar();
  ok(l3 != null && l3 < parseInt(t3) * 0.6, "Ducha 3 depois do banho na Ducha 2: o tubo ainda quente, espera menos", [l3, t3]);
  ok((await p.textContent(".aqp-hl")).includes("Ao esfriar"), "a barra de horas passa a valer para o Esfriar", await p.textContent(".aqp-hl"));
  await p.screenshot({ path: S + "t33_trocou.png" });
  await p.click(".aqp-pick button >> text=Ducha 2"); await p.waitForTimeout(400);
  ok(/já sai quente/.test(await p.textContent(".aqp-card")) && (await cardTemp()) >= 38, "voltar para a Ducha 2: a água já sai quente", await p.textContent(".aqp-card"));
  await p.click(".aqp-bar .seg button >> text=Com pressurização"); await p.waitForTimeout(300);
  ok((await cardTemp()) >= 38, "trocar a pressurização também não esfria");
  await p.click(".aqp-bar .seg button >> text=Sem pressurização"); await p.waitForTimeout(300);
  ok(await p.isVisible(".aqp-esfriar >> text=Esfriar a água no tubo"), "botão Esfriar a água no tubo");
  await p.click(".aqp-esfriar"); await p.waitForTimeout(1500);
  ok(await p.isDisabled(".aqp-esfriar") && (await p.textContent(".aqp-esfriar")).includes("Esfriando") && /esfriando/.test(await p.textContent(".aqp-card")), "esfriando: botão e quadro avisam");
  ok(await p.isDisabled(".aqp-play"), "Abrir o chuveiro espera o fim do esfriamento");
  await p.screenshot({ path: S + "t33_esfriando.png" });
  await p.waitForTimeout(4500);
  const cold = await cardTemp();
  ok(!(await p.isDisabled(".aqp-esfriar")) && (await p.textContent(".aqp-card")).includes("Chuveiro fechado") && /a água quente vai levar/.test(await p.textContent(".aqp-card")), "depois de esfriar: chuveiro fechado, pronto para testar de novo", await p.textContent(".aqp-card"));
  await p.click(".aqp-pick button >> text=Ducha 3"); await p.waitForTimeout(400);
  const l3c = await levar();
  ok(l3c != null && Math.abs(l3c - parseInt(t3)) <= 2, "depois de esfriar, a Ducha 3 volta a esperar o tempo de sempre", [l3c, t3]);
  await p.click(".aqp-pick button >> text=Ducha 2"); await p.waitForTimeout(400);
  ok(cold != null && cold < hot - 5, "a água na ducha esfriou", [hot, cold]);
  ok((await p.textContent(".aqp-hl")).includes("2 h"), "esfriou até o tempo de Tubo parado há (2 h)", await p.textContent(".aqp-hl"));
  await p.screenshot({ path: S + "t33_esfriou.png" });
  // antes de abrir: Esfriar mostra desde logo depois de um banho
  await p.click(".aqp-esfriar"); await p.waitForTimeout(300);
  const early = await cardTemp();
  ok(early > cold, "antes de abrir, mostra desde a água quente", [early, cold]);
  await p.waitForTimeout(5500);
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
  ok((await p.textContent("#panel .aq-pick-b.on")) === "Ducha 2", "a ducha escolhida na apresentação fica escolhida no painel");
  // Editar: trocar o número (os dois trocam) e a próxima ducha ocupa o número livre
  await p.click("#panel .seg button >> text=Desenhar"); await p.waitForTimeout(200);
  await p.click("#panel button.plan-mode >> text=Editar"); await p.waitForTimeout(150);
  await click(852, 612); await p.waitForTimeout(200);
  ok((await p.textContent("#panel .sec h3, #panel .sec-h, #panel")).includes("Ducha 3"), "Editar mostra Ducha 3");
  await p.fill("#panel input[aria-label='Número de Ducha']", "1"); await p.press("#panel input[aria-label='Número de Ducha']", "Enter"); await idle(p);
  let eq = (await aq()).props.m.eq.filter((e) => e.type === "ducha");
  ok(eq.find((e) => Math.abs(e.p[0] - 852) < 1).n === 1 && eq.find((e) => Math.abs(e.p[0] - 936) < 1).n === 3, "trocar para 1: a antiga Ducha 1 vira 3", eq.map((e) => [e.p[0], e.n]));
  await click(872, 422); await p.waitForTimeout(200);
  await p.keyboard.press("Delete"); await idle(p);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Ducha"); await click(872, 500); await idle(p);
  ok(JSON.stringify((await duchas()).sort()) === "[1,2,3]", "apagou a Ducha 2: a nova ducha vira a Ducha 2", await duchas());
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const f = report();
await browser.close();
process.exit(f ? 1 : 0);
