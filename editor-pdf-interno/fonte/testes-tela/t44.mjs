// 3.45 (só na interna): Reunião — o apresentador abre a sessão no editor, dois convidados entram pela página leve (um no
// computador, outro no celular), riscam e apontam; a vista acompanha o apresentador; pausa em outra aba; tirar convidado;
// encerrar gravando os riscos no PDF. O serviço é o servidor de teste que imita o Firebase (test/fake-rtdb.mjs).
import { start, open, idle, objects, ok, report, S } from "./lib.mjs";
import { startFake } from "../test/fake-rtdb.mjs";
const PORT = 9911, fake = await startFake(PORT);
const { browser, ctx, page: p, errs } = await start();
const base = (process.env.EQP_URL || "http://localhost:8765/");
const allErrs = [["apresentador", errs]];
const guest = async (viewport, touch) => {
  const c = await browser.newContext({ viewport, hasTouch: !!touch, isMobile: !!touch, locale: "pt-BR" });
  const g = await c.newPage(), e = [];
  g.on("console", (m) => { if (m.type() === "error") e.push(m.text()); });
  g.on("pageerror", (x) => e.push("pageerror: " + x.message));
  allErrs.push(["convidado " + viewport.width, e]);
  return g;
};
const meet = () => p.evaluate(() => { const M = window.__meet; return { on: M.on, paused: M.paused, code: M.code, link: (document.querySelector("#meetPanel .meet-link input") || {}).value, panel: !!document.getElementById("meetPanel") && !document.getElementById("meetPanel").hidden,
  users: [...document.querySelectorAll("#meetPanel .meet-user")].map((n) => n.textContent.replace(/\s+/g, " ").trim()), sub: (document.querySelector("#meetPanel .meet-sub") || {}).textContent, badge: (document.querySelector("#meetBtn .meet-n") || {}).textContent,
  strokes: [...document.querySelectorAll(".ov .meet-st")].map((n) => ({ c: n.getAttribute("stroke"), w: +n.getAttribute("stroke-width"), d: n.getAttribute("d") })), ptrs: [...document.querySelectorAll(".ov .meet-ptr text")].map((n) => n.textContent) }; });
const gst = (g) => g.evaluate(() => { const G = window.__guest, sh = document.getElementById("gSheet"), r = sh.getBoundingClientRect(); return { joined: G.joined, ended: G.ended, state: document.getElementById("gState").textContent, sheet: !sh.hidden, rect: [r.left, r.top, r.width, r.height], view: G.view, fit: G.fit, color: G.color, tool: G.tool,
  img: (document.getElementById("gImg").src || "").length, det: !document.getElementById("gDet").hidden, hint: document.getElementById("gHint").hidden ? "" : document.getElementById("gHint").textContent, paths: document.querySelectorAll("#gOv path").length, labels: [...document.querySelectorAll("#gOv text")].map((n) => n.textContent),
  pen: !document.getElementById("gPen").disabled, end: document.getElementById("gEnd").hidden ? "" : document.getElementById("gEndTitle").textContent, promo: !document.getElementById("gPromo").hidden, title: document.getElementById("gFile").textContent, host: document.getElementById("gHost").textContent, join: !document.getElementById("gJoin").hidden }; });
