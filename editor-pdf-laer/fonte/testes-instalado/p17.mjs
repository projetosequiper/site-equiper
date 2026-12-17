// Opção "Em abas, e o editor vem para a frente" (3.26) no programa instalado.
// Precisa de tela COM gerenciador de janelas, senão "minimizar" não existe:
//   xvfb-run -a bash -c 'openbox & sleep 1; node testes-instalado/p17.mjs'
// Sem o gerenciador, os itens sobre a janela minimizada são pulados (avisa no fim).
import { setup, survey, launchEach, files, ORIGIN } from "./p2.mjs";
const { ctx, bs } = await setup("profile17");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = []; ctx.on("page", (p) => p.on("pageerror", (e) => errs.push(e.message.slice(0, 160))));
let created = 0; ctx.on("page", () => created++);
let pass = 0, fail = 0, skipped = 0;
const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } };
const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
const closeAll = async () => { for (const p of appPages()) await p.close().catch(() => {}); await wait(1500); };
const shape = (sv) => sv.map((w) => (w.tabs || []).length).sort((a, b) => b - a);
const targets = async () => (await bs.send("Target.getTargets")).targetInfos.filter((t) => t.type === "page" && t.url.startsWith(ORIGIN));
const wins = async () => { const out = []; for (const t of await targets()) { const w = await bs.send("Browser.getWindowForTarget", { targetId: t.targetId }); out.push({ id: w.windowId, state: w.bounds.windowState }); } return out; };
const minimize = async () => { for (const w of await wins()) await bs.send("Browser.setWindowBounds", { windowId: w.id, bounds: { windowState: "minimized" } }); await wait(1500); return (await wins()).every((w) => w.state === "minimized"); };
// sem "gesto do usuário", para a página não ganhar permissões que não teria sozinha
const inPage = async (p, expr) => { const s = await ctx.newCDPSession(p); const r = await s.send("Runtime.evaluate", { expression: expr, userGesture: false, awaitPromise: true, returnByValue: true }); await s.detach(); return r.result.value; };
const active = (p) => inPage(p, `(document.title.match(/^(?:\\(\\d+ novos?\\) )?(?:• )?(.*?) — /) || [])[1] || ""`);
const link = (p) => inPage(p, `document.getElementById("manifestLink").getAttribute("href")`);
// escolhe a opção pela tela de Configurações, como a pessoa faz
const setMode = async (v) => { const p = appPages()[0]; await p.click("#cfgBtn"); await p.check(`input[name="cfg-launchMode"][value="${v}"]`); await p.getByRole("button", { name: "Fechar" }).last().click(); await wait(600); };
const F = files(15);

// --- 1) opção "sempre em abas" (era o de fábrica até a 3.26): a janela minimizada recebe a aba, mas continua minimizada (o que a opção nova resolve)
await launchEach(bs, F.slice(0, 2), 0); await wait(6000);
ok((await link(appPages()[0])) === "manifest.json", "sempre em abas a página apresenta manifest.json");
const canMin = await minimize();
if (!canMin) console.log("  (sem gerenciador de janelas: os itens da janela minimizada foram pulados)");
created = 0;
await launchEach(bs, F.slice(2, 3), 0); await wait(5000);
let sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 3, "sempre em abas: o PDF novo vira aba na janela aberta", shape(sv));
ok(created === 1, "sempre em abas: o navegador abre uma janela nova para cada pedido (ela entrega e se fecha)", created);
if (canMin) ok((await wins())[0].state === "minimized", "sempre em abas: a janela continua minimizada", await wins()); else skipped++;

