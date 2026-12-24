// 3.47 (só na interna): Reunião — o convidado entra em Mover e anda pela folha (arrastar, rodinha, Shift e Ctrl + rodinha, pinça);
// caneta fina e grossa, linha, seta, retângulo, elipse, caneta que some, borracha; quem sai e volta fica com a mesma cor;
// trava de desenho por convidado; limpar os riscos de um convidado só; gravar formas no PDF; Minha sala (link fixo).
import { start, open, idle, objects, ok, report, S } from "./lib.mjs";
import { startFake } from "../test/fake-rtdb.mjs";
const PORT = 9912, fake = await startFake(PORT);
const { browser, page: p, errs } = await start();
const base = (process.env.EQP_URL || "http://localhost:8765/");
const allErrs = [["apresentador", errs]];
const watch = (g, who) => { const e = []; g.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) e.push(m.text()); }); g.on("pageerror", (x) => e.push("pageerror: " + x.message)); allErrs.push([who, e]); return g; };
const newCtx = (viewport, touch) => browser.newContext({ viewport, hasTouch: !!touch, isMobile: !!touch, locale: "pt-BR" });
const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 15000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Riscos na tela do apresentador. */
const sts = () => p.evaluate(() => [...document.querySelectorAll(".ov .meet-st")].map((n) => ({ c: n.getAttribute("stroke"), w: +n.getAttribute("stroke-width"), n: (n.getAttribute("d").match(/[ML]/g) || []).length, d: n.getAttribute("d"), op: n.getAttribute("opacity") })));
const panel = () => p.evaluate(() => ({ users: [...document.querySelectorAll("#meetPanel .meet-user")].map((n) => n.querySelector(".meet-name").textContent), sub: document.querySelector("#meetPanel .meet-sub").textContent, link: document.querySelector("#meetPanel .meet-link input").value, label: document.querySelector("#meetPanel .lbl").textContent }));
const G = (g) => g.evaluate(() => { const G = window.__guest, sh = document.getElementById("gSheet"), r = sh.getBoundingClientRect(); return { tool: G.tool, follow: G.follow, cam: G.cam, fit: G.fit, color: G.color, uid: G.uid, joined: G.joined, rect: [r.left, r.top, r.width, r.height], paths: document.querySelectorAll("#gOv path").length,
  pen: !document.getElementById("gPen").disabled, shape: !document.getElementById("gShape").disabled, note: !document.getElementById("gNote").hidden, opts: !document.getElementById("gOpts").hidden, join: !document.getElementById("gJoin").hidden,
  hint: document.getElementById("gHint").hidden ? "" : document.getElementById("gHint").textContent, state: document.getElementById("gState").textContent, name: document.getElementById("gName").value }; });
