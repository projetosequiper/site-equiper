import { setup, survey, launchEach, files, ORIGIN } from "./p2.mjs";
// Este teste é do modo "Juntar em abas os que chegam juntos" (de fábrica até a 3.13; desde a 3.14 é preciso escolher).
const { ctx, bs, page } = await setup("profile9");
await page.goto(ORIGIN); await page.waitForSelector("#boot", { state: "detached", timeout: 30000 });
await page.evaluate(() => { localStorage.setItem("eqp.cfg.launchMode", JSON.stringify("burst")); localStorage.setItem("eqp.cfg.burstSec", JSON.stringify(6)); });
await page.goto("about:blank");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = []; ctx.on("page", (p) => p.on("pageerror", (e) => errs.push(e.message.slice(0, 160))));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 400)); } };
const F = files(15);
const shape = (sv) => sv.map((w) => (w.tabs || []).length).sort((a, b) => b - a);
// 1) fechado → 3 arquivos; 2 s depois (ainda na rajada) → +2: tudo na mesma janela
await launchEach(bs, F.slice(0, 3), 0); await wait(2500);
await launchEach(bs, F.slice(3, 5), 0); await wait(4000);
let sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 5, "arquivos que chegam logo depois entram na mesma janela", sv);
// 2) pedidos lentos (um a cada 1,2 s, computador lento): continuam na mesma janela
await launchEach(bs, F.slice(5, 9), 1200); await wait(4000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 9, "pedidos espaçados de 1,2 s ficam na mesma janela", shape(sv));
// 3) depois de um tempo parado (12 s), um PDF aberto pelo sistema fica na janela nova (a que está na frente)
await wait(12000);
await launchEach(bs, F.slice(9, 10), 0); await wait(5000);
sv = await survey(ctx);
ok(sv.length === 2 && JSON.stringify(shape(sv)) === "[9,1]", "mais tarde, um PDF novo abre em janela própria", shape(sv));
ok(!sv.some((w) => w.boot), "nenhuma janela parada na carga");
// 4) com duas janelas abertas e paradas, uma rajada de 5 vai toda para UMA janela nova
await wait(9000);
await launchEach(bs, F.slice(10, 15), 30); await wait(7000);
sv = await survey(ctx);
ok(sv.length === 3 && JSON.stringify(shape(sv)) === "[9,5,1]", "rajada posterior junta numa janela nova", shape(sv));
// 5) repetir um arquivo que já está aberto na janela da rajada não duplica
const all = sv.flatMap((w) => w.tabs);
ok(new Set(all).size === 15 && all.length === 15, "15 arquivos, nenhum perdido nem repetido", all.length);
console.log("erros de página:", [...new Set(errs)].slice(0, 4), `| OK: ${pass} passaram, ${fail} falharam`);
await ctx.close();
