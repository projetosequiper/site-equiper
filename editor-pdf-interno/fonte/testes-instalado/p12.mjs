// "Abrir com" de um .zip no programa instalado; zip + PDFs juntos; e a rajada de PDFs continua funcionando.
import { setup, survey, launchEach, files, ORIGIN, S } from "./p2.mjs";
const { ctx, bs } = await setup("profile12");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = []; ctx.on("page", (p) => p.on("pageerror", (e) => errs.push(e.message.slice(0, 160))));
const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
const closeAll = async () => { for (const p of appPages()) await p.close().catch(() => {}); await wait(900); };
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 400)); } };
const Z = S + "zip/";
// 1) programa fechado, abrir um zip
let r = await launchEach(bs, [Z + "normal.zip"], 0); await wait(7000);
let sv = await survey(ctx);
ok(r[0] === 1 && sv.length === 1 && JSON.stringify(sv[0].tabs) === JSON.stringify(["PEDIDO_010980_A", "PEDIDO_010981_B", "Prancha A0"]), "Abrir com num .zip: 3 abas", [r, sv]);
// 2) programa fechado: 1 zip + 4 PDFs de uma vez
await closeAll();
await launchEach(bs, [Z + "normal.zip", ...files(4)], 0); await wait(9000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 7 && !sv[0].boot, "zip + 4 PDFs juntos: 1 janela, 7 abas", sv);
// 3) regressão: rajadas de PDFs
for (const [n, gap] of [[10, 0], [15, 40], [6, 150]]) {
  await closeAll();
  await launchEach(bs, files(n), gap); await wait(7000 + n * 300);
  sv = await survey(ctx);
  const tabs = sv.flatMap((w) => w.tabs || []);
  ok(sv.length === 1 && tabs.length === n && new Set(tabs).size === n && !sv.some((w) => w.boot), `rajada de ${n} PDFs`, sv.map((w) => (w.tabs || []).length));
}
console.log("erros de página:", [...new Set(errs)].slice(0, 4), `| OK: ${pass} passaram, ${fail} falharam`);
await ctx.close();
