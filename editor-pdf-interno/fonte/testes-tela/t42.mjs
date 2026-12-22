// 3.43 (só na interna): demonstração pronta da ducha higiênica — com os registros do misturador abertos e o gatilho solto,
// a água fria entra no tubo de quente (chuveiro aberto) e a quente entra no tubo de fria (torneira de fria aberta).
import { start, open, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page: p, errs } = await start();
const st = () => p.evaluate(() => { const B = window.__aqCrz, s = B.sim; return { on: B.on, ctl: Object.assign({}, s.ctl), cross: s.flow.cross.dir, lpm: s.flow.cross.lpm, duc: s.out.duc, tap: s.out.tap, hig: s.out.hig, why: B.person.why, out: B.person.out, pre: B.pre,
  box: document.querySelector(".aqx-st").className, title: document.querySelector(".aqx-st b").textContent, text: document.querySelector(".aqx-st span").textContent, c2: s.tempAt("c2", 0.5), h2: s.tempAt("h2", 0.5), hg: s.tempAt("hg", 0.5), par: Object.assign({}, s.par),
  rows: [...document.querySelectorAll(".aqx-card .aqp-r")].map((r) => r.textContent.replace(/\s+/g, " ")), tg: [...document.querySelectorAll(".aqx-tg")].map((b) => b.textContent + (b.classList.contains("on") ? "*" : "")) }; });
