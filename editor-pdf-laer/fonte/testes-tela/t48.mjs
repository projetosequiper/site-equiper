// 3.50 (todas as versões): o que é gravado no PDF e os nomes de arquivo também acompanham o idioma —
// carimbos prontos, tabela de revisões, legenda, quadro do levantamento, sufixos (_editado, _protegido), nomes dos pontos de uso
import { start, open, idle, ok, report, pt } from "./lib.mjs";
const { browser, page: p, errs } = await start();
const objs = () => p.evaluate(() => EQP.Engine.call("objects", 0).then((o) => o.map((x) => ({ k: x.kind, text: x.props && x.props.text }))));
const sufField = async () => { await p.click("#cfgBtn"); await p.waitForTimeout(350); const v = await p.inputValue('.dialog input[maxlength="40"]'); await p.keyboard.press("Escape"); await p.waitForTimeout(150); return v; };
try {
  ok(await open(p, "doc_a4.pdf"), "abre um PDF"); await idle(p);
  ok(await sufField() === "_editado", "em português, o texto acrescentado ao nome é _editado");
  await p.evaluate(() => EQP.setLang("en")); await p.waitForTimeout(300);
  ok(await sufField() === "_edited" && await p.evaluate(() => EQP.Cfg.get("saveSuffix")) === "_editado", "em inglês o padrão vira _edited, sem mexer no que está guardado");
  ok(await p.evaluate(() => EQP.T("_protegido") === "_protected" && EQP.T("Levantamento_{0}.xlsx", "x") === "Take-off_x.xlsx" && EQP.T("Comparação - {0} x {1}.pdf", "a", "b") === "Comparison - a x b.pdf"), "nomes sugeridos para os arquivos no idioma");
  // carimbo pronto: o que vai para o PDF sai no idioma
  await p.keyboard.press("k"); await p.waitForTimeout(450);
  const shown = await p.evaluate(() => [...document.querySelectorAll(".lib-item .stamp-prev")].map((e) => e.firstChild.textContent).slice(0, 3));
  await p.click(".lib-item[title='APPROVED']"); await p.waitForTimeout(200);
  let q = await pt(p, 0, 300, 150);
  await p.mouse.move(q.x, q.y); await p.waitForTimeout(120); await p.mouse.click(q.x, q.y); await p.waitForTimeout(600); await p.keyboard.press("Escape"); await idle(p);
  let o = await objs();
  ok(shown[0] === "APPROVED" && o.some((x) => x.k === "stamp" && x.text === "APPROVED"), "carimbo pronto: aparece e é gravado em inglês (APPROVED)", [shown, o]);
  ok(await p.evaluate(() => EQP.T("TABELA DE REVISÕES") === "REVISION TABLE" && EQP.T("REV.   DATA          DESCRIÇÃO").indexOf("DESCRIPTION") === 21 && EQP.T("LEGENDA") === "LEGEND"), "tabela de revisões e legenda: título no idioma, colunas alinhadas");
  ok(await p.evaluate(() => EQP.tr("Banheiro 3") === "Bathroom 3" && EQP.tr("Ducha 12") === "Shower 12" && EQP.tr("Texto qualquer 3") === "Texto qualquer 3"), "nome + número aproveita a tradução do nome");
  const aq = await p.evaluate(() => (EQP.AQUA ? EQP.AQUA.eqName({ type: "ducha", n: 2 }) + "|" + EQP.AQUA.eqName({ type: "boilerV", n: 0 }, true) : "sem"));
  ok(aq === "sem" || aq === "Shower 2|Vertical hot water tank", "Água quente (só na interna): nomes dos pontos de uso no idioma", aq);
  await p.evaluate(() => EQP.setLang("de")); await p.waitForTimeout(300);
  ok(await sufField() === "_bearbeitet" && await p.evaluate(() => EQP.T("_protegido")) === "_geschützt", "alemão: _bearbeitet e _geschützt");
  // o que o usuário escreveu fica como está, em qualquer idioma
  await p.evaluate(() => EQP.Cfg.set("saveSuffix", "_rev"));
  const custom = await sufField();
  await p.evaluate(() => { EQP.Cfg.set("saveSuffix", "_editado"); EQP.setLang("pt"); }); await p.waitForTimeout(300);
  ok(custom === "_rev" && await sufField() === "_editado", "sufixo escrito pelo usuário não é trocado; de volta ao português, _editado");
  await p.keyboard.press("k"); await p.waitForTimeout(400);
  await p.click(".lib-item[title='REVISADO']"); await p.waitForTimeout(200);
  q = await pt(p, 0, 300, 400);
  await p.mouse.move(q.x, q.y); await p.waitForTimeout(120); await p.mouse.click(q.x, q.y); await p.waitForTimeout(600); await p.keyboard.press("Escape"); await idle(p);
  o = await objs();
  ok(o.some((x) => x.k === "stamp" && x.text === "REVISADO") && o.some((x) => x.text === "APPROVED"), "em português o carimbo volta a sair em português; o que já estava na folha não muda", o);
  ok(!errs.length, "sem erros no console", errs.slice(0, 3));
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
report(); await browser.close();
