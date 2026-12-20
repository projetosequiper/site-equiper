import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
await ctx.addInitScript(() => { window.__proto = []; const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith("equiper-icone:")) { window.__proto.push(this.href); return; } return c.call(this); }; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, JSON.stringify(x)); } };
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await p.click("#cfgBtn"); await p.waitForTimeout(400);
  const lab = p.locator("label:has-text('Manter o ícone da Equiper')");
  ok(await lab.isVisible(), "opção nas configurações, visível sem rolar", null);
  await lab.click(); await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.__proto)).length === 1, "ligar a opção já chama o ajuste (para o navegador pedir permissão)", await p.evaluate(() => window.__proto));
  ok(await p.isVisible("#dialogs >> text=Sempre permitir"), "explica o “Sempre permitir”");
  await p.screenshot({ path: S + "g1_cfg.png" });
  await p.click("#dialogs button:has-text('Fechar')");
} catch (e) { console.log("ERRO", e.message.slice(0, 300)); }
console.log("erros:", errs, `OK: ${pass} passaram, ${fail} falharam`); await b.close();
