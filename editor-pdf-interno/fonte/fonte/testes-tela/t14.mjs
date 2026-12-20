// Tenta reproduzir o travamento na tela de carga: recarregar várias vezes no meio da carga,
// e várias janelas carregando ao mesmo tempo.
import { chromium } from "playwright";
const b = await chromium.launch();
const URL0 = "http://localhost:8765/?teste";
async function booted(p, ms = 20000) { return p.waitForSelector("#boot", { state: "detached", timeout: ms }).then(() => true, () => false); }
let hang = 0, total = 0;
// A) tempestade de recarregamentos, com o motor já guardado e sem estar guardado
for (const cold of [true, false, false, false]) {
  const ctx = await b.newContext();
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  if (!cold) { await p.goto(URL0); await booted(p); }
  for (let trial = 0; trial < 6; trial++) {
    const n = 3 + Math.floor(Math.random() * 7);
    for (let k = 0; k < n; k++) { p.goto(URL0).catch(() => {}); await new Promise((r) => setTimeout(r, 30 + Math.random() * 350)); }
    await p.goto(URL0).catch(() => {});
    const ok = await booted(p, 25000); total++;
    if (!ok) { hang++; console.log("TRAVOU (recarregar)", { cold, trial, n, msg: await p.textContent("#bootMsg").catch(() => "?"), sub: await p.textContent("#bootSub").catch(() => "?"), errs }); }
  }
  await ctx.close();
}
// B) várias janelas carregando juntas
for (const n of [5, 10]) {
  const ctx = await b.newContext();
  const pages = await Promise.all(Array.from({ length: n }, () => ctx.newPage()));
  const t0 = Date.now();
  const res = await Promise.all(pages.map(async (p) => { await p.goto(URL0).catch(() => {}); return booted(p, 40000); }));
  total += n; const bad = res.filter((x) => !x).length; hang += bad;
  console.log(`${n} janelas juntas: ${n - bad} carregaram em ${Date.now() - t0} ms`);
  if (bad) for (const [i, p] of pages.entries()) if (!res[i]) console.log("  TRAVOU janela", i, await p.textContent("#bootMsg").catch(() => "?"), await p.textContent("#bootSub").catch(() => "?"));
  await ctx.close();
}
console.log(`cargas: ${total}, travadas: ${hang}`);
await b.close();
