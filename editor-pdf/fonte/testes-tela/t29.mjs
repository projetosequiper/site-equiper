// 3.28: botão "+" (tela inicial sem fechar os arquivos), botão de fechar as outras abas logo depois do nome do programa
// e barra de título própria (window-controls-overlay; aqui só confere que as regras estão na página).
import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const b = await chromium.launch();
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } };
const errs = [];
try {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  const openUrl = (n) => p.evaluate(async (n) => { const r = await fetch("/__t/" + n); const f = new File([await r.blob()], n, { type: "application/pdf" }); await EQP.openFile(f); }, n);
  const vis = (sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== "none"; }, sel);
  ok(await p.isVisible("#homeBtn") && await vis("#home"), "sem arquivo: tela inicial e o + à mostra");
  ok(!(await p.isVisible("#closeOthersBtn")), "sem arquivo: sem botão de fechar as outras");
  await p.click("#homeBtn"); await p.waitForTimeout(150);
  ok(!(await p.evaluate(() => document.body.classList.contains("home-peek"))), "sem arquivo: o + não muda nada");
  for (const n of ["PEDIDO_010980_A.pdf", "PEDIDO_010981_B.pdf", "PEDIDO_010982_C.pdf"]) await openUrl(n);
  await p.waitForTimeout(600);
  const order = await p.evaluate(() => [...document.querySelectorAll("#top > *")].filter((e) => !e.hidden).map((e) => e.id || e.className).slice(0, 5));
  ok(JSON.stringify(order) === JSON.stringify(["brand", "closeOthersBtn", "openBtn", "homeBtn", "tabs"]), "ordem na barra: nome do programa, fechar as outras, Abrir, +, abas", order);
  ok(await vis("#work") && !(await vis("#home")), "com arquivos: a planta na tela");
  await p.click("#homeBtn"); await p.waitForTimeout(250);
  ok(await vis("#home") && !(await vis("#work")), "+ mostra a tela inicial");
  ok((await p.evaluate(() => document.querySelectorAll(".tab").length)) === 3, "+ não fecha nenhuma aba");
  await p.screenshot({ path: S + "k1_mais.png" });
  await p.keyboard.press("Delete"); await p.keyboard.press("Control+z");
  await p.keyboard.press("Escape"); await p.waitForTimeout(250);
  ok(await vis("#work") && !(await vis("#home")), "Esc volta para o arquivo");
  const title0 = await p.title();
  ok(/PEDIDO_010982_C/.test(title0) && !/•/.test(title0), "o arquivo que estava na tela continua o mesmo, sem alteração", title0);
  await p.click("#homeBtn"); await p.waitForTimeout(200); await p.click("#homeBtn"); await p.waitForTimeout(250);
  ok(await vis("#work"), "+ de novo volta para o arquivo");
  await p.click("#homeBtn"); await p.waitForTimeout(200);
  await p.locator(".tab").nth(2).click(); await p.waitForTimeout(300);
  ok(await vis("#work") && /PEDIDO_010982_C/.test(await p.title()), "clicar na aba que já era a ativa volta para ela");
  await p.click("#homeBtn"); await p.waitForTimeout(200);
  await p.locator(".tab").nth(0).click(); await p.waitForTimeout(500);
  ok(await vis("#work") && /PEDIDO_010980_A/.test(await p.title()), "clicar em outra aba vai para ela");
  const canvasOk = await p.evaluate(() => { const c = document.querySelector("#stage canvas"); return !!c && c.getBoundingClientRect().width > 100; });
  ok(canvasOk, "a folha aparece desenhada depois de voltar");
  // abrir um arquivo a partir da tela inicial (repetido): vai para a aba dele
  await p.click("#homeBtn"); await p.waitForTimeout(200);
  await openUrl("PEDIDO_010981_B.pdf"); await p.waitForTimeout(500);
  ok(await vis("#work") && /PEDIDO_010981_B/.test(await p.title()) && (await p.evaluate(() => document.querySelectorAll(".tab").length)) === 3, "abrir pela tela inicial um arquivo já aberto leva à aba dele");
  // fechar as outras: fica a que está na tela; o + não entra na conta
  await p.click("#closeOthersBtn"); await p.waitForTimeout(600);
  const left = await p.evaluate(() => [...document.querySelectorAll(".tab-n")].map((x) => x.textContent));
  ok(JSON.stringify(left) === JSON.stringify(["PEDIDO_010981_B"]) && await p.isVisible("#homeBtn") && !(await p.isVisible("#closeOthersBtn")), "fechar as outras deixa só a aba da tela; o + continua", left);
  // fechar a última com a tela inicial por cima
  await p.click("#homeBtn"); await p.waitForTimeout(200);
  await p.locator(".tab .tab-x").first().click({ force: true }); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.body.classList.contains("no-doc") && !document.body.classList.contains("home-peek")), "fechando a última aba, fica a tela inicial normal");
  // barra de título própria: as regras existem na folha de estilos (o modo de verdade só existe no programa instalado;
  // foi conferido à mão em 17/12/2026, ver LEIA-ME, seção 6, bloco 3.28)
  const rules = await p.evaluate(() => [...document.styleSheets].flatMap((ss) => [...ss.cssRules]).filter((r) => r.media && /window-controls-overlay/.test(r.media.mediaText)).map((r) => r.cssText).join(" "));
  ok(/#top\s*\{[^}]*app-region:\s*drag/.test(rules) && /no-drag/.test(rules) && /titlebar-area-width/.test(rules), "barra de título própria: regras de arrastar e de espaço dos botões do Windows presentes", rules.slice(0, 200));
  await ctx.close();
} catch (e) { console.log("ERRO", e.message.slice(0, 500)); fail++; }
console.log("erros:", errs.slice(0, 6), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
