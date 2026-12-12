// Instalação ANTIGA (o navegador recarrega a janela a cada pedido): não pode mais travar na tela de carga.
import { setup, survey, launchEach, files, ORIGIN } from "./p2.mjs";
const { ctx, bs } = await setup("profile10");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
let stuck = 0, runs = 0, opened = [];
for (let t = 0; t < 14; t++) {
  for (const p of appPages()) await p.close().catch(() => {});
  await wait(800);
  const n = [2, 3, 5, 10][t % 4];
  await launchEach(bs, files(n), [0, 20, 80][t % 3]);
  await wait(9000);
  const sv = await survey(ctx); runs++;
  const s = sv.filter((w) => w.boot).length; stuck += s ? 1 : 0;
  opened.push(sv.flatMap((w) => w.tabs || []).length + "/" + n);
  if (s) console.log("  TRAVOU na rodada", t, JSON.stringify(sv));
}
console.log(`instalação antiga: ${runs} rodadas, travadas: ${stuck}; abertos: ${opened.join(" ")}`);
// com a janela já aberta, os pedidos seguintes entram como abas
await launchEach(bs, files(8), 0); await wait(6000);
const sv = await survey(ctx);
console.log("depois, com a janela aberta, +8 pedidos →", sv.map((w) => (w.tabs || []).length));
await ctx.close();
