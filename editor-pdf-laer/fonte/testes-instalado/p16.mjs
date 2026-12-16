import { setup, launchEach, files, ORIGIN } from "./p2.mjs";
const { ctx, bs } = await setup("profile16");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x)); } };
await launchEach(bs, files(2), 300); await wait(9000);
const pages = appPages();
const app = (await Promise.all(pages.map(async (p) => [p, await p.evaluate(() => document.querySelectorAll(".tab").length).catch(() => 0)]))).find((x) => x[1] === 2);
ok(!!app, "programa instalado com 2 abas", pages.length);
const w = app[0];
ok(await w.evaluate(() => matchMedia("(display-mode: standalone)").matches), "é a janela do programa (standalone)");
const before = appPages().length;
const tab = w.locator(".tab").nth(1); const bx = await tab.boundingBox();
await w.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await w.mouse.down();
await w.mouse.move(bx.x + bx.width / 2, bx.y + 80, { steps: 5 }); await w.mouse.move(bx.x + bx.width / 2 + 30, bx.y + 300, { steps: 8 });
await w.mouse.up(); await wait(7000);
if (appPages().length === before) {
  // no Chrome 158 de teste o arrasto simulado não chega à aba do programa instalado (já era assim na 3.25): usa o botão direito
  console.log("  (o arrasto simulado não abriu a janela; separando pelo botão direito)");
  await w.locator(".tab").nth(1).click({ button: "right" }); await wait(500);
  await w.getByText("Abrir em outra janela").click(); await wait(7000);
}
const all = appPages();
ok(all.length === before + 1, "abriu uma janela nova", [before, all.length]);
const nw = all.find((p) => p !== w && !pages.includes(p)) || all[all.length - 1];
const info = await nw.evaluate(() => ({ standalone: matchMedia("(display-mode: standalone)").matches, tabs: document.querySelectorAll(".tab").length, title: document.title })).catch((e) => ({ err: e.message }));
ok(info.standalone && info.tabs === 1, "janela nova também é do programa, com o PDF", info);
ok((await w.evaluate(() => document.querySelectorAll(".tab").length)) === 1, "a aba saiu da janela original");
console.log(`OK: ${pass} passaram, ${fail} falharam`);
await ctx.close();
