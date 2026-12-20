import { setup, survey, launchEach, files, ORIGIN } from "./p2.mjs";
const { ctx, bs } = await setup("profile8");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [];
ctx.on("page", (p) => { p.on("pageerror", (e) => errs.push(e.message.slice(0, 160))); });
const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
const trials = (process.env.TRIALS || "5:0,5:0,5:60,10:0,10:0,10:40,10:120,15:0,15:30,15:100,2:0,3:200,1:0").split(",").map((x) => x.split(":").map(Number));
let bad = 0, disorder = 0;
for (const [n, gap] of trials) {
  for (const p of appPages()) await p.close().catch(() => {});
  await wait(900);
  const lr = await launchEach(bs, files(n), gap);
  if (lr.some((x) => x !== 1)) console.log("   pedidos:", JSON.stringify(lr).slice(0, 200));
  // espera assentar: até todas as abas aparecerem ou 25 s
  let sv, t0 = Date.now();
  for (;;) { await wait(800); sv = await survey(ctx); const tabs = sv.flatMap((w) => w.tabs || []); if ((sv.length === 1 && new Set(tabs).size === n && !sv[0].boot) || Date.now() - t0 > 25000) break; }
  await wait(1200); sv = await survey(ctx);
  const tabs = sv.flatMap((w) => w.tabs || []);
  const good = sv.length === 1 && new Set(tabs).size === n && tabs.length === n && !sv.some((w) => w.boot);
  const ordered = tabs.every((t, k) => k === 0 || t > tabs[k - 1]);
  if (!ordered) disorder++;
  if (!good) bad++;
  if (process.env.QUIET && good) continue;
  console.log(`fechado, ${String(n).padStart(2)} arquivos, intervalo ${String(gap).padStart(3)} ms → janelas: ${sv.length}, abas: ${tabs.length} (distintas ${new Set(tabs).size}), travadas: ${sv.filter((w) => w.boot).length}, ${Date.now() - t0} ms ${good ? "✓" : "✗ " + JSON.stringify(sv).slice(0, 300)}`);
}
console.log("fora de ordem:", disorder);
console.log("falhas:", bad, "de", trials.length, "| erros de página:", [...new Set(errs)].slice(0, 5));
await ctx.close();