const fast = () => p.evaluate(() => { window.__aqCrz.speed = 5; });
const until = (fn, ms) => p.waitForFunction(fn, null, { timeout: ms || 30000 });
try {
  ok(await open(p, "areas/planta_aq_a.pdf"), "abre a planta"); await idle(p);
  await p.evaluate(() => EQP.setTool("agua")); await p.waitForTimeout(300);
  // a entrada fica nas duas abas, mesmo sem nada desenhado
  ok(await p.locator("#panel button >> text=/Ducha higiênica: quente e fria/").count() === 1 && /Simulação 3 · Ducha higiênica/.test(await p.textContent("#panel")), "aba Desenhar: Simulação 3 · Ducha higiênica");
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  ok(await p.locator("#panel button >> text=/Ducha higiênica: quente e fria/").count() === 1, "aba Dados e resultado: a mesma entrada, sem precisar desenhar");
  await p.click("#panel button >> text=/Ducha higiênica: quente e fria/"); await p.waitForTimeout(600);
  let s = await st();
  ok(s.on && /Quente e fria separadas/.test(s.title) && s.tg.length === 5 && s.tg.every((t) => !t.endsWith("*")) && s.cross === 0, "abre com tudo fechado: quente e fria separadas", [s.title, s.tg]);
  await p.screenshot({ path: S + "t42_inicio.png" });
  // 1) fria passando para a quente: o banho já está a 38 °C, os registros ficam abertos
  await p.click(".aqx-pb.fq"); await p.waitForTimeout(300);
  s = await st();
  ok(s.ctl.gq && s.ctl.gf && s.ctl.duc && !s.ctl.trig && s.cross === 1 && s.lpm > 1 && /aqx-st fq/.test(s.box) && /fria entrando no tubo de água quente/.test(s.title) && Math.abs(s.duc - 38) < 0.4 && !s.why,
    "situação 1: registros abertos com o banho a 38 °C — a fria começa a entrar no tubo de quente", [s.title, s.duc, s.why, s.lpm]);
  ok(/fria → quente/.test(s.rows[0]) && /vai para 3\d,\d °C/.test(s.text), "o quadro diz quanto passa e para quanto o banho vai", [s.rows[0], s.text]);
  await fast();
  await until(() => window.__aqCrz.sim.out.duc < 36 && window.__aqCrz.person.why === "esfriou");
  s = await st();
  ok(s.duc < 36 && s.hg < s.par.Tc + 1 && s.h2 < s.par.Th - 3 && s.why === "esfriou" && !s.out, "a água fria anda pelo ramal de quente, chega ao chuveiro e a pessoa reclama que esfriou", [s.duc, s.hg, s.h2, s.why]);
  await p.screenshot({ path: S + "t42_fria_quente.png" });
  // o conserto: fechar os registros
  await p.click(".aqx-pb.ok"); await p.waitForTimeout(200); await fast();
  s = await st();
  ok(!s.ctl.gq && !s.ctl.gf && s.ctl.duc && s.cross === 0 && /separadas/.test(s.title), "Fechar os registros: nada mais passa (o chuveiro continua aberto)", [s.title, s.ctl]);
  await until(() => Math.abs(window.__aqCrz.sim.out.duc - 38) < 0.4 && !window.__aqCrz.person.why);
  ok(true, "o banho volta para 38 °C e a pessoa para de reclamar");
  // 2) quente passando para a fria: torneira de fria aberta
  await p.click(".aqx-pb.qf"); await p.waitForTimeout(300); await fast();
  s = await st();
  ok(s.ctl.gq && s.ctl.gf && s.ctl.tap && !s.ctl.duc && s.cross === -1 && /aqx-st qf/.test(s.box) && /quente entrando no tubo de água fria/.test(s.title) && /quente → fria/.test(s.rows[0]), "situação 2: torneira de fria aberta — a quente entra no tubo de fria", [s.title, s.rows[0]]);
  await until(() => window.__aqCrz.sim.out.tap > 25.5);
  s = await st();
  ok(s.tap > 25.5 && s.c2 > s.par.Th - 1, "o tubo de fria entre a ducha higiênica e o lavatório fica com água quente; a torneira de fria sai morna", [s.tap, s.c2]);
  await p.screenshot({ path: S + "t42_quente_fria.png" });
  // clicar no desenho: registro de quente da ducha higiênica (fecha) — um só fechado já separa
  const hit = await p.evaluate(() => { const h = window.__aqCrz.hits.find((x) => /registro de quente da ducha higiênica/.test(x.title)), r = document.querySelector(".aqx-cv").getBoundingClientRect(); return { x: r.left + h.x, y: r.top + h.y, n: window.__aqCrz.hits.length }; });
  await p.mouse.click(hit.x, hit.y); await p.waitForTimeout(250);
  s = await st();
  ok(hit.n >= 6 && !s.ctl.gq && s.ctl.gf && s.cross === 0 && /Um dos registros está fechado/.test(s.text) && s.tg[0].startsWith("Registro de quentefechado"), "clicar no registro, no desenho, fecha: com um só fechado a água não passa", [s.text, s.tg[0]]);
  // usar a ducha higiênica: registros abertos e gatilho apertado
  await p.click(".aqx-tg[data-k=tap]"); await p.click(".aqx-tg[data-k=gq]"); await p.click(".aqx-tg[data-k=trig]"); await p.waitForTimeout(600);
  s = await st();
  ok(s.ctl.trig && s.cross === 0 && /Ducha higiênica em uso/.test(s.title) && /pela ducha/.test(s.rows[0]) && s.hig != null, "gatilho apertado: sai misturada pela ducha e nada cruza", [s.title, s.rows[0]]);
  await p.screenshot({ path: S + "t42_gatilho.png" });
  await p.click(".aqx-tg[data-k=trig]"); await p.waitForTimeout(200);
  s = await st();
  ok(/ligadas pelo misturador/.test(s.title) && /aqx-st lig/.test(s.box), "gatilho solto com os registros abertos: avisa que os tubos ficaram ligados", s.title);
  // pressões e aquecimento
  await p.click(".aqx-card summary"); await p.waitForTimeout(150);
  await p.click(".aqx-src button >> text=Boiler"); await p.waitForTimeout(300);
  s = await st();
  ok(s.par.src === "boiler" && s.rows.some((r) => /Saindo do boiler/.test(r)) && s.ctl.gq && s.ctl.gf, "trocar para boiler refaz o quadro e mantém o que estava aberto", s.rows);
  const inp = p.locator(".aqx-card input[aria-label='Pressão da água quente']");
  await inp.fill("20"); await inp.press("Enter"); await p.waitForTimeout(400);
  s = await st();
  ok(s.par.pH === 20 && s.cross === -1 && /o tempo todo, mesmo com tudo fechado/.test(s.text), "quente com mais pressão: passa para a fria o tempo todo, com tudo fechado", [s.par.pH, s.text]);
  await fast(); await p.waitForTimeout(2500);
  await p.screenshot({ path: S + "t42_pressao.png" });
  // fechar e abrir de novo: os dados ficam enquanto o programa está aberto; nada vai para o PDF
  await p.click(".aqb-again"); await p.waitForTimeout(200);
  s = await st();
  ok(s.tg.every((t) => !t.endsWith("*")) && Math.abs(s.c2 - s.par.Tc) < 0.01, "Recomeçar fecha tudo e volta os tubos para o começo");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok(!(await p.evaluate(() => window.__aqCrz.on)) && (await p.locator(".aqx").count()) === 0 && (await p.locator("#panel").isVisible()), "Esc fecha a demonstração e volta para o painel");
  ok(!(await objects(p, 0)).some((o) => o.kind === "aq"), "a demonstração não desenha nem grava nada na folha");
  await p.click("#panel button >> text=/Ducha higiênica: quente e fria/"); await p.waitForTimeout(500);
  s = await st();
  ok(s.par.src === "boiler" && s.par.pH === 20, "abrindo de novo, os dados da demonstração continuam os mesmos", [s.par.src, s.par.pH]);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const fl = report();
await browser.close();
process.exit(fl ? 1 : 0);
