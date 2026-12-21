// 3.37: Salvar › Reduzir o tamanho do PDF (todas as marcas)
import fs from "fs";
import { start, open, S } from "./lib.mjs";
const { browser, page: p, errs } = await start();
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x)); } };
const mupdf = await import("../node_modules/mupdf/dist/mupdf.js");
try {
  await p.evaluate(() => { window.showSaveFilePicker = undefined; });
  await open(p, "shr/laudo12.pdf"); await p.waitForTimeout(600);
  const run = async (mb, save) => {
    await p.click("#saveMenuBtn"); await p.waitForTimeout(250);
    await p.click("text=Reduzir o tamanho do PDF…"); await p.waitForSelector(".shrink-dlg");
    const dflt = await p.inputValue(".shrink-max input");
    if (mb != null) await p.fill(".shrink-max input", String(mb));
    await p.click(".dialog .btn.primary");
    await p.waitForSelector(".shrink-res", { timeout: 180000 });
    const txt = await p.textContent(".dialog"), title = await p.textContent(".dialog h2");
    let file = null;
    if (save) { const [dl] = await Promise.all([p.waitForEvent("download"), p.click(".dialog .btn.primary")]); file = S + "t38_" + dl.suggestedFilename(); await dl.saveAs(file); file = { path: file, name: dl.suggestedFilename() }; }
    else await p.keyboard.press("Escape");
    await p.waitForTimeout(400);
    return { dflt, txt, title, file, last: await p.evaluate(() => window.__shrinkLast) };
  };
  // 1) limite de 10 MB (Gov.br): basta o primeiro degrau
  let r = await run(null, true);
  ok(r.dflt === "10", "o limite sugerido é 10 MB", r.dflt);
  ok(r.title === "PDF reduzido" && r.last.fits && r.last.from > 12e6 && r.last.size < 9.7e6, "12 MB de fotos passam a caber em 10 MB", r.last);
  ok(r.last.step && r.last.step.dpi === 300 && r.last.st.changed === 4, "parou no degrau mais leve que coube (300 dpi, 4 fotos)", r.last);
  ok(/cabe em 10 MB/.test(r.txt) && /300 dpi/.test(r.txt) && /Textos e desenhos em linha ficaram iguais/.test(r.txt), "a janela diz o antes, o depois e o que foi feito", r.txt);
  const bytes = fs.readFileSync(r.file.path);
  ok(/laudo12_reduzido\.pdf$/.test(r.file.name) && bytes.slice(0, 5).toString() === "%PDF-" && bytes.length === r.last.size, "salva um PDF novo, com _reduzido no nome", [r.file.name, bytes.length]);
  const d = new mupdf.PDFDocument(bytes), pg = d.loadPage(0), st = JSON.parse(pg.toStructuredText("preserve-images").asJSON());
  const imgs = st.blocks.filter((b) => b.type === "image"), text = st.blocks.filter((b) => b.type === "text").map((b) => b.lines.map((l) => l.text).join(" ")).join(" ");
  ok(d.countPages() === 1 && imgs.length === 4 && /Laudo de teste/.test(text), "o PDF reduzido abre, com o texto e as 4 fotos no lugar", [imgs.length, text]);
  ok(imgs.every((b) => Math.abs(b.bbox.w - 226.8) < 1.5), "as fotos continuam do mesmo tamanho na folha", imgs.map((b) => b.bbox));
  ok((await p.evaluate(() => EQP.Doc.name)) .endsWith("laudo12.pdf"), "o arquivo aberto continua o mesmo");
  // 2) limite bem menor: desce os degraus até caber
  r = await run(0.3, false);
  ok(r.last.fits && r.last.size <= 0.3e6 && r.last.step.dpi < 300 && r.last.tried.length >= 3, "com limite de 0,3 MB desce os degraus até caber", r.last);
  ok(r.last.tried.every((t, i, a) => i === 0 || t.size <= a[i - 1].size), "cada degrau fica menor que o anterior", r.last.tried);
  // 3) PDF só de desenho e texto: nada a diminuir nas imagens; avisa quando não cabe
  await open(p, "areas/planta_texto.pdf"); await p.waitForTimeout(600);
  r = await run(0.2, false);
  ok(r.last.fits && !r.last.step, "PDF de desenho pequeno: só recompacta", r.last);
  await p.evaluate(() => EQP.prefs && EQP.prefs.set && EQP.prefs.set("shrinkMb", 10));
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
console.log(`OK: ${pass} passaram, ${fail} falharam`);
await browser.close();
process.exit(fail ? 1 : 0);
