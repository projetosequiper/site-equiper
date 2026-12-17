// 3.27: "Em abas, e o editor vem para a frente" é o de fábrica. Quem já tinha escolhido outra opção fica com ela.
//   xvfb-run -a bash -c 'openbox & sleep 1; node testes-instalado/p18.mjs'   (sem gerenciador de janelas, pula os itens de minimizar)
import { setup, survey, launchEach, files, ORIGIN } from "./p2.mjs";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0, skipped = 0;
const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } };
const F = files(15);
for (const [name, mode] of [["nunca mexeu nas Configurações", null], ["já tinha escolhido “sempre em abas”", "always"]]) {
  const { ctx, bs } = await setup("profile18" + (mode || "fabrica"), mode);
  let created = 0; ctx.on("page", () => created++);
  const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
  const targets = async () => (await bs.send("Target.getTargets")).targetInfos.filter((t) => t.type === "page" && t.url.startsWith(ORIGIN));
  const wins = async () => { const out = []; for (const t of await targets()) { const w = await bs.send("Browser.getWindowForTarget", { targetId: t.targetId }); out.push({ id: w.windowId, state: w.bounds.windowState }); } return out; };
  const minimize = async () => { for (const w of await wins()) await bs.send("Browser.setWindowBounds", { windowId: w.id, bounds: { windowState: "minimized" } }); await wait(1500); return (await wins()).every((w) => w.state === "minimized"); };
  await launchEach(bs, F.slice(0, 1), 0); await wait(6000);
  const st = await appPages()[0].evaluate(() => ({ link: document.getElementById("manifestLink").getAttribute("href"), sel: (document.querySelector("#cfgBtn"), null) }));
  ok(st.link === (mode ? "manifest.json" : "manifest-frente.json"), `${name}: manifesto certo`, st.link);
  await appPages()[0].click("#cfgBtn"); await wait(400);
  const checked = await appPages()[0].evaluate(() => (document.querySelector('input[name="cfg-launchMode"]:checked') || {}).value);
  ok(checked === (mode || "front"), `${name}: opção marcada nas Configurações`, checked);
  await appPages()[0].getByRole("button", { name: "Fechar" }).last().click(); await wait(3500);
  const canMin = await minimize();
  created = 0;
  await launchEach(bs, F.slice(1, 4), 0); await wait(7000);
  const sv = await survey(ctx);
  ok(sv.length === 1 && sv[0].tabs.length === 4 && !sv[0].boot, `${name}: 3 PDFs com o editor aberto entram em abas`, sv.map((w) => w.tabs));
  ok(mode ? created === 3 : created === 0, `${name}: ${mode ? "janelas novas que entregam e se fecham" : "sem janela nova"}`, created);
  if (canMin) ok(((await wins())[0].state === "minimized") === !!mode, `${name}: a janela minimizada ${mode ? "continua minimizada" : "volta para a tela"}`, await wins()); else skipped++;
  await ctx.close();
}
console.log(`OK: ${pass} passaram, ${fail} falharam` + (skipped ? `, ${skipped} pulados (sem gerenciador de janelas)` : ""));
