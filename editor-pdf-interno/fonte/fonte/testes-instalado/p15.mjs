import { setup, survey, launchEach, files, ORIGIN } from "./p2.mjs";
const { ctx, bs } = await setup("profile15");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
const recentsUi = (p) => p.evaluate(() => [...document.querySelectorAll("#recentList .recent b")].map((x) => x.textContent));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x)); } };
// janela do programa aberta na tela inicial (sem arquivo)
await bs.send("PWA.launch", { manifestId: ORIGIN }); await wait(4000);
const home = appPages()[0];
ok((await recentsUi(home)).length === 0, "começa sem recentes");
// passa o tempo da rajada e abre PDFs pelo Windows (vão para janela nova)
await wait(8000);
await launchEach(bs, files(2), 0); await wait(6000);
console.log("janelas:", appPages().length);
await home.bringToFront(); await wait(1200);
const l = await recentsUi(home);
ok(l.length === 2, "a tela inicial que já estava aberta mostra os novos recentes", l);
// um .zip aberto pelo Windows também entra na lista
const Z = (process.env.EQP_TMP || "/tmp/eqp-testes/") + "zip/normal.zip";
await wait(8000);
await launchEach(bs, [Z], 0); await wait(6000);
await home.bringToFront(); await wait(1200);
const l2 = await recentsUi(home);
ok(l2.length === 3 && l2[0] === "normal.zip", "zip aparece nos recentes", l2);
ok(/zip com 3 PDFs/.test(await home.evaluate(() => document.querySelector("#recentList .recent small").textContent)), "mostra quantos PDFs tem o zip");
// clicar no recente do zip reabre os 3 PDFs
await home.click("#recentList .recent >> nth=0"); await wait(5000);
ok((await home.evaluate(() => document.querySelectorAll(".tab").length)) === 3, "recente do zip reabre em abas");
console.log(`OK: ${pass} passaram, ${fail} falharam`);
await ctx.close();
