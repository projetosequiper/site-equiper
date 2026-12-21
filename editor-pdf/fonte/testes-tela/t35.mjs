// 3.35: simulação do banheiro — trajeto registro → ducha na planta, janela em vista com os registros, Y, ducha de parede/teto,
// cronômetro da mudança de temperatura, pessoa que sai e reclama, jato e nota da vazão, pressurização, opções guardadas.
import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
const p = page;
const aq = async () => (await objects(p, 0)).find((o) => o.kind === "aq");
const click = async (x, y) => { const c = await pt(p, 0, x, y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y); await p.waitForTimeout(120); };
const tile = async (name) => { await p.click(`#panel .aq-tile[title='${name}']`); await p.waitForTimeout(120); };
const st = () => p.evaluate(() => { const B = window.__aqBan, s = B.sim, mk = s.marks[s.marks.length - 1]; return { on: B.on, q: s.flow.lpm, T: s.flow.T, out: s.out, V: s.V, L: s.g.Lmix, delay: s.flow.delay, P: s.flow.P, cfg: s.cfg, ctl: s.ctl, press: s.press, marks: s.marks.length, mk: mk ? { t: mk.t, done: mk.done, arr: mk.arr, T: mk.T } : null, person: B.person, headX: s.g.head.x, Th: s.Th, q0: s.q0 }; });
const slide = async (label, v) => { await p.evaluate(([label, v]) => { const n = document.querySelector(`.aqb-bar input[aria-label='${label}']`); n.value = String(v); n.dispatchEvent(new Event("input", { bubbles: true })); n.dispatchEvent(new Event("change", { bubbles: true })); }, [label, v]); await p.waitForTimeout(80); };
const opt = async (txt) => { await p.click(`.aqb-card .seg button >> text=${txt}`); await p.waitForTimeout(350); };
try {
  ok(await open(p, "areas/planta_texto.pdf"), "abre a planta");
  await idle(p);
  await p.evaluate(() => EQP.setTool("agua")); await p.waitForTimeout(300);
  // circuito principal: boiler → ida → Ducha 1
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Boiler vertical"); await click(1000, 170); await idle(p);
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  await p.click("#panel .seg button >> text=Ida (água quente)");
  await click(1000, 170); await click(1000, 300); await click(872, 300); await click(872, 610); await click(852, 610);
  await p.keyboard.press("Enter"); await idle(p);
  await p.click("#panel button.plan-mode >> text=Equipamentos"); await p.waitForTimeout(150);
  await tile("Ducha"); await click(852, 610); await idle(p);
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  const before = await p.textContent("#panel .aq-card .aq-mtx td");
  let pan = await p.textContent("#panel");
  ok(/Simulação 1 · Espera pela água quente/.test(pan) && /Simulação 2 · Banheiro/.test(pan) && /depois de mexer no registro/.test(pan), "Dados: as duas simulações aparecem separadas, cada uma com o seu nome");
  ok(await p.isVisible("#panel button >> text=Apresentar ao cliente") && await p.isVisible("#panel button >> text=Traçar o trajeto de um banheiro"), "a primeira continua com Apresentar ao cliente; a segunda tem o botão de traçar o banheiro");
  // em Tubos só existem Ida e Retorno (o banheiro não é um tipo de tubo)
  await p.click("#panel .seg button >> text=Desenhar"); await p.waitForTimeout(200);
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  ok((await p.$$eval("#panel .sec .seg[role=radiogroup]", (l) => l.map((x) => [...x.querySelectorAll("button")].map((b) => b.textContent).join("|")))).includes("Ida (água quente)|Retorno"), "Tubos: só Ida e Retorno");
  // trajeto do banheiro: registro → ducha (começa pelo botão da Simulação 2)
  await p.click("#panel button >> text=Traçar o trajeto de um banheiro"); await p.waitForTimeout(200);
  pan = await p.textContent("#panel");
  ok(/Banheiro: trajeto do registro até a ducha/.test(pan) && /Clique no registro e siga até a ducha/.test(pan) && /não muda os tubos de ida/.test(pan), "painel explica o trajeto do banheiro");
  await click(872, 430); await click(872, 610);
  const c = await pt(p, 0, 852, 610); await p.mouse.move(c.x, c.y); await p.waitForTimeout(200);
  ok(await p.evaluate(() => [...document.querySelectorAll("svg text")].some((n) => /registro → ducha: \d/.test(n.textContent))), "ao traçar, mostra a distância do registro até a ducha");
  await p.mouse.click(c.x, c.y); await p.waitForTimeout(100);
  await p.keyboard.press("Enter"); await idle(p); await p.waitForTimeout(300);
  let m = (await aq()).props.m, ban = m.pipes.find((x) => x.role === "ban");
  ok(ban && ban.n === 1 && ban.d === 22 && ban.pts.length === 3 && ban.bath.reg === "duplo", "trajeto gravado: Banheiro 1, bitola 22, registros duplos", ban && [ban.n, ban.d, ban.pts.length]);
  ok(m.pipes.filter((x) => x.role === "ida").length === 1, "o tubo de ida continua lá");
  const sel = await p.textContent("#panel");
  ok(/Banheiro 1/.test(sel) && /Do registro até a ducha: 3,5\d m na planta/.test(sel) && /alimenta a Ducha 1/.test(sel), "painel: Banheiro 1, distância e a ducha que alimenta", sel.match(/Do registro[^.]*\./));
  await p.screenshot({ path: S + "t35_planta.png" });
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  ok((await p.textContent("#panel .aq-card .aq-mtx td")) === before, "o trajeto do banheiro não muda a espera da água quente", [before, await p.textContent("#panel .aq-card .aq-mtx td")]);
  ok(await p.isVisible("#panel .aq-ban >> text=Banheiro 1"), "Dados: lista o Banheiro 1 com o botão Simular");

  // ---- janela da simulação
  await p.click("#panel .aq-ban button >> text=Simular"); await p.waitForTimeout(900);
  let s = await st();
  ok(s.on && await p.isVisible(".aqb canvas") && /Banheiro 1 · Ducha 1/.test(await p.textContent(".aqp-top")), "abre a janela: Banheiro 1 · Ducha 1");
  ok(Math.abs(s.out - 38) < 0.3 && s.Th === 60 && Math.abs(s.q0 - 12) < 1e-9, "começa num banho a 38 °C; quente a 60 °C (boiler) e vazão da Ducha 1", [s.out, s.Th, s.q0]);
  ok(!s.person.out && Math.abs(s.person.x - s.headX) < 0.01, "a pessoa está embaixo da ducha");
  ok(/confortável/.test(await p.textContent(".aqb-feel")) && /L\/min · boa/.test(await p.textContent(".aqb-card")), "quadro: confortável e nota da vazão", await p.textContent(".aqb-feel"));
  ok(Math.abs(s.L - (0.12 + 3.52 + 0.9 + 0.3)) < 0.03, "tubo com água misturada: do Y invertido sobe 0,12 + trajeto + 0,90 + braço", s.L);
  const yg = await p.evaluate(() => { const g = window.__aqBan.sim.g; return { y: g.y, legs: g.branch.map((b) => b.pts) }; });
  ok(Math.abs(yg.y[1] - 1.08) < 1e-6 && yg.legs.every((l) => l.length === 2 && l[0][1] === 0.9 && l[1][1] > 1), "entre os registros, um Y invertido (pernas subindo até o Y), não um tê", yg);
  // velocidade do tempo (3.37): mais devagar e mais rápido, como na apresentação
  const spd = async (label) => { await p.click(`.aqb-speed button >> text="${label}"`); await p.waitForTimeout(150); const a = await p.evaluate(() => ({ c: window.__aqBan.clock, t: window.__aqBan.time, s: window.__aqBan.sim.t })); await p.waitForTimeout(900); const b = await p.evaluate(() => ({ c: window.__aqBan.clock, t: window.__aqBan.time, s: window.__aqBan.sim.t, speed: window.__aqBan.speed })); return { r: (b.c - a.c) / (b.t - a.t), rs: (b.s - a.s) / (b.t - a.t), speed: b.speed }; };
  ok((await p.$$eval(".aqb-speed button", (l) => l.map((x) => x.textContent).join(" "))) === "¼× ½× 1× 2× 5×" && (await p.textContent(".aqb-speed button.on")) === "1×", "botões de velocidade do tempo, começando em 1×", await p.$$eval(".aqb-speed button", (l) => l.map((x) => x.textContent).join(" ")));
  let v = await spd("¼×");
  ok(v.speed === 0.25 && Math.abs(v.r - 0.25) < 0.02 && Math.abs(v.rs - 0.25) < 0.02 && (await p.textContent(".aqb-speed button.on")) === "¼×", "¼×: a simulação anda 4 vezes mais devagar", v);
  v = await spd("5×");
  ok(v.speed === 5 && Math.abs(v.r - 5) < 0.3 && Math.abs(v.rs - 5) < 0.3, "5×: a simulação anda 5 vezes mais rápido", v);
  await p.screenshot({ path: S + "t35_velocidade.png" });
  v = await spd("1×");
  ok(v.speed === 1 && Math.abs(v.r - 1) < 0.05, "volta para o tempo real", v);
  await p.screenshot({ path: S + "t35_janela.png" });
  // mexer no registro de quente: a mudança anda pelo tubo e o cronômetro para quando chega
  const d0 = s.delay;
  await slide("Registro de quente", 78); s = await st();
  ok(s.marks === 1 && !s.mk.done && s.T > 39.5, "mexeu no quente: mistura mais quente entra no tubo e o cronômetro começa", [s.T, s.mk]);
  await p.waitForTimeout(1500);
  ok(/está a caminho da ducha/.test(await p.textContent(".aqb-card")) && Math.abs((await st()).out - 38) < 0.6, "enquanto não chega, a ducha continua como estava", (await st()).out);
  await p.screenshot({ path: S + "t35_caminho.png" });
  await p.waitForTimeout((s.delay - 1.5) * 1000 + 1200);
  s = await st();
  ok(s.mk.done && Math.abs(s.mk.arr - s.delay) < 0.35 && s.mk.arr > 3, "a mudança chegou na ducha no tempo do tubo (volume ÷ vazão)", [s.mk.arr, s.delay]);
  ok(Math.abs(s.out - s.T) < 1 && /chegou na ducha/.test(await p.textContent(".aqb-card")), "a ducha ficou na temperatura nova", [s.out, s.T]);
  // quente demais: a pessoa sai e reclama; frio demais também
  await slide("Registro de fria", 12); s = await st();
  ok(s.T > 46, "pouca fria: mistura acima de 44 °C", s.T);
  await p.waitForTimeout(s.delay * 1000 + 2200); s = await st();
  ok(s.person.out && s.person.why === "quente" && s.person.x > s.headX + 0.5 && /quente demais: a pessoa sai/.test(await p.textContent(".aqb-feel")), "quente demais: a pessoa sai de baixo da ducha", [s.out, s.person]);
  ok(s.person.armsUp === true, "com a água quente demais, sai com os braços para cima");
  await p.screenshot({ path: S + "t35_quente.png" });
  await slide("Registro de quente", 8); await slide("Registro de fria", 80); s = await st();
  await p.waitForTimeout(s.delay * 1000 + 2500); s = await st();
  ok(s.person.out && s.person.why === "fria" && s.out < 33, "fria demais: a pessoa sai e reclama", [s.out, s.person]);
  ok(s.person.armsUp === false, "com a água fria, os braços ficam para baixo");
  await p.screenshot({ path: S + "t35_fria.png" });
  await p.click(".aqb-again"); await p.waitForTimeout(900); s = await st();
  ok(Math.abs(s.out - 38) < 0.3 && !s.person.out && s.marks === 0, "Recomeçar: volta para o banho a 38 °C", [s.out, s.person.out]);
  // pressurização: mais vazão, jato maior, chega antes
  const q1 = s.q;
  await p.click(".aqb-bar .seg button >> text=Com pressurização"); await p.waitForTimeout(300); s = await st();
  ok(s.press && s.q > q1 * 1.3 && s.P === 25 && s.delay < d0 * 0.8 && /pressurizado/.test(await p.textContent(".aqb-card")), "com pressurização: mais vazão e menos atraso", [q1, s.q, s.delay]);
  await p.click(".aqb-bar .seg button >> text=Sem pressurização"); await p.waitForTimeout(300);
  // solução Equiper: Y perto da ducha, quase sem atraso
  await opt("Solução Equiper"); s = await st();
  ok(s.cfg.mix === "eqp" && s.L < 0.7 && s.delay < 1, "solução Equiper: pouca água misturada no tubo, atraso abaixo de 1 s", [s.L, s.delay]);
  await slide("Registro de quente", 80); await p.waitForTimeout(1400); s = await st();
  ok(s.mk && s.mk.done && s.mk.arr < 1, "na solução Equiper a mudança chega em menos de 1 s", s.mk);
  await p.screenshot({ path: S + "t35_equiper.png" });
  // ducha de teto
  await opt("De teto"); s = await st();
  ok(s.cfg.duc === "teto" && s.L > 0.7 && s.L < 1 && Math.abs(s.headX - 3.52) < 0.02, "de teto (Equiper): Y antes dos joelhos de 45°", [s.L, s.headX]);
  await opt("Y nos registros"); s = await st();
  ok(s.cfg.mix === "reg" && Math.abs(s.L - (1.62 + 3.12 + 0.1414 + 0.3 + 0.28)) < 0.03, "de teto, Y nos registros: sobe ao forro, 45° + 45° e 90° para baixo", s.L);
  await p.screenshot({ path: S + "t35_teto.png" });
  // registro único
  await opt("Único"); s = await st();
  ok(s.cfg.reg === "unico" && await p.isVisible(".aqb-bar input[aria-label='Temperatura']") && await p.isDisabled(".aqb-card .seg button >> text=Solução Equiper"), "registro único: abertura e temperatura; a mistura é nele");
  const q2 = s.q;
  await slide("Temperatura", 60); s = await st();
  ok(Math.abs(s.q - q2) < 0.2 && s.T > 43 && s.marks === 1, "registro único: muda a temperatura sem mudar a vazão", [q2, s.q, s.T]);
  await slide("Abertura do registro", 0); s = await st();
  ok(s.q === 0 && /ducha fechada/.test(await p.textContent(".aqb-feel")), "fechado: ducha fechada");
  await p.waitForTimeout(700); s = await st();
  ok(s.person.out && s.person.why === "", "com a ducha fechada, a pessoa espera de lado, sem reclamar");
  await p.screenshot({ path: S + "t35_unico.png" });
  // medidas: muda a altura e a vazão da ducha
  await p.click(".aqb-med summary"); await p.waitForTimeout(150);
  await p.fill(".aqb-med input[aria-label='Vazão da ducha']", "20"); await p.press(".aqb-med input[aria-label='Vazão da ducha']", "Enter"); await p.waitForTimeout(300);
  await p.fill(".aqb-med input[aria-label='A pessoa sai acima de']", "42"); await p.press(".aqb-med input[aria-label='A pessoa sai acima de']", "Enter"); await p.waitForTimeout(300);
  s = await st();
  ok(s.q0 === 20 && await p.isVisible(".aqb-med[open]"), "medidas: vazão da ducha 20 L/min (o quadro continua aberto)", s.q0);
  // fechar: as opções ficam guardadas no PDF (um passo do Desfazer)
  await p.keyboard.press("Escape"); await idle(p); await p.waitForTimeout(400);
  ok(!(await p.$(".aqb")), "Esc fecha a janela");
  m = (await aq()).props.m; ban = m.pipes.find((x) => x.role === "ban");
  ok(ban.bath.reg === "unico" && ban.bath.duc === "teto" && ban.bath.q === 20 && m.par.tMax === 42, "opções do banheiro guardadas no circuito", [ban.bath, m.par.tMax]);
  await p.keyboard.press("Control+z"); await idle(p); await p.waitForTimeout(300);
  ban = (await aq()).props.m.pipes.find((x) => x.role === "ban");
  ok(ban && ban.bath.reg === "duplo" && ban.bath.duc === "parede", "Desfazer volta as opções", ban && ban.bath);
  // depois de traçar o banheiro, Tubos continua desenhando tubo de ida (a escolha não fica presa em banheiro)
  await p.click("#panel .seg button >> text=Desenhar"); await p.waitForTimeout(200);
  await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => [...document.querySelectorAll("#panel .seg")].find((x) => /Retorno/.test(x.textContent)).querySelector("button.on").textContent) === "Ida (água quente)", "Tubos volta em Ida (água quente)");
  await click(600, 200); await click(680, 200); await p.keyboard.press("Enter"); await idle(p); await p.waitForTimeout(200);
  m = (await aq()).props.m;
  ok(m.pipes.filter((x) => x.role === "ida").length === 2 && m.pipes.filter((x) => x.role === "ban").length === 1, "o tubo novo é de ida; o banheiro continua um só", m.pipes.map((x) => x.role));
  await p.keyboard.press("Control+z"); await idle(p); await p.waitForTimeout(300);
  // Esc cancela o traçado do banheiro sem deixar nada
  await p.click("#panel button >> text=Traçar o trajeto de um banheiro"); await p.waitForTimeout(200);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok(!/Banheiro: trajeto do registro até a ducha/.test(await p.textContent("#panel")) && (await aq()).props.m.pipes.filter((x) => x.role === "ban").length === 1, "Esc cancela o traçado");
  // apresentação do circuito continua igual (o trajeto do banheiro não aparece nela)
  await p.click("#panel .seg button >> text=Dados e resultado"); await p.waitForTimeout(300);
  await p.click("#panel button >> text=Apresentar ao cliente"); await p.waitForTimeout(900);
  ok(await p.isVisible(".aqp-play") && !(await p.$(".aqb")), "a apresentação do circuito continua abrindo");
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const f = report();
await browser.close();
process.exit(f ? 1 : 0);
