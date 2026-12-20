import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => {
  delete window.showOpenFilePicker; window.showOpenFilePicker = undefined;
  window.__saved = [];
  window.showSaveFilePicker = async (o) => ({ kind: "file", name: o.suggestedName, queryPermission: async () => "granted",
    createWritable: async () => { let buf = null; return { write: async (x) => { buf = x; }, close: async () => { window.__saved.push({ name: o.suggestedName, bytes: Array.from(buf) }); } }; } });
});
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden); await p.waitForTimeout(450); };
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
const saved = () => p.evaluate(() => { const s = window.__saved; window.__saved = []; return s.map((x) => x.name); });
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await p.click("#cfgBtn"); await p.waitForTimeout(400);
  ok(await p.isVisible("text=PDFs abertos pelo Windows"), "tela de configurações abre");
  // de fábrica (desde a 3.27) é "em abas, e o editor vem para a frente"; o campo de segundos só aparece em "Juntar em abas os que chegam juntos"
  ok(await p.evaluate(() => EQP.Cfg.get("launchMode")) === "front" && !(await p.isVisible(".cfg-sub input")), "de fábrica: em abas com o editor vindo para a frente, sem o campo de segundos");
  await p.click("text=Juntar em abas os que chegam juntos"); await p.waitForTimeout(200);
  ok(await p.isVisible(".cfg-sub input"), "juntar os que chegam juntos mostra o campo de segundos");
  await p.screenshot({ path: S + "a0_config.png" });
  // muda: segundos, sempre em abas, sufixo, zoom, tema escuro, nomes no zip
  await p.fill(".cfg-sub input", "20"); await p.press(".cfg-sub input", "Tab");
  ok(await p.evaluate(() => EQP.Cfg.get("burstSec")) === 20, "segundos guardados");
  await p.click("text=Sempre em abas, na janela já aberta"); await p.waitForTimeout(200);
  ok(await p.evaluate(() => EQP.Cfg.get("launchMode")) === "always" && !(await p.isVisible(".cfg-sub input")), "sempre em abas (sem campo de segundos)");
  await p.fill(".cfg input[maxlength='40']", "_rev"); await p.press(".cfg input[maxlength='40']", "Tab");
  ok(await p.evaluate(() => EQP.Cfg.get("saveSuffix")) === "_rev", "sufixo guardado");
  await p.click("text=Folha inteira"); await p.click(".cfg-dialog .seg button:has-text('Escuro')"); await p.click(".cfg-dialog .seg button:has-text('Todos')");
  ok(await p.evaluate(() => document.documentElement.dataset.theme) === "dark", "tema escuro na hora");
  await p.screenshot({ path: S + "a1_config_escuro.png" });
  await p.click("#dialogs button:has-text('Fechar')");
  // fica guardado depois de recarregar
  await p.reload(); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  ok(await p.evaluate(() => [EQP.Cfg.get("launchMode"), EQP.Cfg.get("saveSuffix"), EQP.Cfg.get("openZoom"), EQP.Cfg.get("zipNames"), document.documentElement.dataset.theme].join()) === "always,_rev,page,all,dark", "tudo guardado depois de reabrir");
  // efeitos: zoom ao abrir = folha inteira
  await pick("#homeOpen", [S + "prancha_A0.pdf", S + "doc_a4.pdf"]); await p.waitForFunction(() => document.querySelectorAll(".tab").length === 2, null, { timeout: 20000 }); await idle();
  const z = await p.evaluate(() => { const v = document.getElementById("viewer"), pg = document.querySelector(".pg").getBoundingClientRect(); return { fits: pg.height <= v.clientHeight + 2 && pg.width <= v.clientWidth + 2 }; });
  ok(z.fits, "zoom ao abrir: folha inteira cabe na tela", z);
  // Salvar como com o sufixo novo
  await p.keyboard.press("Control+Shift+s"); await idle(); await p.waitForTimeout(400);
  ok(JSON.stringify(await saved()) === JSON.stringify(["doc_a4_rev.pdf"]), "Salvar como usa o sufixo configurado");
  // zip: todos levam o sufixo
  await p.click("#saveMenuBtn"); await p.click("text=Salvar em .zip"); await p.waitForTimeout(300);
  await p.click("#dialogs button:has-text('Todas as 2 abas')"); await idle(); await p.waitForTimeout(500);
  const zn = await p.evaluate(async () => { const s = window.__saved; window.__saved = []; const r = await EQP.zipReadPdfs(new Uint8Array(s[0].bytes)); return r.files.map((f) => f.name).sort(); });
  ok(JSON.stringify(zn) === JSON.stringify(["doc_a4_rev.pdf", "prancha_A0_rev.pdf"]), "zip: todos com o sufixo", zn);
  // sufixo vazio
  await p.evaluate(() => EQP.Cfg.set("saveSuffix", ""));
  await p.keyboard.press("Control+Shift+s"); await idle(); await p.waitForTimeout(400);
  ok(JSON.stringify(await saved()) === JSON.stringify(["doc_a4.pdf"]), "sem sufixo: mesmo nome");
  // caracteres proibidos no Windows são retirados
  await p.evaluate(() => EQP.Cfg.set("saveSuffix", " (rev:2)?"));
  await p.keyboard.press("Control+Shift+s"); await idle(); await p.waitForTimeout(400);
  ok(JSON.stringify(await saved()) === JSON.stringify(["doc_a4 (rev2).pdf"]), "sufixo sem caracteres proibidos", await p.evaluate(() => 0));
  // recentes desligado esconde a lista
  await p.evaluate(() => EQP.Cfg.set("recents", false)); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.getElementById("recents").hidden), "recentes desligado esconde a lista");
  // restaurar padrões
  await p.click("#cfgBtn"); await p.waitForTimeout(300);
  await p.click("#dialogs button:has-text('Restaurar padrões')"); await p.waitForTimeout(300);
  await p.click("#dialogs button:has-text('Restaurar')"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => [EQP.Cfg.get("launchMode"), EQP.Cfg.get("burstSec"), EQP.Cfg.get("saveSuffix"), EQP.Cfg.get("zipNames"), EQP.Cfg.get("recents")].join()) === "front,6,_editado,changed,true", "restaurar padrões");
  ok(await p.isVisible("text=PDFs abertos pelo Windows"), "tela reabre depois de restaurar");
} catch (e) { console.log("ERRO", e.message.slice(0, 300)); await p.screenshot({ path: S + "a9_err.png" }); }
console.log("erros:", errs.slice(0, 5), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
