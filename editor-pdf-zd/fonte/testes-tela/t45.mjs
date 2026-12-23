// 3.46 (todas as versões): Salvar › Salvar com senha — a cópia só abre com a senha; abrir com a senha e salvar tira a senha
import { start, open, idle, ok, report, S } from "./lib.mjs";
const { browser, page: p, errs } = await start();
const dlgText = () => p.textContent(".dialog");
const fill = async (a, b) => { const f = p.locator(".pw-dialog input.field"); await f.nth(0).fill(a); await f.nth(1).fill(b); };
const menu = async (label) => { await p.click("#saveMenuBtn"); await p.click(`.menu >> text=${label}`); await p.waitForTimeout(250); };
try {
  await p.evaluate(() => { window.showSaveFilePicker = undefined; });   // sem a janela do sistema: o arquivo sai como download
  ok(await open(p, "doc_a4.pdf"), "abre um PDF"); await idle(p);
  await p.click("#saveMenuBtn"); await p.waitForTimeout(150);
  ok(await p.isVisible(".menu >> text=Salvar com senha…"), "a opção está no menu do Salvar");
  await p.screenshot({ path: S + "t45_menu.png" });
  await p.click(".menu >> text=Salvar com senha…"); await p.waitForTimeout(250);
  ok(await p.isVisible(".pw-dialog") && /só abre com a senha/.test(await dlgText()), "abre a janela da senha");
  // o que a janela recusa
  for (const [a, b, re] of [["", "", /Digite a senha/], ["abc", "abc", /pelo menos 4/], ["segredo1", "segredo2", /não estão iguais/], ["com espaço", "com espaço", /sem espaço e sem vírgula/], ["tem,virgula", "tem,virgula", /sem vírgula/], ["ação1234", "ação1234", /sem acento/]]) {
    await fill(a, b); await p.click(".pw-dialog .btn.primary"); await p.waitForTimeout(200);
    ok(await p.isVisible(".pw-dialog") && re.test(await p.textContent(".pw-err")), "recusa: " + JSON.stringify(a), await p.textContent(".pw-err").catch(() => "sem janela"));
  }
  ok((await p.locator(".pw-dialog input.field").nth(0).inputValue()) === "ação1234", "o que foi digitado fica na janela depois do aviso");
  await p.check(".pw-show input");
  ok((await p.getAttribute(".pw-dialog input.field >> nth=0", "type")) === "text", "Mostrar a senha mostra");
  await p.screenshot({ path: S + "t45_janela.png" });
  await p.uncheck(".pw-show input");
  // cancelar não salva nada
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok(!(await p.isVisible(".pw-dialog")), "Esc fecha sem salvar");
  // salvar de verdade
  await menu("Salvar com senha…");
  ok((await p.locator(".pw-dialog input.field").nth(0).inputValue()) === "", "a janela reabre vazia");
  await fill("Equiper#2026", "Equiper#2026");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click(".pw-dialog .btn.primary")]);
  ok(dl.suggestedFilename() === "doc_a4_protegido.pdf", "nome sugerido com _protegido", dl.suggestedFilename());
  await dl.saveAs(S + "t45_protegido.pdf"); await idle(p);
  ok(/Salvar como/.test(await p.textContent("#saveBtn")), "o Ctrl+S não passa a gravar na cópia protegida", await p.textContent("#saveBtn"));
  // a cópia pede a senha
  const opening = p.evaluate(async () => { const b = await (await fetch("/__t/t45_protegido.pdf")).blob(); return EQP.openFile(new File([b], "t45_protegido.pdf", { type: "application/pdf" }), null); });
  await p.waitForSelector(".dialog >> text=PDF protegido por senha", { timeout: 15000 });
  await p.fill(".dialog input.field", "errada"); await p.click(".dialog .btn.primary"); await p.waitForTimeout(600);
  ok(/não confere/.test(await dlgText()), "senha errada não abre");
  await p.fill(".dialog input.field", "Equiper#2026"); await p.click(".dialog .btn.primary");
  ok(await opening, "com a senha certa, abre"); await idle(p);
  const d = await p.evaluate(() => ({ n: EQP.Doc.count, enc: EQP.Doc.encrypted, name: EQP.Doc.name }));
  ok(d.n === 3 && d.enc && d.name === "t45_protegido.pdf", "as 3 folhas estão lá", d);
  // tirar a senha: Salvar como comum
  await p.click("#saveMenuBtn"); await p.waitForTimeout(150);
  const [dl2] = await Promise.all([p.waitForEvent("download"), p.click(".menu >> text=Salvar como…")]);
  await dl2.saveAs(S + "t45_sem_senha.pdf"); await idle(p);
  ok(!!dl2, "Salvar como gera a cópia");
  const plain = await p.evaluate(async () => { const b = await (await fetch("/__t/t45_sem_senha.pdf")).blob(); const r = await EQP.openFile(new File([b], "t45_sem_senha.pdf", { type: "application/pdf" }), null); return { r, enc: EQP.Doc.encrypted, n: EQP.Doc.count, dlg: !!document.querySelector(".dialog") }; });
  ok(plain.r && !plain.enc && plain.n === 3 && !plain.dlg, "aberta com a senha e salva, a cópia abre sem pedir senha", plain);
  ok(!errs.length, "sem erros no console", errs);
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
report(); await browser.close();
