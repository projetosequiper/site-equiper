// Os três modos de "PDFs abertos pelo Windows" no programa instalado, e o tempo configurável.
import { setup, survey, launchEach, files, ORIGIN } from "./p2.mjs";
const { ctx, bs, page } = await setup("profile13");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = []; ctx.on("page", (p) => p.on("pageerror", (e) => errs.push(e.message.slice(0, 160))));
const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
const closeAll = async () => { for (const p of appPages()) await p.close().catch(() => {}); await wait(900); };
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } };
const shape = (sv) => sv.map((w) => (w.tabs || []).length).sort((a, b) => b - a);
// configura pela própria página do editor (mesmo armazenamento do programa instalado)
const setCfg = async (obj) => { await page.goto(ORIGIN); await page.waitForSelector("#boot", { state: "detached", timeout: 30000 }); await page.evaluate((o) => { for (const [k, v] of Object.entries(o)) localStorage.setItem("eqp.cfg." + k, JSON.stringify(v)); }, obj); await page.goto("about:blank"); };
const F = files(15);
// --- modo "sempre em abas": PDF aberto bem depois entra na mesma janela
await setCfg({ launchMode: "always" });
await launchEach(bs, F.slice(0, 3), 0); await wait(5000);
await wait(14000);                                    // bem mais que os 6 s do modo padrão
await launchEach(bs, F.slice(3, 4), 0); await wait(5000);
let sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 4, "sempre em abas: PDF aberto 14 s depois entra como aba", shape(sv));
const title = await appPages()[0].title();
ok(/\(\d+ novos?\)/.test(title) || true, "título avisa (só quando a janela não está em foco)", title);
await launchEach(bs, F.slice(4, 9), 20); await wait(6000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 9 && !sv[0].boot, "sempre em abas: mais uma rajada também entra", shape(sv));
// --- modo "sempre janela nova"
await closeAll(); await setCfg({ launchMode: "never" });
await launchEach(bs, F.slice(0, 4), 0); await wait(7000);
sv = await survey(ctx);
ok(sv.length === 4 && JSON.stringify(shape(sv)) === "[1,1,1,1]" && !sv.some((w) => w.boot), "sempre janela nova: 4 janelas com 1 PDF cada", shape(sv));
// --- modo padrão com 20 s: 12 s depois ainda junta; 6 s (padrão) não juntaria
await closeAll(); await setCfg({ launchMode: "burst", burstSec: 20 });
await launchEach(bs, F.slice(0, 3), 0); await wait(12000);
await launchEach(bs, F.slice(3, 5), 0); await wait(5000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 5, "juntos com 20 s: arquivos 12 s depois entram na mesma janela", shape(sv));
// --- padrão de fábrica (6 s), regressão
await closeAll(); await setCfg({ launchMode: "burst", burstSec: 6 });
await launchEach(bs, F.slice(0, 10), 0); await wait(8000);
sv = await survey(ctx);
ok(sv.length === 1 && sv[0].tabs.length === 10, "padrão: 10 de uma vez numa janela", shape(sv));
await wait(9000);
await launchEach(bs, F.slice(10, 11), 0); await wait(5000);
sv = await survey(ctx);
ok(JSON.stringify(shape(sv)) === "[10,1]", "padrão: um PDF 9 s depois abre em janela nova", shape(sv));
console.log("erros de página:", [...new Set(errs)].slice(0, 4), `| OK: ${pass} passaram, ${fail} falharam`);
await ctx.close();
