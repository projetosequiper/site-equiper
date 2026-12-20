import { start, open, wordAt, pt, idle, words, objects, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
try {
  ok(await open(page, "doc_a4.pdf"), "abre doc_a4");
  await page.screenshot({ path: S + "02_open.png" });
  ok(await page.evaluate(() => EQP.Doc.count) === 3, "3 folhas");
  ok(await page.evaluate(() => document.querySelectorAll(".th").length) === 3, "3 miniaturas");
  // ---- apagar palavra
  await page.keyboard.press("e");
  ok(await page.evaluate(() => EQP.Tool.id) === "erase", "atalho E");
  let w = await wordAt(page, 0, "Tecnico");
  ok(!!w, "acha palavra Tecnico");
  await page.mouse.move(w.x, w.y);
  await page.waitForTimeout(100);
  await page.mouse.click(w.x, w.y);
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => EQP.Erase.marks.length) === 1, "palavra marcada", await page.evaluate(() => EQP.Erase.marks));
  await page.screenshot({ path: S + "03_erase_marked.png" });
  await page.keyboard.press("Enter");
  await idle(page);
  let ws = await words(page, 0);
  ok(!ws.includes("Tecnico"), "Tecnico apagado do arquivo");
  ok(ws.length > 300, "resto intacto", ws.length);
  // ---- desfazer / refazer
  await page.keyboard.press("Control+z"); await idle(page);
  ok((await words(page, 0)).includes("Tecnico"), "desfazer devolve");
  await page.keyboard.press("Control+y"); await idle(page);
  ok(!(await words(page, 0)).includes("Tecnico"), "refazer apaga de novo");
  // ---- substituir texto
  await page.keyboard.press("s");
  w = await wordAt(page, 0, "13.482,00");
  ok(!!w, "acha 13.482,00");
  await page.mouse.click(w.x, w.y);
  await page.waitForTimeout(250);
  ok(await page.evaluate(() => !!document.querySelector(".editor.repl")), "editor de troca aberto");
  await page.screenshot({ path: S + "04_replace_edit.png" });
  await page.keyboard.press("Control+a");
  await page.keyboard.type("9.876,54");
  await page.keyboard.press("Enter");
  await idle(page);
  ws = await words(page, 0);
  ok(!ws.includes("13.482,00"), "original trocado sai");
  let objs = await objects(page, 0);
  ok(objs.some((o) => o.kind === "text" && o.props.text === "9.876,54"), "novo texto como objeto", objs.map((o) => o.props && o.props.text));
  await page.screenshot({ path: S + "05_replaced.png" });
  // ---- texto novo
  await page.keyboard.press("t");
  let p = await pt(page, 0, 300, 760);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => !!document.querySelector(".editor.text")), "editor de texto aberto");
  await page.keyboard.type("Revisado em obra");
  await page.screenshot({ path: S + "06_text_typing.png" });
  await page.keyboard.press("Control+Enter");
  await idle(page);
  objs = await objects(page, 0);
  const tx = objs.find((o) => o.kind === "text" && o.props.text === "Revisado em obra");
  ok(!!tx, "texto inserido");
  // ---- selecionar e mover
  await page.keyboard.press("v");
  p = await pt(page, 0, (tx.bounds[0] + tx.bounds[2]) / 2, (tx.bounds[1] + tx.bounds[3]) / 2);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(250);
  ok(await page.evaluate(() => !!EQP.Sel()), "texto selecionado");
  ok(await page.evaluate(() => !document.getElementById("floatbar").hidden), "barra flutuante");
  await page.screenshot({ path: S + "07_selected.png" });
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  await page.mouse.move(p.x + 40, p.y + 20, { steps: 5 }); await page.mouse.move(p.x + 80, p.y + 40, { steps: 5 });
  await page.mouse.up();
  await idle(page);
  objs = await objects(page, 0);
  const tx2 = objs.find((o) => o.kind === "text" && o.props.text === "Revisado em obra");
  const s = await page.evaluate(() => EQP.View.S());
  ok(tx2 && Math.abs((tx2.bounds[0] - tx.bounds[0]) - 80 / s) < 1.5, "texto movido", tx2 && [tx2.bounds[0] - tx.bounds[0], 80 / s]);
  // redimensionar pelo canto
  await page.waitForTimeout(300);
  const g = await page.evaluate(() => { const e = document.querySelector('.grip[data-h="se"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  ok(!!g, "grip se");
  if (g) {
    await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x + 60, g.y + 30, { steps: 6 }); await page.mouse.up();
    await idle(page);
    objs = await objects(page, 0);
    const tx3 = objs.find((o) => o.kind === "text" && o.props.text === "Revisado em obra");
    ok(tx3 && tx3.props.size > tx2.props.size * 1.1, "letra maior ao arrastar o canto", tx3 && tx3.props.size);
  }
  // excluir com Delete e desfazer
  await page.keyboard.press("Delete"); await idle(page);
  objs = await objects(page, 0);
  ok(!objs.some((o) => o.props && o.props.text === "Revisado em obra"), "Delete exclui");
  await page.keyboard.press("Control+z"); await idle(page);
  objs = await objects(page, 0);
  ok(objs.some((o) => o.props && o.props.text === "Revisado em obra"), "desfazer exclusão");
  // ---- nuvem, seta, retângulo, marca-texto
  const drag = async (a, b) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up(); await idle(page); };
  await page.keyboard.press("c"); await drag(await pt(page, 0, 60, 420), await pt(page, 0, 260, 520));
  await page.keyboard.press("a"); await drag(await pt(page, 0, 300, 560), await pt(page, 0, 420, 480));
  await page.keyboard.press("q"); await drag(await pt(page, 0, 320, 600), await pt(page, 0, 520, 680));
  await page.keyboard.press("h");
  const h1 = await wordAt(page, 0, "Fulano"), h2 = await wordAt(page, 0, "Fulano", 1);
  if (h1) await drag({ x: h1.x - 5, y: h1.y }, { x: h1.x1 + 2, y: h1.y });
  objs = await objects(page, 0);
  const kinds = objs.map((o) => o.kind);
  ok(kinds.includes("cloud") && kinds.includes("arrow") && kinds.includes("rect"), "formas inseridas", kinds);
  ok(kinds.includes("highlight"), "marca-texto inserido", kinds);
  await page.screenshot({ path: S + "08_shapes.png" });
  // ---- carimbo
  await page.keyboard.press("k");
  await page.waitForTimeout(200);
  await page.click(".lib-item[title='APROVADO']");
  p = await pt(page, 0, 450, 100);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  await page.screenshot({ path: S + "09_stamp_hover.png" });
  await page.mouse.click(p.x, p.y);
  await idle(page);
  objs = await objects(page, 0);
  ok(objs.some((o) => o.kind === "stamp"), "carimbo inserido");
  ok(await page.evaluate(() => EQP.Tool.id) === "select", "volta para Selecionar após carimbar");
  await page.screenshot({ path: S + "10_stamp.png" });
  // ---- linhas em branco
  await page.keyboard.press("Escape");
  await page.keyboard.press("l");
  const before = await page.evaluate(() => EQP.Engine.call("words", 0).then((r) => r.words.find((w) => w.t === "Courier:") ));
  p = await pt(page, 0, 100, 300);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(120);
  await page.screenshot({ path: S + "10b_space_hover.png" });
  await page.mouse.click(p.x, p.y);
  await idle(page);
  const after = await page.evaluate(() => EQP.Engine.call("words", 0).then((r) => r.words.find((w) => w.t === "Courier:")));
  ok(before && after && after.o[1] - before.o[1] > 20, "espaço inserido empurra o texto", [before && before.o, after && after.o]);
  // ---- páginas
  await page.keyboard.press("p");
  await page.waitForTimeout(200);
  await page.screenshot({ path: S + "11_pages.png" });
  await page.click("text=À direita");
  await idle(page);
  ok(await page.evaluate(() => EQP.Doc.pages[0].rot) === 90, "folha girada", await page.evaluate(() => EQP.Doc.pages[0]));
  await page.keyboard.press("Control+z"); await idle(page);
  ok(await page.evaluate(() => EQP.Doc.pages[0].rot) === 0, "desfazer giro");
  // ---- busca
  await page.keyboard.press("Control+f");
  await page.waitForTimeout(150);
  await page.keyboard.type("fulano");
  await page.waitForTimeout(900);
  const nh = await page.evaluate(() => EQP.Search.hits.length);
  ok(nh >= 70, "busca acha ocorrências", nh);
  await page.screenshot({ path: S + "12_search.png" });
  // ---- salvar (gera os bytes)
  const out = await page.evaluate(async () => { const r = await EQP.buildOutput(); return { n: r.bytes.length, baked: r.baked, b64: btoa(Array.from(r.bytes.subarray(0, 8)).map((c) => String.fromCharCode(c)).join("")) }; });
  ok(out.n > 3000 && out.baked >= 6, "gera o PDF com objetos incorporados", out);
} catch (e) { console.log("ERRO no teste:", e.message); await page.screenshot({ path: S + "99_erro.png" }); }
console.log("erros do console:", errs.slice(0, 15));
report();
await browser.close();