/** Ponto da folha (pt) → tela do convidado; e o contrário. */
const gpt = (g, x, y) => g.evaluate(([x, y]) => { const r = document.getElementById("gSheet").getBoundingClientRect(), v = window.__guest.view; return { x: r.left + x / v.w * r.width, y: r.top + y / v.h * r.height }; }, [x, y]);
const gat = (g, sx, sy) => g.evaluate(([sx, sy]) => { const r = document.getElementById("gSheet").getBoundingClientRect(), v = window.__guest.view; return [(sx - r.left) / r.width * v.w, (sy - r.top) / r.height * v.h]; }, [sx, sy]);
const drag = async (g, a, b, steps = 8) => { const q1 = await gpt(g, a[0], a[1]), q2 = await gpt(g, b[0], b[1]); await g.mouse.move(q1.x, q1.y); await g.mouse.down(); for (let k = 1; k <= steps; k++) { await g.mouse.move(q1.x + (q2.x - q1.x) * k / steps, q1.y + (q2.y - q1.y) * k / steps); await g.waitForTimeout(15); } await g.mouse.up(); };
const enter = async (g, link, name) => { await g.goto(link + "&teste"); await until(g, () => !document.getElementById("gJoin").hidden); await g.fill("#gName", name); await g.click("#gForm button"); await until(g, () => window.__guest.joined && !document.getElementById("gSheet").hidden && document.getElementById("gImg").naturalWidth > 0); };
const openMeet = async (mode) => {
  await p.click("#meetBtn"); await p.waitForTimeout(300);
  if (mode) await p.check(`.dialog input[name="meet-mode"][value="${mode}"]`);
  await p.fill(".dialog input[aria-label='Seu nome']", "Júlio");
  await p.click(".dialog button >> text=Abrir a sessão");
  await until(p, () => window.__meet.on && !!window.__meet.imgKey);
};
try {
  await p.goto(base + "?teste&meetdb=http://localhost:" + PORT);
  await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  ok(await open(p, "doc_a4.pdf"), "abre um PDF"); await idle(p);
  await p.click("#meetBtn"); await p.waitForTimeout(300);
  const modes = await p.evaluate(() => ({ once: document.querySelector('.dialog input[value="once"]').checked, room: !!document.querySelector('.dialog input[value="room"]'), text: document.querySelector(".dialog .meet-modes").textContent, swap: !document.querySelector(".dialog .meet-swap").hidden }));
  ok(modes.once && modes.room && /Reunião única/.test(modes.text) && /Minha sala/.test(modes.text) && !modes.swap, "ao abrir, escolhe entre reunião única (o padrão) e Minha sala", modes);
  await p.screenshot({ path: S + "t46_abrir.png" });
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  await openMeet();
  const link = (await panel()).link, code = /[?&]s=([a-z0-9]+)/.exec(link)[1];
  const sess = () => (fake.tree.r || {})[code] || {};
  const strokes = () => Object.entries((sess().strokes || {}).p0 || {}).map(([id, s]) => Object.assign({ id }, s));
  ok(!/sala=1/.test(link), "reunião única: link sem a marca de sala", link);

  // ---------------------------------------------------------------- entra em Mover e anda pela folha
  const ctxA = await newCtx({ width: 1280, height: 800 });
  let a = watch(await ctxA.newPage(), "Ana");
  await enter(a, link, "Ana");
  let ga = await G(a);
  const colorA = ga.color, uidA = ga.uid;
  ok(ga.tool === "move" && ga.follow && !ga.opts, "o convidado entra em Mover, seguindo o apresentador", [ga.tool, ga.follow]);
  const r0 = ga.rect;
  await a.mouse.move(600, 400); await a.mouse.down(); await a.mouse.move(640, 430, { steps: 4 }); await a.mouse.move(700, 470, { steps: 4 }); await a.mouse.up();
  await sleep(500);
  ga = await G(a);
  ok(strokes().length === 0 && (await sts()).length === 0 && !ga.follow && Math.abs(ga.rect[0] - r0[0] - 100) < 2 && Math.abs(ga.rect[1] - r0[1] - 70) < 2 && /^Seguir o/.test(await a.textContent("#gFollow")),
    "arrastar em Mover leva a folha e não risca nada", [r0, ga.rect, strokes().length]);
  const fb = await a.evaluate(() => { const b = document.getElementById("gFollow"), r = b.getBoundingClientRect(), bar = document.getElementById("gBar").getBoundingClientRect(); return { inBar: r.top >= bar.top && r.bottom <= bar.bottom, bg: getComputedStyle(b).backgroundColor, pressed: b.getAttribute("aria-pressed") }; });
  ok(fb.inBar && fb.pressed === "false" && fb.bg === "rgb(214, 25, 31)", "fora de seguir, o botão Seguir o apresentador fica na barra de baixo, em vermelho", fb);
  await a.screenshot({ path: S + "t46_seguir.png" });
  // rodinha: vertical; com Shift, de lado; com Ctrl, zoom no ponto do mouse
  await a.mouse.move(640, 400);
  let c0 = (await G(a)).cam;
  await a.mouse.wheel(0, 90); await a.waitForTimeout(120);
  let c1 = (await G(a)).cam;
  ok(Math.abs(c1.oy - c0.oy + 90) < 1 && Math.abs(c1.ox - c0.ox) < 1, "rodinha: a folha sobe e desce", [c0, c1]);
  await a.keyboard.down("Shift"); await a.mouse.wheel(0, 80); await a.keyboard.up("Shift"); await a.waitForTimeout(120);
  let c2 = (await G(a)).cam;
  ok(Math.abs(c2.ox - c1.ox + 80) < 1 && Math.abs(c2.oy - c1.oy) < 1, "Shift + rodinha: a folha anda de lado", [c1, c2]);
  const under0 = await gat(a, 640, 400);
  await a.keyboard.down("Control"); await a.mouse.wheel(0, -200); await a.keyboard.up("Control"); await a.waitForTimeout(120);
  let c3 = (await G(a)).cam; const under1 = await gat(a, 640, 400);
  ok(c3.s > c2.s * 1.4 && Math.abs(under1[0] - under0[0]) < 0.6 && Math.abs(under1[1] - under0[1]) < 0.6, "Ctrl + rodinha: zoom no ponto em que o mouse está", [c2.s, c3.s, under0, under1]);
  await a.click("#gZout"); await a.waitForTimeout(100);
  ok((await G(a)).cam.s < c3.s * 0.8, "botões − e + dão zoom");
  await a.click("#gFit"); await a.waitForTimeout(100);
  ga = await G(a);
  ok(ga.rect[2] <= 1280 && ga.rect[3] <= 800 - 50 - 60 && ga.rect[0] >= 0, "Folha inteira enquadra a folha", ga.rect);
  await a.click("#gFollow"); await a.waitForTimeout(400);
  ga = await G(a);
  ok(ga.follow && Math.abs(ga.rect[0] - r0[0]) < 2 && Math.abs(ga.rect[2] - r0[2]) < 2, "Seguir o apresentador volta para o que ele está mostrando", [r0, ga.rect]);

  // ---------------------------------------------------------------- caneta fina e grossa
  await a.click("#gPen");
  ok((await G(a)).opts && (await a.locator("#gShapes").isHidden()) && (await a.getAttribute('[data-size="m"]', "aria-pressed")) === "true", "a Caneta mostra as espessuras (média de saída)");
  await a.click('[data-size="f"]'); await drag(a, [100, 150], [200, 150]);
  await a.click('[data-size="g"]'); await drag(a, [100, 180], [200, 180]);
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 2);
  let st = await sts();
  ok(st[1].w > st[0].w * 4 && st[1].w < st[0].w * 5.2 && st.every((s) => s.c === colorA), "caneta fina e caneta grossa: a grossa sai bem mais larga", st.map((s) => s.w));
  // ---------------------------------------------------------------- formas
  await a.click("#gShape");
  ok(!(await a.locator("#gShapes").isHidden()), "Formas mostra linha, seta, retângulo e elipse");
  await a.click('[data-size="m"]');
  const want = { l: 2, a: 5, r: 5, o: 49 };
  let y = 220;
  for (const t of Object.keys(want)) { await a.click(`[data-shape="${t}"]`); await drag(a, [100, y], [220, y + 40]); y += 60; }
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 6);
  await sleep(250);
  st = await sts();
  const kinds = strokes().map((s) => s.t || "").join(",");
  ok(st.slice(2).map((s) => s.n).join() === "2,5,5,49" && kinds === ",,l,a,r,o", "linha, seta, retângulo e elipse chegam ao apresentador com o desenho certo", [st.map((s) => s.n), kinds]);
  const rc = st[4].d.match(/-?[\d.]+/g).map(Number);
  ok(Math.abs(rc[0] - 100) < 1.5 && Math.abs(rc[1] - 340) < 1.5 && Math.abs(rc[4] - 220) < 1.5 && Math.abs(rc[5] - 380) < 1.5 && rc[8] === rc[0] && rc[9] === rc[1], "o retângulo fica do tamanho arrastado e fecha no primeiro canto", rc);
  const q = await gpt(a, 300, 300);
  await a.mouse.move(q.x, q.y); await a.mouse.down(); await a.mouse.up(); await sleep(400);
  ok(strokes().length === 6 && (await G(a)).paths === 6, "clique sem arrastar não cria forma");
  await a.screenshot({ path: S + "t46_formas.png" });
  await p.screenshot({ path: S + "t46_apresentador.png" });
  // ---------------------------------------------------------------- caneta que some
  await a.click("#gTmp");
  await drag(a, [300, 150], [400, 200]);
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 7);
  ok(/6 riscos/.test((await panel()).sub) && strokes().some((s) => s.x === 1), "a caneta que some aparece para todos, mas não conta como risco", (await panel()).sub);
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 6, null, 9000);
  await until(a, () => document.querySelectorAll("#gOv path").length === 6, null, 9000);
  await sleep(500);
  ok(strokes().length === 6 && !strokes().some((s) => s.x), "depois de alguns segundos ela some da tela de todos e do serviço", strokes().length);

  // ---------------------------------------------------------------- outro convidado; borracha só nos próprios riscos
  const ctxB = await newCtx({ width: 390, height: 780 }, true);
  const b = watch(await ctxB.newPage(), "Bruno");
  await enter(b, link, "Bruno");
  let gb = await G(b);
  ok(gb.color !== colorA && gb.tool === "move", "Bruno entra pelo celular com outra cor, também em Mover", [gb.color, colorA]);
  await b.tap("#gPen");
  const tb = async (x, y, type, id = 5) => { const s = await gpt(b, x, y); await b.dispatchEvent("#gStage", type, { pointerId: id, pointerType: "touch", clientX: s.x, clientY: s.y, buttons: type === "pointerup" ? 0 : 1, bubbles: true }); };
  await tb(100, 450, "pointerdown"); for (let k = 1; k <= 6; k++) await tb(100 + k * 20, 450, "pointermove"); await tb(220, 450, "pointerup");
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 7);
  // o nome de quem riscou aparece ao lado do ponto em que parou, por 2 segundos (para os outros, não para ele)
  await until(p, () => document.querySelectorAll(".ov .meet-tag").length === 1);
  const tag = await p.evaluate(() => { const g = document.querySelector(".ov .meet-tag"), r = g.querySelector("rect"), t = g.querySelector("text"); return { name: t.textContent, fill: r.getAttribute("fill"), x: +r.getAttribute("x"), y: +r.getAttribute("y"), w: +r.getAttribute("width"), h: +r.getAttribute("height"), tw: t.getBBox().width, tx: +t.getAttribute("x") }; });
  ok(tag.name === "Bruno" && tag.fill === gb.color && tag.x > 220 && tag.x < 240 && tag.y < 450 && tag.y > 420 && tag.tx + tag.tw < tag.x + tag.w, "quando o Bruno para de riscar, o nome dele aparece num retângulo ao lado do ponto em que parou", tag);
  await until(a, () => document.querySelectorAll("#gOv .tag").length === 1);
  await p.screenshot({ path: S + "t46_nome.png" });
  ok((await a.textContent("#gOv .tag text")) === "Bruno" && (await b.evaluate(() => document.querySelectorAll("#gOv .tag").length)) === 0, "os outros convidados também veem o nome; quem riscou não vê o próprio");
  const tg0 = Date.now();
  await until(p, () => !document.querySelector(".ov .meet-tag"), null, 6000);
  await until(a, () => !document.querySelector("#gOv .tag"), null, 6000);
  ok(Date.now() - tg0 < 3200, "o nome some sozinho depois de 2 segundos", Date.now() - tg0);
  // o apresentador corrige o nome de um convidado
  await p.click("#meetPanel .meet-name >> text=Bruno"); await p.waitForTimeout(200);
  ok(/Nome do convidado/.test(await p.textContent(".dialog")) && (await p.inputValue(".dialog input.field")) === "Bruno", "clicar no nome, no painel, deixa o apresentador corrigir");
  await p.fill(".dialog input.field", "Bruno Lima"); await p.click(".dialog button >> text=Salvar");
  await until(b, () => window.__guest.name === "Bruno Lima");
  await until(p, () => [...document.querySelectorAll("#meetPanel .meet-name")].some((n) => n.textContent === "Bruno Lima"));
  ok((await panel()).users.join() === "Ana,Bruno Lima" && /Bruno Lima/.test(await b.evaluate(() => document.getElementById("gMe").textContent)), "o nome corrigido vale no painel e na tela do próprio convidado", (await panel()).users);
  await a.click("#gErase");
  let e = await gpt(a, 160, 450); await a.mouse.click(e.x, e.y); await sleep(400);
  ok(strokes().length === 7, "a borracha não apaga o risco de outro convidado");
  e = await gpt(a, 150, 150); await a.mouse.click(e.x, e.y);
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 6);
  ok(strokes().length === 6 && !strokes().some((s) => s.u === uidA && Math.abs(s.w - st[0].w) < 0.01), "a borracha apaga o risco em que o convidado tocar (só o dele)");
  // pinça com dois dedos no celular: dá zoom e não risca
  const sb = await b.evaluate(() => { const r = document.getElementById("gStage").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const fin = (id, x, y, type) => b.dispatchEvent("#gStage", type, { pointerId: id, pointerType: "touch", clientX: x, clientY: y, buttons: type === "pointerup" ? 0 : 1, bubbles: true });
  const s0 = (await G(b)).fit.s;
  await fin(11, sb.x - 40, sb.y, "pointerdown"); await fin(11, sb.x - 44, sb.y, "pointermove"); await fin(12, sb.x + 40, sb.y, "pointerdown");
  for (let k = 1; k <= 6; k++) { await fin(11, sb.x - 40 - k * 12, sb.y, "pointermove"); await fin(12, sb.x + 40 + k * 12, sb.y, "pointermove"); }
  await fin(11, sb.x - 112, sb.y, "pointerup"); await fin(12, sb.x + 112, sb.y, "pointermove"); await fin(12, sb.x + 112, sb.y, "pointerup");
  await sleep(500);
  gb = await G(b);
  ok(gb.fit.s > s0 * 2 && !gb.follow && strokes().length === 6, "pinça com dois dedos dá zoom e não deixa risco", [s0, gb.fit.s, strokes().length]);
  await b.screenshot({ path: S + "t46_celular.png" });

  // ---------------------------------------------------------------- trava de desenho por convidado
  await p.click("#meetPanel .meet-user >> text=Ana >> xpath=.. >> .meet-pen");
  await until(a, () => document.getElementById("gPen").disabled);
  ga = await G(a); gb = await G(b);
  ok(!ga.pen && !ga.shape && ga.note && ga.tool === "move" && gb.pen && !gb.note && sess().users[uidA].mute === 1, "travar o desenho só da Ana: a Ana perde as canetas e é avisada; o Bruno continua desenhando", [ga.pen, ga.note, gb.pen]);
  ok((await p.getAttribute("#meetPanel .meet-user >> text=Ana >> xpath=.. >> .meet-pen", "aria-pressed")) === "false", "no painel, a caneta da Ana aparece travada");
  await p.screenshot({ path: S + "t46_painel.png" });
  await p.click("#meetPanel .meet-user >> text=Ana >> xpath=.. >> .meet-pen");
  await until(a, () => !document.getElementById("gPen").disabled);
  ok(!(await G(a)).note, "liberando, a Ana volta a poder desenhar");
  // ---------------------------------------------------------------- limpar os riscos de um convidado só
  await p.click("#meetClearBtn"); await p.waitForTimeout(200);
  const items = await p.evaluate(() => [...document.querySelectorAll(".menu [role=menuitem], .menu .menu-item, .menu button")].map((n) => n.textContent.trim()));
  ok(items.some((t) => /Riscos dos convidados \(6\)/.test(t)) && items.some((t) => /Só os de Ana \(5\)/.test(t)) && items.some((t) => /Só os de Bruno Lima \(1\)/.test(t)) && items.some((t) => /Tudo, incluindo os meus desenhos/.test(t)), "Limpar: os riscos dos convidados, os de um convidado só, ou tudo incluindo os do apresentador", items);
  await p.click(".menu >> text=Só os de Bruno Lima (1)"); await p.waitForTimeout(200);
  await p.click(".dialog button >> text=Apagar");
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 5);
  ok(strokes().length === 5 && strokes().every((s) => s.u === uidA), "apagou só os do Bruno; os da Ana ficaram");

  // ---------------------------------------------------------------- sai e volta: mesma pessoa, mesma cor
  await a.close();
  a = watch(await ctxA.newPage(), "Ana (voltou)");
  await a.goto(link + "&teste");
  await until(a, () => window.__guest && window.__guest.joined && !document.getElementById("gSheet").hidden);
  ga = await G(a);
  ok(!ga.join && ga.color === colorA && ga.uid === uidA && (await panel()).users.length === 2, "a Ana fecha a página e abre o link de novo: entra direto, com a mesma cor, sem virar outra pessoa", [ga.color, colorA, (await panel()).users]);
  // mesmo depois de sair da lista do apresentador (ficou muito tempo fora)
  await a.close();
  await p.evaluate((id) => window.__meet.chan.del("/users/" + id), uidA);
  await until(p, () => document.querySelectorAll("#meetPanel .meet-user").length === 1);
  a = watch(await ctxA.newPage(), "Ana (voltou de novo)");
  await a.goto(link + "&teste");
  await until(a, () => !document.getElementById("gJoin").hidden);
  ok((await G(a)).name === "Ana", "depois de muito tempo fora, o nome já vem preenchido");
  await a.click("#gForm button");
  await until(a, () => window.__guest.joined && !document.getElementById("gSheet").hidden);
  ga = await G(a);
  ok(ga.color === colorA && ga.uid === uidA, "e a cor continua a mesma", [ga.color, colorA]);

  // ---------------------------------------------------------------- gravar no PDF: formas com os cantos certos
  const objs0 = (await objects(p, 0)).length;
  await p.click("#meetPanel button >> text=Encerrar…"); await p.waitForTimeout(250);
  ok(/5 riscos/.test(await p.textContent(".dialog")), "ao encerrar, conta os riscos que ficam");
  await p.click(".dialog button >> text=Gravar no PDF");
  await until(p, () => !window.__meet.on && !document.getElementById("meetPanel"));
  await idle(p);
  const pens = (await objects(p, 0)).filter((o) => o.kind === "pen" && o.props && o.props.layer === "Reunião");
  const np = pens.map((o) => o.props.pts.length).sort((x, y) => x - y);
  ok(pens.length === 5 && (await objects(p, 0)).length === objs0 + 5 && np.join() === "2,2,5,5,49" && pens.filter((o) => o.props.smooth === false).length === 4,
    "os riscos e as formas entram no PDF; as formas sem arredondar os cantos", [np, pens.map((o) => o.props.smooth)]);
  await until(a, () => !document.getElementById("gEnd").hidden);
  await sleep(400);
  ok(JSON.stringify(fake.tree) === "{}", "ao encerrar, nada fica no serviço", Object.keys(fake.tree));
  await p.screenshot({ path: S + "t46_gravado.png" });

  // ---------------------------------------------------------------- Minha sala: o link é sempre o mesmo
  await openMeet("room");
  let pn = await panel();
  const room = pn.link, rcode = /[?&]s=([a-z0-9]+)/.exec(room)[1];
  const sess2 = () => (fake.tree.r || {})[rcode] || {};
  ok(/sala=1/.test(room) && rcode !== code && /sempre o mesmo/.test(pn.label), "Minha sala: o link leva a marca de sala e o painel avisa que é fixo", [room, pn.label]);
  await p.click("#meetPanel button >> text=Encerrar…"); await p.waitForTimeout(250);
  await p.click(".dialog button >> text=Encerrar");
  await until(p, () => !window.__meet.on);
  await sleep(300);
  // o convidado abre o link da sala antes de a reunião começar
  const ctxC = await newCtx({ width: 1000, height: 700 });
  const c = watch(await ctxC.newPage(), "Carla");
  await c.goto(room + "&teste");
  await until(c, () => !document.getElementById("gHint").hidden);
  let gc = await G(c);
  ok(/ainda não começou/.test(gc.hint) && gc.state === "aguardando" && !gc.join && (await c.locator("#gEnd").isHidden()), "sala fechada: a página do convidado espera, em vez de dizer que acabou", [gc.hint, gc.state]);
  await c.screenshot({ path: S + "t46_sala_espera.png" });
  await p.click("#meetBtn"); await p.waitForTimeout(300);
  const again = await p.evaluate(() => ({ room: document.querySelector('.dialog input[value="room"]').checked, swap: !document.querySelector(".dialog .meet-swap").hidden }));
  ok(again.room && again.swap, "na próxima vez, a escolha fica em Minha sala e aparece o Trocar o link", again);
  await p.click(".dialog button >> text=Abrir a sessão");
  await until(p, () => window.__meet.on && !!window.__meet.imgKey);
  ok((await panel()).link === room, "abrindo a sala de novo, o link é o mesmo", [(await panel()).link, room]);
  await until(c, () => !document.getElementById("gJoin").hidden);
  ok(true, "quem estava esperando recebe o convite para entrar, sem recarregar");
  await c.fill("#gName", "Carla"); await c.click("#gForm button");
  await until(c, () => window.__guest.joined && !document.getElementById("gSheet").hidden);
  await until(p, () => document.querySelectorAll("#meetPanel .meet-user").length === 1);
  // ---------------------------------------------------------------- Limpar › Tudo, incluindo os meus desenhos
  const before = (await objects(p, 0)).length;          // já estão no PDF os 5 riscos gravados na primeira reunião
  await c.click("#gPen"); await drag(c, [120, 500], [240, 540]);
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 1);
  await p.evaluate(() => EQP.objAdd(0, { kind: "rect", rect: [300, 480, 380, 540], color: [0.84, 0.1, 0.12], width: 2 }, null));
  await p.evaluate(() => EQP.objAdd(0, { kind: "arrow", a: [300, 560], b: [380, 600], color: [0.84, 0.1, 0.12], width: 2 }, null));
  await idle(p);
  ok((await objects(p, 0)).length === before + 2, "o apresentador desenha um retângulo e uma seta durante a reunião");
  await p.click("#meetClearBtn"); await p.waitForTimeout(200);
  await p.click(".menu >> text=Tudo, incluindo os meus desenhos"); await p.waitForTimeout(200);
  ok(/desde que abriu a reunião/.test(await p.textContent(".dialog")) && /voltam com Desfazer/.test(await p.textContent(".dialog")), "antes de apagar tudo, explica o que sai e o que volta com Desfazer");
  await p.click(".dialog button >> text=Apagar tudo");
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 0);
  await idle(p); await sleep(300);
  const after = await objects(p, 0);
  ok(after.length === before && after.filter((o) => o.props && o.props.layer === "Reunião").length === 5 && !(sess2().strokes), "Tudo: somem o risco da convidada e os desenhos feitos pelo apresentador na reunião; o que já estava no PDF fica", [before, after.length]);
  await until(c, () => document.querySelectorAll("#gOv path").length === 0);
  await p.keyboard.press("Control+z"); await idle(p);
  ok((await objects(p, 0)).length === before + 2, "um Desfazer traz de volta os desenhos do apresentador (os dois de uma vez)");
  await p.click("#meetPanel button >> text=Encerrar…"); await p.waitForTimeout(250);
  await p.click(".dialog button >> text=Encerrar");
  await until(c, () => !document.getElementById("gEnd").hidden);
  ok(/link fixo da sala/.test(await c.textContent("#gEndText")), "no fim, o convidado é lembrado de que o link da sala continua valendo");
  await until(p, () => !window.__meet.on);
  // trocar o link da sala
  await p.click("#meetBtn"); await p.waitForTimeout(300);
  await p.click(".dialog .meet-swap"); await p.waitForTimeout(150);
  ok(/antigo não vale mais/.test(await p.textContent(".dialog .meet-swap")), "Trocar o link da minha sala avisa que o antigo deixou de valer");
  await p.click(".dialog button >> text=Abrir a sessão");
  await until(p, () => window.__meet.on && !!window.__meet.imgKey);
  const room2 = (await panel()).link;
  ok(room2 !== room && /sala=1/.test(room2), "depois de trocar, a sala tem outro link", [room, room2]);
  await p.click("#meetPanel button >> text=Encerrar…"); await p.waitForTimeout(250);
  await p.click(".dialog button >> text=Encerrar");
  await until(p, () => !window.__meet.on);
  await sleep(400);
  ok(JSON.stringify(fake.tree) === "{}", "nada fica no serviço depois das reuniões da sala", Object.keys(fake.tree));
  // idiomas: a página do convidado sai no idioma do navegador de quem entra (ou ?lang=)
  const ctxL = await browser.newContext({ viewport: { width: 900, height: 700 }, locale: "de-DE" }), gl = await ctxL.newPage();
  await gl.goto(base + "reuniao/"); await gl.waitForTimeout(500);
  const gde = await gl.evaluate(() => [document.documentElement.lang, document.getElementById("gEndTitle").textContent, document.querySelector("#gPen span").textContent, document.getElementById("gZout").title]);
  await gl.goto(base + "reuniao/?lang=es"); await gl.waitForTimeout(500);
  const ges = await gl.evaluate(() => [document.documentElement.lang, document.getElementById("gEndTitle").textContent]);
  ok(gde[0] === "de" && gde[1] === "Unvollständiger Link" && gde[2] === "Stift" && /Strg/.test(gde[3]) && ges[0] === "es" && ges[1] === "Enlace incompleto", "página do convidado no idioma do navegador (alemão) e por ?lang= (espanhol)", [gde, ges]);
  await ctxL.close();
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
for (const [who, list] of allErrs) { const bad = list.filter((e) => !/favicon|DevTools|Download the React/.test(e)); ok(bad.length === 0, "sem erros no console (" + who + ")", bad.slice(0, 4)); }
const fl = report();
await browser.close(); await fake.stop();
process.exit(fl ? 1 : 0);
