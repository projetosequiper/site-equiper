// 3.52 (todas as versões): calculadora — colar da área de transferência (Ctrl+V e botão Colar) e exportar a sequência de contas
// (Copiar contas e planilha .xlsx). A calculadora é a mesma do ERP (src/app/77_calc.js é gerado de lá).
import { start, ok, report } from "./lib.mjs";
import fs from "fs";
import { execFileSync } from "child_process";
const { browser, ctx, page: p, errs } = await start();
await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
const TMP = process.env.EQP_TMP || "/tmp/eqp-testes/";
const copia = (pg, t) => pg.evaluate((t) => navigator.clipboard.writeText(t), t);
const visor = (pg) => pg.evaluate(() => ({ r: document.querySelector("#calc .calc-res").textContent, e: (document.querySelector("#calc .calc-expr") || {}).textContent || "" }));
const aviso = async (pg) => { await pg.waitForTimeout(250); return pg.evaluate(() => ([...document.querySelectorAll("#calc .calc-msg, #toasts .toast")].map((e) => e.textContent).join(" | "))); };
try {
  // na página (sem janela própria)
  await p.evaluate(() => { localStorage.removeItem("erp-calc"); window.__open = window.open; Object.defineProperty(window, "documentPictureInPicture", { value: undefined, configurable: true }); window.open = () => null; });
  await p.click("#btnCalc"); await p.waitForSelector("#calc:not(.hidden) #calcColar"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => [...document.querySelectorAll("#calc .calc-acoes button")].map((b) => b.textContent).join("|")) === "Copiar|Colar|Inserir no campo", "botão Colar entre Copiar e Inserir no campo");
  await p.evaluate(() => document.getElementById("calc").focus());
  await copia(p, "R$ 1.234,56"); await p.keyboard.press("Control+V");
  let a = await aviso(p), v = await visor(p);
  ok(v.r === "1.234,56" && /Colado: 1\.234,56/.test(a), "Ctrl+V cola um número com R$ e separadores", { v, a });
  await p.keyboard.press("+"); await copia(p, "12,5 × 4"); await p.keyboard.press("Control+V"); await p.waitForTimeout(250);
  v = await visor(p); ok(/1\.234,56 \+ \(12,5 × 4\)/.test(v.e) && v.r === "1.284,56", "conta colada no meio de outra entra entre parênteses", v);
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  await copia(p, "10\n20\n30,5"); await p.click("#calcColar"); await p.waitForTimeout(350);
  v = await visor(p); ok(/10 \+ 20 \+ 30,5/.test(v.e) && v.r === "60,5", "botão Colar: uma coluna de números vira a soma", v);
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  await copia(p, "isto não é conta"); await p.keyboard.press("Control+V");
  a = await aviso(p); v = await visor(p); ok(/Não deu para colar/.test(a) && v.r === "60,5", "texto sem número: avisa e não mexe na conta", { v, a });
  const objs = await p.evaluate(() => (window.EQP && EQP.Doc && EQP.Doc.cur ? 1 : 0));
  ok(objs === 0, "colar na calculadora não cola nada no editor");
  // histórico: copiar as contas e exportar
  await p.click("#calcHistBt"); await p.waitForTimeout(250);
  ok(await p.evaluate(() => [...document.querySelectorAll("#calc .calc-hb button")].map((b) => b.textContent).join("|")) === "Copiar contas|Exportar|Limpar histórico", "histórico com Copiar contas, Exportar e Limpar histórico");
  await p.click("#calcSeqCopia"); a = await aviso(p);
  const L = (await p.evaluate(() => navigator.clipboard.readText())).split("\r\n");
  ok(/^Calculadora — sequência de contas \(\d\d\/\d\d\/\d{4} \d\d:\d\d\)$/.test(L[0]) && L[1] === "1) 1.234,56 + (12,5 × 4) = 1.284,56" && L[2] === "2) 10 + 20 + 30,5 = 60,5" && L.length === 3 && /2 contas copiadas/.test(a), "Copiar contas: texto na ordem em que foram feitas", { L, a });
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#calcSeqXlsx")]);
  const nome = dl.suggestedFilename(), arq = TMP + "t49_contas.xlsx"; await dl.saveAs(arq);
  let plan = null; try { plan = JSON.parse(execFileSync("python3", ["-I", "-c", "import zipfile,sys,re,json\nz=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None\ns=z.read('xl/worksheets/sheet1.xml').decode()\nprint(json.dumps({'arqs':len(z.namelist()),'txt':re.findall(r'<t xml:space=\"preserve\">([^<]*)</t>',s),'num':re.findall(r'<v>([^<]*)</v>',s)}))", arq]).toString()); } catch (e) { plan = { erro: String(e).slice(0, 300) }; }
  ok(/^Contas_\d{4}-\d\d-\d\d_\d{4}\.xlsx$/.test(nome) && plan.arqs === 6 && plan.txt.includes("Conta") && plan.txt.includes("1.234,56 + (12,5 × 4)") && plan.num.includes("1284.56") && plan.num.includes("60.5"), "Exportar baixa uma planilha .xlsx válida, com as contas e os resultados como número", { nome, plan });
  // RPN: o resultado da conta colada vai para o X
  await p.click("#calcRpn"); await p.waitForTimeout(200); await p.evaluate(() => document.getElementById("calc").focus());
  await copia(p, "2 + 3 × 4"); await p.keyboard.press("Control+V"); await p.waitForTimeout(250);
  v = await visor(p); ok(v.r.replace(/^X/, "") === "14", "RPN: a conta colada vai resolvida para o X", v);
  await p.click("#calcRpn"); await p.waitForTimeout(200);
  // em outro idioma: botões, aviso e o texto copiado
  await p.evaluate(() => EQP.setLang("en")); await p.waitForTimeout(400);
  ok(await p.evaluate(() => [...document.querySelectorAll("#calc .calc-acoes button, #calc .calc-hb button")].map((b) => b.textContent).join("|")) === "Copy calculations|Export|Clear history|Copy|Paste|Insert into field", "em inglês: botões traduzidos", await p.evaluate(() => [...document.querySelectorAll("#calc .calc-acoes button, #calc .calc-hb button")].map((b) => b.textContent).join("|")));
  await p.evaluate(() => document.getElementById("calc").focus());
  await copia(p, "7,5"); await p.keyboard.press("Control+V"); a = await aviso(p);
  await p.click("#calcSeqCopia"); await p.waitForTimeout(250);
  const en = await p.evaluate(() => navigator.clipboard.readText());
  ok(/Pasted: 7,5/.test(a) && /^Calculator — sequence of calculations \(/.test(en), "em inglês: aviso e texto copiado no idioma", { a, en: en.slice(0, 80) });
  await p.evaluate(() => EQP.setLang("pt")); await p.waitForTimeout(300);
  await p.click("#calcHistLimpa"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => !document.querySelector("#calc .calc-hb") && /Nenhuma conta/.test(document.getElementById("calcHist").textContent)), "Limpar histórico continua limpando");
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  // na janela própria (como no computador): Ctrl+V e o botão Colar funcionam nela
  await p.evaluate(() => { window.open = window.__open; });
  const [jan] = await Promise.all([ctx.waitForEvent("page"), p.click("#btnCalc")]);
  await jan.waitForSelector("#calc #calcColar"); await jan.waitForTimeout(300);
  await copia(p, "3 x 4"); await jan.bringToFront(); await jan.evaluate(() => document.getElementById("calc").focus());
  await jan.keyboard.press("Control+V"); await jan.waitForTimeout(300);
  v = await visor(jan); ok(v.r === "12" && /3 × 4/.test(v.e), "janela própria: Ctrl+V cola a conta", v);
  await jan.keyboard.press("Enter"); await copia(jan, "0.75").catch(() => copia(p, "0.75")); await jan.click("#calcColar"); await jan.waitForTimeout(350);
  v = await visor(jan); ok(v.r === "0,75", "janela própria: botão Colar", v);
  await jan.close(); await p.waitForTimeout(300);
  ok(!errs.length, "sem erros no console", errs.slice(0, 3));
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
report(); await browser.close();
