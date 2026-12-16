import { chromium } from "playwright";
import fs from "fs";
const V = (process.env.EQP_DIST || "dist") + "/version.json", orig = fs.readFileSync(V, "utf8");
const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x)); } };
const boot = () => p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
const snap = () => p.evaluate(() => JSON.stringify({ m: EQP.Cfg.get("launchMode"), s: EQP.Cfg.get("burstSec"), x: EQP.Cfg.get("saveSuffix"), z: EQP.Cfg.get("zipNames"), o: EQP.Cfg.get("openZoom"), u: EQP.Cfg.get("updateCheck"), r: EQP.Cfg.get("recents"), t: localStorage.getItem("eqp.theme") }));
try {
  await p.goto("http://localhost:8765/?teste"); await boot();
  await p.evaluate(() => { EQP.Cfg.set("launchMode", "always"); EQP.Cfg.set("burstSec", 15); EQP.Cfg.set("saveSuffix", "_rev"); EQP.Cfg.set("zipNames", "none"); EQP.Cfg.set("openZoom", "page"); EQP.Cfg.set("recents", false); localStorage.setItem("eqp.theme", '"dark"'); });
  const before = await snap();
  // "publica" uma versão nova e aceita a atualização
  fs.writeFileSync(V, JSON.stringify({ ...JSON.parse(orig), version: "9.9", build: "2099-01-01 10:00" }));
  await p.reload(); await boot(); await p.waitForTimeout(3500);
  ok(await p.isVisible("text=Há uma versão nova do editor"), "aviso de versão nova aparece");
  await Promise.all([p.waitForEvent("load", { timeout: 30000 }), p.click("#dialogs button:has-text('Atualizar agora')")]);
  await boot(); await p.waitForTimeout(500);
  ok(await snap() === before, "depois de atualizar, as opções continuam as mesmas", [before, await snap()]);
  // o botão Restaurar padrões volta tudo ao de fábrica
  fs.writeFileSync(V, orig);
  await p.reload(); await boot(); await p.keyboard.press("Escape");
  await p.click("#cfgBtn"); await p.click("#dialogs button:has-text('Restaurar padrões')"); await p.click("#dialogs button:has-text('Restaurar')"); await p.waitForTimeout(400);
  ok(await snap() === JSON.stringify({ m: "always", s: 6, x: "_editado", z: "changed", o: "width", u: true, r: true, t: null }), "Restaurar padrões", await snap());
} catch (e) { console.log("ERRO", e.message.slice(0, 200)); }
fs.writeFileSync(V, orig);
console.log(`OK: ${pass} passaram, ${fail} falharam`); await b.close();