const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 15000 });
/** Ponto da folha (pt) → posição na tela do convidado. */
const gpt = (g, x, y) => g.evaluate(([x, y]) => { const r = document.getElementById("gSheet").getBoundingClientRect(), v = window.__guest.view; return { x: r.left + x / v.w * r.width, y: r.top + y / v.h * r.height }; }, [x, y]);
try {
  // o serviço de verdade está no programa montado e na página do convidado (endereço mandado pelo usuário em 23/12/2026)
  const real = "https://equiper-studio-reuniao-default-rtdb.firebaseio.com";
  const built = await p.evaluate(async () => ({ app: EQP.BRAND.meet && EQP.BRAND.meet.db, guest: await (await fetch("reuniao/index.html")).text() }));
  ok(built.app === real && built.guest.includes(JSON.stringify(real).slice(1, -1)), "o endereço do serviço está no editor e na página do convidado", built.app);
  // sem o serviço configurado (?meet=nenhum): o botão avisa e não abre nada
  await p.goto(base + "?teste&meet=nenhum"); await p.waitForFunction(() => window.EQP && window.__meet);
  ok(await open(p, "branco_a4.pdf"), "abre um PDF"); await idle(p);
  await p.click("#meetBtn"); await p.waitForTimeout(250);
  ok(/ainda não foi configurado/.test(await p.textContent(".dialog")) && !(await p.evaluate(() => window.__meet.on)), "sem o serviço configurado, o botão Reunião só avisa");
  await p.keyboard.press("Escape");
  await p.goto(base + "?teste&meetdb=http://localhost:" + PORT);
  await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  ok(!(await p.locator("#meetBtn").isHidden()), "a versão interna tem o botão Reunião na barra de cima");
  ok(await open(p, "doc_a4.pdf"), "abre um PDF de várias folhas"); await idle(p);
  const pages = await p.evaluate(() => EQP.Doc.count);
  // abrir a sessão
  await p.click("#meetBtn"); await p.waitForTimeout(300);
  const dlg = (await p.textContent(".dialog")).replace(/\s+/g, " ");
  ok(/desenham nela, ao vivo/.test(dlg) && /imagem da folha que está na sua tela sai deste computador/.test(dlg) && /Ao encerrar, tudo é apagado/.test(dlg), "antes de abrir, avisa o que sai do computador", dlg.slice(0, 200));
  await p.fill(".dialog input[aria-label='Seu nome']", "Júlio");
  await p.click(".dialog button >> text=Abrir a sessão");
  await until(p, () => window.__meet.on && !!window.__meet.imgKey);
  let m = await meet();
  const sess = () => fake.tree.r && fake.tree.r[m.code];
  ok(m.on && m.panel && /\/reuniao\/\?s=[a-z0-9]{20}/.test(m.link) && sess() && sess().meta.host === "Júlio" && sess().meta.title === "doc_a4.pdf" && sess().view.n === pages && /^data:image\/(webp|jpeg);base64,/.test(sess().img.d),
    "sessão aberta: painel com o link; no serviço estão o cabeçalho, a vista e a imagem da folha", [m.link, sess() && Object.keys(sess())]);
  ok(sess().img.d.length < 1.6e6 && sess().img.w >= 1300, "a imagem da folha vai num tamanho razoável", [sess().img.d.length, sess().img.w, sess().img.h]);
  await p.screenshot({ path: S + "t44_painel.png" });
  // convidada no computador
  const a = await guest({ width: 1280, height: 800 });
  await a.goto(m.link + "&teste");
  await until(a, () => !document.getElementById("gJoin").hidden);
  let ga = await gst(a);
  ok(ga.join && ga.title === "doc_a4" && /com Júlio/.test(ga.host), "a convidada abre o link e vê de quem é a reunião, antes de entrar", [ga.title, ga.host]);
  await a.fill("#gName", "Ana"); await a.click("#gForm button");
  await until(a, () => window.__guest.joined && !document.getElementById("gSheet").hidden && document.getElementById("gImg").naturalWidth > 0);
  await until(p, () => document.querySelectorAll("#meetPanel .meet-user").length === 1);
  ga = await gst(a); m = await meet();
  ok(ga.sheet && ga.state === "ao vivo" && ga.pen && ga.tool === "move" && m.users.length === 1 && /^Ana/.test(m.users[0]) && m.badge === "1" && /1 na reunião/.test(m.sub), "Ana entra: vê a folha; o apresentador vê a Ana na lista", [ga.state, m.users, m.sub]);
  // a parte que a convidada vê é a que o apresentador vê
  const vis = await p.evaluate(() => { const i = EQP.View.page, pg = EQP.Doc.pages[i], vr = document.getElementById("viewer").getBoundingClientRect(), r = EQP.PV[i].el.getBoundingClientRect(), s = EQP.View.S(); return [Math.max(0, (vr.left - r.left) / s), Math.max(0, (vr.top - r.top) / s), Math.min(pg.w, (vr.right - r.left) / s), Math.min(pg.h, (vr.bottom - r.top) / s)]; });
  ok(ga.view.r.every((v, k) => Math.abs(v - vis[k]) < 1.5), "a convidada recebe a mesma parte da folha que está na tela do apresentador", [ga.view.r, vis]);
  // Ana risca: aparece no apresentador, no mesmo lugar da folha
  const v0 = ga.view.r, cx = (v0[0] + v0[2]) / 2, cy = (v0[1] + v0[3]) / 2;
  const q1 = await gpt(a, cx - 60, cy - 30), q2 = await gpt(a, cx + 40, cy + 20);
  await a.click("#gPen");                                   // o convidado entra em Mover (3.47): para riscar, escolhe a caneta
  await a.mouse.move(q1.x, q1.y); await a.mouse.down();
  for (let k = 1; k <= 12; k++) { await a.mouse.move(q1.x + (q2.x - q1.x) * k / 12, q1.y + (q2.y - q1.y) * k / 12); await a.waitForTimeout(25); }
  const t0 = Date.now(); await a.mouse.up();
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 1);
  m = await meet();
  const d = m.strokes[0].d.match(/-?[\d.]+/g).map(Number), n = d.length;
  ok(m.strokes[0].c === ga.color && Math.abs(d[0] - (cx - 60)) < 2 && Math.abs(d[1] - (cy - 30)) < 2 && Math.abs(d[n - 2] - (cx + 40)) < 2 && Math.abs(d[n - 1] - (cy + 20)) < 2 && n >= 12,
    "o risco da Ana aparece na folha do apresentador, na cor dela e no mesmo lugar", [m.strokes[0].c, d.slice(0, 2), d.slice(-2), cx, cy]);
  await until(p, () => /1 risco/.test(document.querySelector("#meetPanel .meet-sub").textContent));
  ok((await gst(a)).paths === 1 && Date.now() - t0 < 4000, "a Ana continua vendo o próprio risco, um só");
  // convidado no celular: entra com outra cor e aponta
  const b = await guest({ width: 390, height: 780 }, true);
  await b.goto(m.link + "&teste");
  await until(b, () => !document.getElementById("gJoin").hidden);
  await b.fill("#gName", "Bruno"); await b.tap("#gForm button");
  await until(b, () => window.__guest.joined && !document.getElementById("gSheet").hidden && document.querySelectorAll("#gOv path").length === 1);
  let gb = await b.evaluate(() => ({ color: window.__guest.color, paths: document.querySelectorAll("#gOv path").length, bar: !document.getElementById("gBar").hidden }));
  ok(gb.color !== ga.color && gb.paths === 1 && gb.bar, "Bruno entra pelo celular com outra cor e já vê o risco da Ana", gb);
  await b.tap("#gPtr");
  const qb = await b.evaluate(() => { const r = document.getElementById("gSheet").getBoundingClientRect(), s = document.getElementById("gStage").getBoundingClientRect(); return { x: Math.max(r.left, s.left) + 60, y: Math.max(r.top, s.top) + 90 }; });
  await b.dispatchEvent("#gStage", "pointerdown", { pointerId: 7, pointerType: "touch", clientX: qb.x, clientY: qb.y, buttons: 1, bubbles: true });
  await b.dispatchEvent("#gStage", "pointermove", { pointerId: 7, pointerType: "touch", clientX: qb.x + 12, clientY: qb.y + 8, buttons: 1, bubbles: true });
  await until(p, () => document.querySelectorAll(".ov .meet-ptr").length === 1);
  await until(a, () => document.querySelectorAll("#gOv text").length === 1);
  m = await meet();
  ok(m.ptrs.join() === "Bruno" && (await gst(a)).labels.join() === "Bruno" && m.strokes.length === 1 && m.badge === "2", "Bruno aponta sem riscar: o nome dele aparece no apresentador e na Ana", [m.ptrs, m.badge]);
  await p.screenshot({ path: S + "t44_apresentador.png" });
  await b.screenshot({ path: S + "t44_celular.png" });
  await b.dispatchEvent("#gStage", "pointerup", { pointerId: 7, pointerType: "touch", clientX: qb.x + 12, clientY: qb.y + 8, bubbles: true });
  // a convidada recarrega a página: volta direto para a reunião, com o mesmo nome e a mesma cor
  await a.reload();
  await until(a, () => window.__guest && window.__guest.joined && !document.getElementById("gSheet").hidden && document.querySelectorAll("#gOv path").length === 1);
  const ga2 = await gst(a);
  ok(!ga2.join && ga2.color === ga.color && (await meet()).users.length === 2, "recarregar a página do convidado não pede o nome de novo nem cria outro participante", [ga2.join, ga2.color]);
  // o apresentador amplia: os convidados acompanham e recebem o detalhe nítido
  const before = (await gst(a)).fit.s;
  await p.evaluate(() => { const v = document.getElementById("viewer"), r = v.getBoundingClientRect(); EQP.setZoom(EQP.View.zoom * 4, r.left + r.width / 2, r.top + r.height / 2); });
  await until(a, (s0) => window.__guest.fit && window.__guest.fit.s > s0 * 2.5 && !document.getElementById("gDet").hidden, before);
  ga = await gst(a);
  ok(ga.fit.s > before * 2.5 && ga.det && sess().det && /^data:image/.test(sess().det.d) && ga.paths === 1, "o apresentador amplia: a convidada acompanha e recebe o detalhe mais nítido da parte ampliada", [before, ga.fit.s, ga.det]);
  await a.screenshot({ path: S + "t44_convidada.png" });
  // Folha inteira (deixa de seguir); o botão Seguir volta para a vista do apresentador
  await a.click("#gFit"); await a.waitForTimeout(450);
  let g2 = await gst(a);
  ok(g2.fit.s < ga.fit.s / 2 && g2.rect[2] <= 1280 && g2.rect[3] <= 800 && /^Seguir o/.test(await a.textContent("#gFollow")), "o convidado pode ver a folha inteira em vez de seguir", [g2.fit.s, g2.rect]);
  await a.click("#gFollow"); await a.waitForTimeout(450);
  ok(Math.abs((await gst(a)).fit.s - ga.fit.s) < ga.fit.s * 0.02 && /^Seguindo/.test(await a.textContent("#gFollow")), "Seguir o apresentador volta para a parte que ele está mostrando");
  // o apresentador muda de folha
  await p.evaluate(() => EQP.goToPage(1)); await p.waitForTimeout(300);
  await until(a, () => window.__guest.view && window.__guest.view.p === 1 && !document.getElementById("gSheet").hidden && document.querySelectorAll("#gOv path").length === 0);
  ok(sess().img.p === 1 && (await gst(a)).paths === 0, "mudou de folha: os convidados passam para a folha nova (o risco ficou na folha 1)");
  await p.evaluate(() => { EQP.goToPage(0); }); await p.waitForTimeout(300);
  await until(a, () => window.__guest.view && window.__guest.view.p === 0 && document.querySelectorAll("#gOv path").length === 1);
  // o apresentador edita a folha: a imagem dos convidados é refeita
  const rev0 = sess().img.rev;
  await p.evaluate(() => EQP.objAdd(0, { kind: "rect", rect: [60, 60, 160, 120], color: [0.84, 0.1, 0.12], width: 2 }, null));
  await until(p, (r) => window.__meet.imgKey.endsWith(":" + (r + 1)), rev0);
  ok(sess().img.rev === rev0 + 1, "o apresentador desenha na folha: a imagem vai de novo para os convidados", [rev0, sess().img.rev]);
  // outra aba: pausa; de volta: continua
  await open(p, "prancha_A0.pdf"); await idle(p);
  await until(p, () => window.__meet.paused);
  await until(a, () => !document.getElementById("gHint").hidden && /outro arquivo/.test(document.getElementById("gHint").textContent));
  m = await meet();
  ok(m.paused && m.strokes.length === 0 && /em pausa/.test(await p.textContent("#meetPanel")), "em outro arquivo a reunião fica em pausa e os convidados são avisados");
  await p.click("#tabs .tab >> nth=0"); await idle(p);
  await until(p, () => !window.__meet.paused);
  await until(a, () => !document.getElementById("gSheet").hidden && document.querySelectorAll("#gOv path").length === 1);
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 1);
  ok(true, "de volta à aba da reunião, tudo continua (folha e risco)");
  // Bruno risca com o dedo; a Ana desfaz o dela
  await b.tap("#gPen");
  const sb = await b.evaluate(() => { const r = document.getElementById("gSheet").getBoundingClientRect(), s = document.getElementById("gStage").getBoundingClientRect(); return { x: Math.max(r.left, s.left) + 80, y: Math.max(r.top, s.top) + 140 }; });
  await b.dispatchEvent("#gStage", "pointerdown", { pointerId: 9, pointerType: "touch", clientX: sb.x, clientY: sb.y, buttons: 1, bubbles: true });
  for (let k = 1; k <= 8; k++) await b.dispatchEvent("#gStage", "pointermove", { pointerId: 9, pointerType: "touch", clientX: sb.x + k * 9, clientY: sb.y + k * 5, buttons: 1, bubbles: true });
  await b.dispatchEvent("#gStage", "pointerup", { pointerId: 9, pointerType: "touch", clientX: sb.x + 72, clientY: sb.y + 40, bubbles: true });
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 2);
  m = await meet();
  ok(m.strokes.some((s) => s.c === gb.color) && m.strokes.some((s) => s.c === ga.color), "o risco do Bruno (com o dedo) chega na cor dele");
  await a.click("#gUndo");
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 1);
  m = await meet();
  ok(m.strokes.length === 1 && m.strokes[0].c === gb.color && (await gst(a)).paths === 1, "Desfazer tira só o risco de quem desfez");
  // travar o desenho
  await p.click("#meetPanel .meet-chk input");
  await until(a, () => document.getElementById("gPen").disabled);
  ok(!(await gst(a)).pen && sess().meta.draw === false, "o apresentador trava o desenho: a caneta do convidado desliga");
  await p.click("#meetPanel .meet-chk input");
  await until(a, () => !document.getElementById("gPen").disabled);
  // tirar um convidado
  await p.click("#meetPanel .meet-user >> text=Bruno >> xpath=.. >> .meet-kick"); await p.waitForTimeout(200);
  await p.click(".dialog button >> text=Tirar");
  await until(b, () => !document.getElementById("gEnd").hidden);
  ok(/Você saiu da reunião/.test(await b.textContent("#gEndTitle")) && (await b.locator("#gPromo").isHidden()), "o convidado tirado vê o aviso e sai");
  await until(p, () => /tirado/.test(document.querySelector("#meetPanel .meet-users").textContent));
  // encerrar gravando no PDF
  await a.click("#gPen").catch(() => {});
  const sr = await a.evaluate(() => { const r = document.getElementById("gStage").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const q3 = { x: sr.x - 60, y: sr.y + 30 }, q4 = { x: sr.x + 50, y: sr.y + 70 };
  await a.mouse.move(q3.x, q3.y); await a.mouse.down(); await a.mouse.move((q3.x + q4.x) / 2, (q3.y + q4.y) / 2); await a.mouse.move(q4.x, q4.y); await a.mouse.up();
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 2);
  const objs0 = (await objects(p, 0)).length;
  await p.click("#meetPanel button >> text=Encerrar…"); await p.waitForTimeout(250);
  ok(/2 riscos/.test(await p.textContent(".dialog")) && /camada Reunião/.test(await p.textContent(".dialog")), "ao encerrar, pergunta o que fazer com os riscos");
  await p.click(".dialog button >> text=Gravar no PDF");
  await until(p, () => !window.__meet.on && !document.getElementById("meetPanel"));
  await idle(p);
  const objs = await objects(p, 0), pens = objs.filter((o) => o.kind === "pen" && o.props && o.props.layer === "Reunião");
  ok(objs.length === objs0 + 2 && pens.length === 2 && pens.every((o) => o.props.pts.length >= 2), "os riscos entram no PDF como desenhos à mão, na camada Reunião", [objs0, objs.length, pens.length]);
  await until(a, () => !document.getElementById("gEnd").hidden);
  ga = await gst(a);
  ok(ga.end === "A reunião foi encerrada" && ga.promo && ga.state === "encerrada", "a convidada vê que a reunião acabou, com o convite para conhecer o editor", [ga.end, ga.promo]);
  await new Promise((r) => setTimeout(r, 400));
  ok(JSON.stringify(fake.tree) === "{}" && (await meet()).strokes.length === 0, "ao encerrar, nada fica no serviço e os riscos somem da camada da reunião", Object.keys(fake.tree));
  await p.keyboard.press("Control+z"); await idle(p);
  ok((await objects(p, 0)).length === objs0, "um Desfazer tira todos os riscos gravados de uma vez");
  await a.screenshot({ path: S + "t44_fim.png" });
  ok(fake.denied === 0, "nenhuma gravação foi recusada pelas regras durante a reunião", fake.denied);
  const big = fake.log.filter((l) => l.bytes > 2e6).length, total = fake.log.reduce((s, l) => s + l.bytes, 0);
  ok(big === 0, "nenhuma gravação passou de 2 MB", [big, Math.round(total / 1024) + " KB no total", fake.log.length + " gravações"]);
  console.log("  gravações no serviço:", fake.log.length, "·", Math.round(total / 1024), "KB");
  // link errado ou de reunião que não existe
  const c = await guest({ width: 900, height: 700 });
  await c.goto(base + "reuniao/?s=curto&teste");
  await until(c, () => !document.getElementById("gEnd").hidden);
  ok(/Link incompleto/.test(await c.textContent("#gEndTitle")), "link incompleto: avisa em vez de ficar esperando");
  await c.goto(base + "reuniao/?s=abcdefghjkmnpqrstuvwxyz&teste&db=http://localhost:" + PORT);
  await until(c, () => !document.getElementById("gEnd").hidden);
  ok(/não existe mais/.test(await c.textContent("#gEndTitle")), "reunião que não existe (ou já acabou): avisa");
  // canal local (abas do mesmo navegador), encerrando com Descartar
  await p.goto(base + "?teste&meet=local");
  await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await open(p, "doc_a4.pdf"); await idle(p);
  await p.click("#meetBtn"); await p.waitForTimeout(250);
  await p.click(".dialog button >> text=Abrir a sessão");
  await until(p, () => window.__meet.on && !!window.__meet.imgKey);
  const link2 = (await meet()).link;
  const l = await ctx.newPage(), le = []; l.on("pageerror", (x) => le.push(x.message)); allErrs.push(["convidado local", le]);
  await l.goto(link2 + "&teste");
  await until(l, () => !document.getElementById("gJoin").hidden);
  await l.fill("#gName", "Carla"); await l.click("#gForm button");
  await until(l, () => window.__guest.joined && !document.getElementById("gSheet").hidden && document.getElementById("gImg").naturalWidth > 0);
  const lr = await l.evaluate(() => { const r = document.getElementById("gStage").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await l.click("#gPen");
  await l.mouse.move(lr.x - 40, lr.y); await l.mouse.down(); await l.mouse.move(lr.x, lr.y + 20); await l.mouse.move(lr.x + 40, lr.y); await l.mouse.up();
  await until(p, () => document.querySelectorAll(".ov .meet-st").length === 1);
  ok(/canal=local/.test(link2), "canal local (para testar num computador só): o risco de uma aba chega na outra");
  const n0 = (await objects(p, 0)).length;
  await p.click("#meetPanel button >> text=Encerrar…"); await p.waitForTimeout(250);
  await p.click(".dialog button >> text=Descartar os riscos");
  await until(p, () => !window.__meet.on);
  await until(l, () => !document.getElementById("gEnd").hidden);
  ok((await objects(p, 0)).length === n0 && !(await p.evaluate(() => EQP.Doc.dirty)), "Descartar: o PDF fica como estava");
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
for (const [who, list] of allErrs) { const bad = list.filter((e) => !/favicon|DevTools|Download the React/.test(e)); ok(bad.length === 0, "sem erros no console (" + who + ")", bad.slice(0, 4)); }
const fl = report();
await browser.close(); await fake.stop();
process.exit(fl ? 1 : 0);