// --- 2) liga a opção nas Configurações, sem fechar o editor: vale na hora
if (canMin) await bs.send("Browser.setWindowBounds", { windowId: (await wins())[0].id, bounds: { windowState: "normal" } });
await wait(800);
await setMode("front");
ok((await link(appPages()[0])) === "manifest-frente.json", "com a opção ligada a página apresenta manifest-frente.json");
await wait(4000);                                     // o navegador confere o manifesto e troca o modo do programa instalado
if (canMin) await minimize();
created = 0;
await launchEach(bs, F.slice(3, 4), 0); await wait(5000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 4, "frente: o PDF novo vira aba na janela aberta", shape(sv));
ok(created === 0, "frente: o navegador não abre janela nova (entrega direto à janela aberta)", created);
ok((await active(appPages()[0])) === "ARQ_04.pdf", "frente: a planta que chegou é a aba ativa", await active(appPages()[0]));
if (canMin) ok((await wins())[0].state !== "minimized", "frente: a janela minimizada volta para a tela", await wins()); else skipped++;
ok(!/novos?\)/.test(await appPages()[0].title()), "frente: sem aviso “(1 novo)” quando a janela veio para a frente", await appPages()[0].title());

// --- 3) vários de uma vez com o editor aberto e minimizado: entram todos, em ordem
if (canMin) await minimize();
created = 0;
await launchEach(bs, F.slice(4, 10), 0); await wait(8000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 10 && new Set(sv[0].tabs).size === 10 && !sv[0].boot, "frente: 6 de uma vez com o editor aberto entram todos", shape(sv));
ok(sv[0].tabs.slice(4).every((t, k, a) => k === 0 || t > a[k - 1]), "frente: os que chegam juntos ficam em ordem de nome", sv[0].tabs);
ok(created === 0, "frente: nenhuma janela extra", created);
if (canMin) ok((await wins())[0].state !== "minimized", "frente: a janela volta para a tela também com vários", await wins()); else skipped++;
// repetir um que já está aberto não duplica
await launchEach(bs, F.slice(5, 6), 0); await wait(4000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 10, "frente: repetir um PDF já aberto não duplica a aba", shape(sv));

// --- 4) a opção fica guardada: fechar e abrir o editor mantém o modo
await closeAll();
await launchEach(bs, F.slice(0, 1), 0); await wait(6000);
ok((await link(appPages()[0])) === "manifest-frente.json", "frente: continua ligada depois de fechar e abrir");
if (canMin) await minimize();
created = 0;
await launchEach(bs, F.slice(1, 2), 0); await wait(5000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 2 && created === 0, "frente: depois de reabrir, o PDF novo entra direto na janela aberta", { sv: shape(sv), created });
if (canMin) ok((await wins())[0].state !== "minimized", "frente: depois de reabrir, a janela volta para a tela", await wins()); else skipped++;

ok(!(await appPages()[0].isVisible("text=mandou abrir PDFs enquanto")), "frente: abrir um PDF com o editor fechado não mostra o aviso de pedidos perdidos");
// abrir pelo ícone com o editor aberto: no modo frente o navegador traz a janela que já existe, sem abrir outra
if (canMin) await minimize();
created = 0;
await bs.send("PWA.launch", { manifestId: ORIGIN }); await wait(3500);
sv = await survey(ctx);
ok(sv.length === 1 && created === 0 && sv[0].tabs.length === 2, "frente: clicar no ícone do programa com ele aberto não abre outra janela nem mexe nas abas", { sv: shape(sv), created });
if (canMin) ok((await wins())[0].state !== "minimized", "frente: clicar no ícone também traz a janela minimizada de volta", await wins()); else skipped++;
// abrir pelo ícone com o editor fechado: abre normalmente, sem aviso
await closeAll();
await bs.send("PWA.launch", { manifestId: ORIGIN }); await wait(9500);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 0 && !sv[0].boot && !(await appPages()[0].isVisible("text=mandou abrir PDFs enquanto")), "frente: aberto pelo ícone (sem arquivo) abre vazio e sem aviso", sv);
await launchEach(bs, F.slice(0, 2), 400); await wait(5000);

