import { chromium } from "playwright";
import fs from "fs";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/") + "ui/";
const V = (process.env.EQP_DIST || "dist") + "/version.json";
const orig = fs.readFileSync(V, "utf8");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const boot = async () => { await p.waitForSelector("#boot", { state: "detached", timeout: 30000 }); };
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x ?? ""); } };
try {
  // 1) site com a mesma versão: nada a perguntar
  await p.goto("http://localhost:8765/"); await boot(); await p.waitForTimeout(3500);
  ok(!(await p.$(".dialog, [role=dialog]")), "sem aviso quando está em dia");
  // 2) programa instalado (simulado) com versão antiga, aberto no navegador
  await p.evaluate(() => { localStorage.setItem("eqp.installedSeen", "true"); localStorage.setItem("eqp.installedVersion", '"2.0"'); localStorage.setItem("eqp.installedBuild", '"2026-11-29 22:00"'); });
  await p.reload(); await boot(); await p.waitForTimeout(3500);
  ok(await p.isVisible("text=O programa instalado está desatualizado"), "propõe atualizar o programa instalado antigo");
  ok((await p.textContent("#installBtn .tb-label")) === "Atualizar", "botão vira Atualizar", await p.textContent("#installBtn .tb-label"));
  await p.screenshot({ path: S + "60_installed_old.png" });
  await p.click("#dialogs button:has-text(\"Atualizar o programa\")");
  await p.waitForLoadState("load"); await boot(); await p.waitForTimeout(3500);
  ok(!(await p.isVisible("text=O programa instalado está desatualizado")), "depois de atualizar não pergunta de novo");
  ok((await p.textContent("#installBtn .tb-label")) === "Instalado", "botão mostra Instalado", await p.textContent("#installBtn .tb-label"));
  await p.click("#installBtn"); await p.waitForTimeout(800);
  ok(await p.isVisible("text=O editor está em dia"), "clique em Instalado informa a versão");
  await p.screenshot({ path: S + "61_installed_ok.png" });
  await p.keyboard.press("Escape");
  // 3) versão nova publicada no site
  const o = JSON.parse(orig); fs.writeFileSync(V, JSON.stringify({ ...o, version: "2.2", build: "2099-01-01 10:00" }));
  await p.reload(); await boot(); await p.waitForTimeout(3500);
  ok(await p.isVisible("text=Há uma versão nova do editor"), "propõe atualizar quando o site tem versão nova");
  await p.screenshot({ path: S + "62_new_version.png" });
  await p.click("#dialogs button:has-text(\"Depois\")"); await p.waitForTimeout(300);
  ok((await p.textContent("#installBtn .tb-label")) === "Atualizar", "Depois: botão Atualizar fica visível");
  await p.reload(); await boot(); await p.waitForTimeout(3500);
  ok(!(await p.isVisible("text=Há uma versão nova do editor")), "não insiste depois de 'Depois'");
} catch (e) { console.log("ERRO", e.message); await p.screenshot({ path: S + "69_err.png" }); }
fs.writeFileSync(V, orig);
console.log("erros:", errs, `OK: ${pass} passaram, ${fail} falharam`);
await b.close();