// --- 4b) duas janelas do editor (uma aba separada): o PDF novo entra numa delas, sem janela extra e sem travar
await appPages()[0].locator(".tab").nth(1).click({ button: "right" }); await wait(500);
await appPages()[0].getByText("Abrir em outra janela").click(); await wait(7000);
sv = await survey(ctx);
ok(sv.length === 2 && JSON.stringify(shape(sv)) === "[1,1]", "frente: aba separada em outra janela", shape(sv));
created = 0;
await launchEach(bs, F.slice(2, 3), 0); await wait(5000);
sv = await survey(ctx);
ok(sv.length === 2 && JSON.stringify(shape(sv)) === "[2,1]" && created === 0 && !sv.some((w) => w.boot), "frente, duas janelas: o PDF novo entra em uma delas, sem janela extra", { sv: shape(sv), created });

// --- 5) o preço conhecido (só mede e mostra, não reprova): editor FECHADO e vários de uma vez
for (const gap of [0, 30, 60, 90]) {
  await closeAll();
  await launchEach(bs, F.slice(0, 5), gap); await wait(8000);
  sv = await survey(ctx);
  const n = sv.flatMap((w) => w.tabs || []).length;
  ok(sv.length === 1 && !sv.some((w) => w.boot), "frente, editor fechado: uma janela só, e não fica parada na carga (o vigia recupera)", sv);
  // o programa começou? (no caso raro em que o navegador interrompe a página logo no começo, a janela fica em branco e nada roda)
  const alive = appPages()[0] ? await Promise.race([inPage(appPages()[0], "!!window.__eqpStarted").catch(() => false), wait(3000).then(() => false)]) : false;
  const hint = alive ? await appPages()[0].isVisible("text=mandou abrir PDFs enquanto") : false;
  if (n === 0 && alive) ok(hint, "frente, editor fechado: quando não chega nenhum, o editor avisa para mandar abrir de novo");
  console.log(`  (medida) frente, editor fechado, 5 de uma vez com ${gap} ms entre eles: chegaram ${n} de 5${hint ? " (com o aviso)" : ""}${alive ? "" : " — JANELA EM BRANCO (caso conhecido: a pessoa fecha e abre de novo)"}`);
}

// --- 6) com o editor aberto, o navegador ainda no modo antigo (manifesto novo inacessível): nada se perde
await closeAll();
await launchEach(bs, F.slice(0, 1), 0); await wait(6000);
await setMode("always"); await wait(4000);            // volta o programa instalado ao modo de janela nova
await ctx.route("**/manifest-frente.json", (r) => r.abort());
await setMode("front"); await wait(4000);             // opção ligada, mas o navegador não consegue ler o manifesto novo
created = 0;
await launchEach(bs, F.slice(1, 6), 0); await wait(9000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 6 && !sv[0].boot, "opção ligada com o navegador no modo antigo: os 5 entram em abas na janela aberta", { sv: shape(sv), created });
await ctx.unroute("**/manifest-frente.json");

// --- 7) desligar a opção volta ao modo sempre em abas, na hora
await setMode("always");
ok((await link(appPages()[0])) === "manifest.json", "desligada: a página volta a apresentar manifest.json");
await wait(4000);
if (canMin) await minimize();
created = 0;
await launchEach(bs, F.slice(6, 7), 0); await wait(5000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 7, "desligada: o PDF novo vira aba na janela aberta", shape(sv));
ok(created === 1, "desligada: volta a janela nova que entrega e se fecha", created);
if (canMin) ok((await wins())[0].state === "minimized", "desligada: a janela continua minimizada", await wins()); else skipped++;
// e o caso que o modo sempre em abas garante: editor fechado, vários de uma vez, todos chegam
await closeAll();
await launchEach(bs, F.slice(0, 8), 0); await wait(9000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 8 && !sv[0].boot, "desligada: editor fechado e 8 de uma vez chegam todos", shape(sv));

console.log("erros de página:", [...new Set(errs)].slice(0, 4), `| OK: ${pass} passaram, ${fail} falharam` + (skipped ? `, ${skipped} pulados (sem gerenciador de janelas)` : ""));
await ctx.close();
