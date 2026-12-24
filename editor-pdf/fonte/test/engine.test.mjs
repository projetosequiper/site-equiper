// Testes do motor (Node). Uso: node test/engine.test.mjs
import * as mupdf from "mupdf";
import fs from "fs";
import { createRequire } from "module";
import { fileURLToPath } from "url";
const require = createRequire(import.meta.url);
const { createEngine } = require("../src/engine.js");

const S = process.env.EQP_TMP || fileURLToPath(new URL("./arquivos/", import.meta.url));
const warnings = [];
mupdf.setLog({ error: (m) => warnings.push("E " + m), warning: (m) => warnings.push("W " + m) });

let pass = 0, failN = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) pass++;
  else { failN++; failures.push(name + (extra !== undefined ? " → " + JSON.stringify(extra) : "")); console.log("  ✗", name, extra !== undefined ? JSON.stringify(extra) : ""); }
}
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;
const section = (t) => console.log("•", t);
const read = (f) => new Uint8Array(fs.readFileSync(S + f));
const reopen = (bytes) => mupdf.Document.openDocument(bytes, "application/pdf").asPDF();
const textOf = (doc, i) => { const p = doc.loadPage(i); const t = p.toStructuredText("").asText(); p.destroy(); return t; };

const E = createEngine(mupdf, {});

// ------------------------------------------------------------------ abrir, texto, busca
section("abrir e ler");
{
  const r = E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  ok(r.count === 3 && r.pages.length === 3, "3 páginas", r.count);
  ok(near(r.pages[0].w, 595.28) && near(r.pages[0].h, 841.89), "tamanho A4", r.pages[0]);
  ok(r.journal.canUndo === false, "histórico vazio");
  const w = E.words(0);
  ok(w.words.length > 300, "palavras extraídas", w.words.length);
  const tec = w.words.find((x) => x.t === "Tecnico");
  ok(tec && w.fonts[tec.f].bold && tec.s === 18, "fonte/tamanho da palavra", tec && w.fonts[tec.f]);
  const L = E.lines(0);
  ok(L.length > 3 && L.every((l) => l.q.length === l.t.length * 8), "linhas com a posição de cada letra (copiar texto)", L.length);
  ok(L.some((l) => /R\$ 10\.482,00/.test(l.t)) && L[0].t.startsWith("Laudo"), "texto das linhas na ordem de leitura", L.slice(0, 4).map((l) => l.t));
  const s1 = E.searchPages({ query: "fulano", from: 0, to: 3 });
  ok(s1.hits.length === 72, "busca sem diferenciar maiúsculas", s1.hits.length);
  const s2 = E.searchPages({ query: "técnico", from: 0, to: 1 });
  ok(s2.hits.length === 1, "busca ignora acento", s2.hits.length);
  const s3 = E.searchPages({ query: "fulano", from: 0, to: 3, caseSensitive: true });
  ok(s3.hits.length === 0, "busca exata", s3.hits.length);
}

// ------------------------------------------------------------------ desenho
section("desenho");
{
  const r = E.renderRegion({ page: 0, k: 1.5, x: 0, y: 0, w: 893, h: 1263 });
  let dark = 0; for (let i = 0; i < r.pixels.length; i += 4) if (r.pixels[i] < 128) dark++;
  ok(r.w === 893 && r.h === 1263 && r.pixels.length === 893 * 1263 * 4, "base da página", [r.w, r.h]);
  ok(dark > 5000, "há tinta na página", dark);
  const d = E.renderRegion({ page: 0, k: 8, x: 800, y: 400, w: 600, h: 300 });
  ok(d.w === 600 && d.h === 300, "região com zoom 8x");
}

// ------------------------------------------------------------------ objetos
section("objetos");
let ids = {};
{
  const add = (spec) => E.addObject(0, spec);
  ids.rect = add({ kind: "rect", rect: [100, 100, 220, 160] }).id;
  ids.cloud = add({ kind: "cloud", rect: [300, 100, 480, 200] }).id;
  ids.arrow = add({ kind: "arrow", a: [100, 300], b: [260, 360] }).id;
  ids.hl = add({ kind: "highlight", quads: [E.words(0).words.find((x) => x.t === "Fulano").q] }).id;
  const t = add({ kind: "text", text: "Olá ção\nsegunda linha Ø25 ≥ Δ", px: 300, py: 300, size: 12, color: [0, 0, 1] });
  ids.text = t.id;
  ids.note = add({ kind: "note", text: "Conferir cota do reservatório com a arquitetura antes de liberar.", px: 320, py: 380 }).id;
  ids.img = add({ kind: "image", data: read("assinatura.png"), x: 100, y: 500, w: 200, h: 80, name: "assinatura" }).id;
  ids.stamp = add({ kind: "stamp", text: "APROVADO", sub: "Equiper Engenharia · 29/11/2026", x: 320, y: 520, h: 50 }).id;
  const list = E.objects(0);
  ok(list.length === 8, "8 objetos listados", list.map((o) => o.kind));
  ok(list.every((o) => o.ours), "todos marcados como nossos");
  ok(near(t.object.bounds[0], 300) && near(t.object.bounds[1], 300), "texto ancorado no canto", t.object.bounds);
  const j = E.journal();
  ok(j.position === 8 && j.canUndo && /carimbo/i.test(j.undoName), "8 etapas no histórico", j);
  for (const [k, id] of Object.entries(ids)) {
    const r = E.renderObject({ page: 0, id, k: 2 });
    let op = 0, tr = 0; for (let i = 3; i < r.pixels.length; i += 4) { if (r.pixels[i] === 0) tr++; else op++; }
    ok(r && op > 50 && (k === "note" || tr > 50), "desenho do objeto " + k, r && [r.w, r.h, op, tr]);
  }
  const note = list.find((o) => o.kind === "note");
  ok(near(note.bounds[2] - note.bounds[0], 170, 1.5), "nota com largura fixa (quebra de linha)", note.bounds);
  ok(note.bounds[3] - note.bounds[1] > 30, "nota com mais de uma linha", note.bounds);

  // mover
  let u = E.updateObject(0, ids.text, { move: [10, 20] });
  ok(near(u.object.bounds[0], 310) && near(u.object.bounds[1], 320) && near(u.object.props.px, 310), "mover texto", u.object.bounds);
  u = E.updateObject(0, ids.img, { move: [5, 5] });
  ok(near(u.object.bounds[0], 105) && near(u.object.bounds[3], 585), "mover imagem", u.object.bounds);
  u = E.updateObject(0, ids.img, { rect: [100, 500, 250, 560] });
  ok(near(u.object.bounds[2], 250) && near(u.object.bounds[3], 560), "redimensionar imagem", u.object.bounds);
  let ro = E.renderObject({ page: 0, id: ids.img, k: 2 });
  let op = 0; for (let i = 3; i < ro.pixels.length; i += 4) if (ro.pixels[i] > 0) op++;
  ok(op > 300, "imagem continua desenhada após redimensionar", op);
  u = E.updateObject(0, ids.arrow, { b: [300, 300], color: [0, 0.4, 0.9], width: 3 });
  ok(near(u.object.line[1][0], 300) && near(u.object.props.color[2], 0.9, 0.01), "seta: ponta e cor", u.object.line);
  u = E.updateObject(0, ids.cloud, { rect: [300, 100, 520, 240] });
  ok(near(u.object.rect[2], 520) && near(u.object.rect[3], 240), "nuvem redimensionada", u.object.rect);
  u = E.updateObject(0, ids.rect, { move: [-20, 0], color: [0, 0.5, 0], width: 3 });
  ok(near(u.object.rect[0], 80) && near(u.object.props.width, 3, 0.01), "retângulo: mover e estilo", u.object);
  // editar texto
  u = E.updateObject(0, ids.text, { text: "Texto editado", bold: true, size: 14 });
  ok(u.object.props.text === "Texto editado" && u.object.props.bold && near(u.object.bounds[0], 310), "editar texto mantém a posição", u.object.bounds);
  u = E.updateObject(0, ids.text, { scale: 2 });
  ok(near(u.object.props.size, 28), "escala dobra a fonte", u.object.props.size);
  u = E.updateObject(0, ids.stamp, { text: "REVISADO", color: [0, 0.45, 0.2] });
  ok(u.object.props.text === "REVISADO" && near(u.object.bounds[3] - u.object.bounds[1], 50, 1), "carimbo: trocar texto mantém altura", u.object.bounds);
  // duplicar e excluir
  const dup = E.duplicateObject(0, ids.img, 30, 30);
  ok(dup.id && dup.id !== ids.img && near(dup.object.bounds[0], 130), "duplicar imagem", dup.object.bounds);
  ro = E.renderObject({ page: 0, id: dup.id, k: 2 }); op = 0; for (let i = 3; i < ro.pixels.length; i += 4) if (ro.pixels[i] > 0) op++;
  ok(op > 300, "cópia da imagem desenha", op);
  const dupT = E.duplicateObject(0, ids.text, 0, 40);
  ok(dupT.object.props.text === "Texto editado" && near(dupT.object.props.py, 360), "duplicar texto", dupT.object.props);
  E.deleteObjects(0, [dup.id, dupT.id]);
  ok(E.objects(0).length === 8, "excluir cópias", E.objects(0).length);
  // desfazer / refazer
  const before = E.journal().position;
  E.undo(); ok(E.objects(0).length === 10, "desfazer a exclusão traz os 2 de volta", E.objects(0).length);
  E.redo(); ok(E.objects(0).length === 8 && E.journal().position === before, "refazer");
  // busca acha o texto dos objetos? (o conteúdo da página não inclui anotações; conferimos após salvar)
}

// ------------------------------------------------------------------ salvar
section("salvar");
{
  const flat = E.exportDoc({ flatten: true, cleanMeta: true });
  const d = reopen(flat.bytes);
  const p = d.loadPage(0);
  ok(flat.baked === 8, "8 objetos incorporados", flat.baked);
  ok(p.getAnnotations().length === 0, "sem anotações após incorporar", p.getAnnotations().length);
  ok(p.search("Texto editado").length === 1, "texto do objeto virou conteúdo pesquisável");
  ok(p.search("REVISADO").length === 1, "texto do carimbo pesquisável");
  ok(!d.getMetaData("info:Producer"), "metadados limpos", d.getMetaData("info:Producer"));
  p.destroy(); d.destroy();
  ok(E.objects(0).length === 8 && E.journal().position > 0, "documento aberto continua com objetos editáveis");
  const keep = E.exportDoc({ flatten: false });
  const E2 = createEngine(mupdf, {});
  const r2 = E2.open(keep.bytes, "x.pdf");
  const objs = E2.objects(0);
  ok(r2.count === 3 && objs.length === 8 && objs.every((o) => o.ours), "sem incorporar: reabre com objetos editáveis", objs.length);
  const t = objs.find((o) => o.kind === "text");
  const u = E2.updateObject(0, t.id, { text: "Editado depois de reabrir" });
  ok(u.object.props.text === "Editado depois de reabrir", "editar após reabrir");
  E2.close();
}

// ------------------------------------------------------------------ apagar
section("apagar");
{
  E.open(read("denso.pdf"), "denso.pdf");
  const w = E.words(0).words;
  const lineOf = (n) => w.filter((x) => x.l === n).map((x) => x.t).join(" ");
  const target = w.find((x) => x.t === "11.250,00");
  const l = target.l;
  const above = lineOf(l - 1), below = lineOf(l + 1);
  const r = E.erase({ marks: [{ page: 0, kind: "word", quads: [target.q] }] });
  const w2 = E.words(0).words;
  const all = w2.map((x) => x.t).join(" ");
  ok(!all.includes("11.250,00"), "palavra apagada");
  ok(all.includes("10.250,00") && all.includes("12.250,00"), "linhas vizinhas intactas (tabela densa)");
  ok(all.includes("23.500,00") && all.includes("CM9-4"), "resto da linha intacto");
  ok(r.leftovers.length === 0, "conferência sem sobras", r.leftovers);
  ok(above === w2.filter((x) => x.l === l - 1).map((x) => x.t).join(" ") || all.includes(above.split(" ").slice(-1)[0]), "linha de cima igual");
  // área
  const a = w2.find((x) => x.t === "Item" );
  const r2 = E.erase({ marks: [{ page: 0, kind: "area", rect: [55, 780, 300, 800] }], blackBoxes: true });
  ok(r2.leftovers.length === 0, "área sem sobras", r2.leftovers);
  // busca parcial dentro de palavra: "250" em "12.250,00"
  const hit = E.searchPages({ query: "12.250", from: 0, to: 1 }).hits[0];
  E.erase({ marks: [{ page: 0, kind: "word", quads: hit.quads }] });
  const all3 = E.words(0).words.map((x) => x.t).join(" ");
  ok(all3.includes(",00") && !all3.includes("12.250"), "busca parcial apaga só o trecho", all3.match(/R\$ ?,00|,00/g)?.length);
  // texto inclinado e vertical
  const inc = E.words(0).words.find((x) => x.t === "INCLINADO"), ver = E.words(0).words.find((x) => x.t === "VERTICAL");
  E.erase({ marks: [{ page: 0, kind: "word", quads: [inc.q] }, { page: 0, kind: "word", quads: [ver.q] }] });
  const all4 = E.words(0).words.map((x) => x.t);
  ok(all4.includes("TUBO") && all4.includes("30") && all4.includes("graus") && !all4.includes("INCLINADO"), "texto inclinado: só a palavra", all4.filter((t) => /TUBO|30|graus|INCL/.test(t)));
  ok(all4.includes("COTA") && all4.includes("2,50") && !all4.includes("VERTICAL"), "texto vertical: só a palavra");
  E.undo(); E.undo(); E.undo(); E.undo();
  ok(E.words(0).words.some((x) => x.t === "11.250,00") && E.words(0).words.some((x) => x.t === "INCLINADO"), "desfazer devolve tudo");
  // arquivo salvo não contém o texto apagado
  E.redo();
  const out = E.exportDoc({ flatten: true }).bytes;
  const raw = Buffer.from(out).toString("latin1");
  const d = reopen(out);
  ok(!textOf(d, 0).includes("11.250,00"), "texto apagado não está no arquivo salvo");
  d.destroy();
}

// ------------------------------------------------------------------ substituir
section("substituir texto");
{
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  const W = E.words(0), w = W.words;
  const rep = (word, newText, align) => {
    const x = E.words(0).words.find((y) => y.t === word);
    const F = E.words(0).fonts[x.f];
    return E.replaceText({ page: 0, quads: [x.q], origin: x.o, oldText: x.t, fontInfo: F, size: x.s, color: x.c, newText, align });
  };
  const orig = w.find((y) => y.t === "13.482,00");
  const right = orig.q[2];
  const r = rep("13.482,00", "9.500,00", "right");
  ok(r.id > 0 && near(r.object.props.size, 11) && r.object.props.font === "sans", "substituição cria objeto de texto", r.object.props);
  // o conteúdo da página perdeu o original; ao salvar, o novo aparece alinhado à direita
  ok(!E.words(0).words.some((y) => y.t === "13.482,00"), "original removido");
  ok(E.words(0).words.some((y) => y.t === "12.482,00") && E.words(0).words.some((y) => y.t === "14.482,00"), "vizinhos intactos");
  const r2 = rep("30", "45", "left");
  const r3 = rep("Tecnico", "Técnico", "left");
  ok(r3.object.props.bold === true && near(r3.object.props.size, 18), "negrito e tamanho copiados", r3.object.props);
  const r4 = rep("revisao", "revisão", "left");
  ok(r4.object.props.italic === true && near(r4.object.props.color[2], 0.8, 0.01), "itálico e cor copiados", r4.object.props);
  ok(E.journal().position === 4, "cada substituição é uma etapa", E.journal().position);
  const out = reopen(E.exportDoc({ flatten: true }).bytes);
  const p = out.loadPage(0);
  const chars = [];
  p.toStructuredText("preserve-whitespace").walk({ onChar(c, o, f, s, q) { chars.push({ c, o, q, s, f: f.getName() }); } });
  const txt = chars.map((c) => c.c).join("");
  ok(txt.includes("9.500,00") && txt.includes("45") && txt.includes("Técnico") && txt.includes("revisão"), "novos textos no arquivo salvo");
  const i9 = txt.indexOf("9.500,00"), lastCh = chars[i9 + 7], firstCh = chars[i9];
  ok(near(lastCh.q[2], right, 0.4), "alinhado à direita na posição original", [lastCh.q[2], right]);
  ok(near(firstCh.o[1], orig.o[1], 0.05), "mesma linha de base", [firstCh.o[1], orig.o[1]]);
  ok(near(firstCh.s, 11, 0.05), "mesmo tamanho", firstCh.s);
  const iT = txt.indexOf("Técnico");
  ok(near(chars[iT].o[0], w.find((y) => y.t === "Tecnico").o[0], 0.05), "esquerda: mesma origem");
  p.destroy(); out.destroy();
  E.undo();
  ok(E.words(0).words.some((y) => y.t === "revisao") && E.objects(0).length === 3, "desfazer substituição em um passo", E.objects(0).length);
  // texto vertical
  E.open(read("denso.pdf"), "denso.pdf");
  const v = E.words(0).words.find((y) => y.t === "VERTICAL");
  const rv = E.replaceText({ page: 0, quads: [v.q], origin: v.o, oldText: v.t, fontInfo: E.words(0).fonts[v.f], size: v.s, color: v.c, newText: "HORIZONTAL", align: "left" });
  ok(near(rv.object.props.angle, 90, 0.5), "texto vertical: ângulo copiado", rv.object.props.angle);
  const o2 = reopen(E.exportDoc({ flatten: true }).bytes), p2 = o2.loadPage(0);
  const cs = [];
  p2.toStructuredText("preserve-whitespace").walk({ onChar(c, o, f, s, q) { cs.push({ c, o, q }); } });
  const t2 = cs.map((c) => c.c).join(""), ih = t2.indexOf("HORIZONTAL");
  ok(ih >= 0, "novo texto vertical presente");
  if (ih >= 0) {
    ok(near(cs[ih].o[0], v.o[0], 0.1) && near(cs[ih].o[1], v.o[1], 0.1), "vertical: mesma origem", [cs[ih].o, v.o]);
    ok(cs[ih + 5].o[1] < cs[ih].o[1] - 10 && near(cs[ih + 5].o[0], cs[ih].o[0], 0.1), "vertical: sobe na página", [cs[ih].o, cs[ih + 5].o]);
  }
  p2.destroy(); o2.destroy();
  // substituir todos
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  const before = E.searchPages({ query: "fulano" }).hits.length;
  const ra = E.replaceAll({ query: "fulano", newText: "Beltrano" });
  ok(ra.count === before && ra.pages.length === 3, "substituir todos: todas as ocorrências", [ra.count, before]);
  ok(E.searchPages({ query: "fulano" }).hits.length === 0, "substituir todos: originais removidos");
  ok(E.journal().position === 1, "substituir todos é uma etapa", E.journal().position);
  const o3 = reopen(E.exportDoc({ flatten: true }).bytes);
  let nb = 0; for (let k = 0; k < 3; k++) nb += (textOf(o3, k).match(/Beltrano/g) || []).length;
  ok(nb === before, "substituir todos: novos textos no arquivo", nb);
  o3.destroy();
  E.undo();
  ok(E.searchPages({ query: "fulano" }).hits.length === before, "substituir todos: desfazer");
  const rz = E.replaceAll({ query: "nao existe isso", newText: "x" });
  ok(rz.count === 0 && !E.journal().canUndo, "substituir todos sem ocorrências não altera nada");
}

// ------------------------------------------------------------------ linhas em branco
section("linhas em branco");
{
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  const inkBands = () => {
    const r = E.renderRegion({ page: 0, k: 1, x: 0, y: 0, w: 596, h: Math.ceil(E.info().pages[0].h) });
    const rows = []; for (let y = 0; y < r.h; y++) { let d = 0; for (let x = 0; x < r.w; x++) if (r.pixels[(y * r.w + x) * 4] < 128) d++; rows.push(d); }
    const bands = []; let on = false, st = 0;
    for (let y = 0; y < rows.length; y++) { if (rows[y] > 0 && !on) { on = true; st = y; } if (rows[y] === 0 && on) { on = false; bands.push([st, y]); } }
    return bands;
  };
  const yOf = (t) => E.words(0).words.find((y) => y.t === t).o[1];
  const nWords = () => E.words(0).words.length;
  const n0 = nWords(), bands0 = inkBands(), y0 = yOf("13.482,00");
  const cloud = E.addObject(0, { kind: "cloud", rect: [100, 300, 200, 360] });
  const txt = E.addObject(0, { kind: "text", text: "abaixo", px: 300, py: 400 });
  const top = E.addObject(0, { kind: "rect", rect: [400, 40, 500, 70] });
  // corte num vão entre linhas (a linha 0 termina em 105 e a linha 1 começa em 112)
  E.shiftContent({ page: 0, mode: "insert", at: 110, height: 50, resize: true });
  let inf = E.info();
  ok(near(inf.pages[0].h, 891.89, 0.05), "página cresceu 50 pt", inf.pages[0].h);
  ok(near(yOf("13.482,00"), y0 + 50, 0.1), "texto desceu 50 pt");
  ok(nWords() === n0, "inserir não perde palavras", [nWords(), n0]);
  let objs = E.objects(0);
  const oc = objs.find((o) => o.kind === "cloud"), ot = objs.find((o) => o.kind === "text"), orr = objs.find((o) => o.kind === "rect");
  ok(near(oc.rect[1], 350) && near(ot.bounds[1], 450) && near(ot.props.py, 450), "objetos abaixo desceram junto", [oc.rect, ot.bounds]);
  ok(near(orr.rect[1], 40), "objeto acima ficou no lugar", orr.rect);
  let b1 = inkBands();
  ok(b1.length === bands0.length && near(b1[2][0], bands0[2][0] + 50, 1.5), "todas as linhas continuam visíveis após inserir", [b1.length, bands0.length]);
  E.shiftContent({ page: 0, mode: "remove", at: 110, height: 50, resize: true });
  inf = E.info();
  ok(near(inf.pages[0].h, 841.89, 0.05), "remover a faixa devolve a altura", inf.pages[0].h);
  ok(near(yOf("13.482,00"), y0, 0.1), "texto voltou");
  ok(nWords() === n0, "remover faixa vazia não perde palavras", [nWords(), n0]);
  b1 = inkBands();
  ok(b1.length === bands0.length && b1.every((b, k) => near(b[0], bands0[k][0], 1.5)), "todas as linhas visíveis no lugar original", [b1.length, bands0.length]);
  ok(near(E.objects(0).find((o) => o.kind === "cloud").rect[1], 300), "objetos voltaram");
  // várias operações seguidas não perdem nada
  E.shiftContent({ page: 0, mode: "insert", at: 300, height: 30, resize: true });
  E.shiftContent({ page: 0, mode: "insert", at: 500, height: 30, resize: true });
  E.shiftContent({ page: 0, mode: "insert", at: 70, height: 20, resize: true });
  ok(nWords() === n0 && inkBands().length === bands0.length, "três inserções seguidas: nada perdido", [nWords(), inkBands().length]);
  E.undo(); E.undo(); E.undo();
  // corte passando no meio de uma linha: a linha fica inteira de um lado
  E.shiftContent({ page: 0, mode: "insert", at: 100, height: 40, resize: true });
  ok(nWords() === n0 && inkBands().length === bands0.length, "corte no meio de uma linha não apaga a linha", [nWords(), inkBands().length]);
  ok(near(E.info().pages[0].h, 881.89, 0.05), "página cresce exatamente a altura pedida");
  ok(near(yOf("10.482,00"), 101.89, 0.1) && near(yOf("11.482,00"), 123.89 + 40, 0.1), "linha cortada fica em cima; a seguinte desce");
  E.undo();
  // remover uma faixa que cobre as linhas 1 e 2 (centros em 119,6 e 141,6)
  const r = E.shiftContent({ page: 0, mode: "remove", at: 108, height: 44, resize: true });
  const ws = E.words(0).words.map((x) => x.t).join(" ");
  ok(!ws.includes("11.482,00") && !ws.includes("12.482,00") && ws.includes("10.482,00") && ws.includes("13.482,00"), "remover faixa apaga só as linhas dentro dela");
  ok(nWords() === n0 - 24 && inkBands().length === bands0.length - 2, "restante das linhas visível", [nWords(), inkBands().length]);
  ok(near(yOf("13.482,00"), y0 - 44, 0.1), "o que está abaixo sobe a altura da faixa", [yOf("13.482,00"), y0]);
  const d = reopen(E.exportDoc({ flatten: true }).bytes);
  const p = d.loadPage(0);
  ok(p.search("13.482,00").length === 1 && p.search("11.482,00").length === 0, "arquivo salvo: sem cópia escondida e sem o texto removido");
  p.destroy(); d.destroy();
  E.undo();
  // faixa que corta linhas nas duas pontas: remove só o que tem o centro dentro e encosta o resto, sem sobrepor
  E.shiftContent({ page: 0, mode: "remove", at: 98, height: 44, resize: true });   // 98..142: centros 119,6 e 141,6 dentro; linha 0 (97,6) fora
  const ws2 = E.words(0).words.map((x) => x.t).join(" ");
  ok(ws2.includes("10.482,00") && !ws2.includes("11.482,00") && !ws2.includes("12.482,00") && ws2.includes("13.482,00"), "faixa torta: linhas com centro dentro saem, as outras ficam inteiras");
  const bb = inkBands();
  ok(bb.length === bands0.length - 2 && bb[2][0] >= bb[1][1], "linhas não se sobrepõem depois de remover", bb.slice(0, 4));
  E.undo();
  while (E.journal().canUndo) E.undo();
  ok(near(E.info().pages[0].h, 841.89) && nWords() === n0 && E.objects(0).length === 0, "desfazer tudo");
}

// ------------------------------------------------------------------ páginas
section("páginas");
{
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  const title = (i) => E.words(i).words.slice(0, 3).map((w) => w.t).join(" ");
  E.pageOp({ op: "rotate", pages: [0], angle: 90 });
  let inf = E.info();
  ok(inf.pages[0].rot === 90 && near(inf.pages[0].w, 841.89), "girar 90°", inf.pages[0]);
  // objeto em página girada fica em pé
  const t = E.addObject(0, { kind: "text", text: "Em pé", px: 100, py: 100, size: 20 });
  ok(near(t.object.bounds[0], 100) && t.object.bounds[2] - t.object.bounds[0] > t.object.bounds[3] - t.object.bounds[1], "texto em pé na página girada", t.object.bounds);
  const img = E.addObject(0, { kind: "image", data: read("assinatura.png"), x: 300, y: 100, w: 200, h: 80 });
  const ro = E.renderObject({ page: 0, id: img.id, k: 1 });
  ok(ro.w === 200 && ro.h === 80, "imagem em pé na página girada", [ro.w, ro.h]);
  E.undo(); E.undo(); E.undo();
  E.pageOp({ op: "duplicate", pages: [0] });
  ok(E.info().count === 4 && title(1) === "Laudo Tecnico 1", "duplicar", title(1));
  E.pageOp({ op: "reorder", order: [3, 2, 1, 0] });
  ok(title(0) === "Laudo Tecnico 3" && title(3) === "Laudo Tecnico 1", "reordenar", [title(0), title(3)]);
  E.pageOp({ op: "delete", pages: [0, 1] });
  ok(E.info().count === 2 && title(0) === "Laudo Tecnico 1", "excluir duas", title(0));
  E.pageOp({ op: "blank", at: 1 });
  ok(E.info().count === 3 && E.words(1).words.length === 0, "página em branco no meio");
  const m = E.merge({ bytes: read("denso.pdf"), at: -1 });
  ok(m.added === 1 && E.info().count === 4 && title(3).startsWith("Item 00"), "juntar PDF", title(3));
  const m2 = E.merge({ bytes: read("denso.pdf"), at: 0 });
  ok(E.info().count === 5 && title(0).startsWith("Item 00") && title(1) === "Laudo Tecnico 1", "juntar no início");
  const ex = E.extract({ pages: [0, 4] });
  const d = reopen(ex.bytes);
  ok(d.countPages() === 2, "extrair 2 páginas", d.countPages());
  d.destroy();
  let threw = false;
  try { E.pageOp({ op: "delete", pages: [0, 1, 2, 3, 4] }); } catch (e) { threw = /ao menos uma/.test(e.message); }
  ok(threw, "não deixa excluir todas");
  for (let k = 0; k < 6; k++) E.undo();
  ok(E.info().count === 3 && title(0) === "Laudo Tecnico 1" && !E.journal().canUndo, "desfazer tudo volta ao original", [E.info().count, title(0)]);
}

// ------------------------------------------------------------------ anotações de outros programas e senha
section("anotações de terceiros, falhas e senha");
{
  // documento com comentário e link de outro programa
  const src = reopen(read("denso.pdf"));
  const sp = src.loadPage(0);
  const note = sp.createAnnotation("Text"); note.setRect([400, 700, 420, 720]); note.setContents("comentário do cliente"); note.update();
  const bytes = src.saveToBuffer("").asUint8Array().slice();
  sp.destroy(); src.destroy();
  E.open(bytes, "terceiros.pdf");
  let objs = E.objects(0);
  ok(objs.length === 1 && !objs[0].ours && objs[0].kind === "other", "comentário de terceiro listado como 'outro'", objs);
  ok(E.journal().position === 0, "listar não cria etapa no histórico", E.journal());
  let threw = false;
  try { E.updateObject(0, objs[0].id, { move: [5, 5] }); } catch (e) { threw = true; }
  ok(threw && E.journal().position === 0 && !E.journal().canRedo, "alterar objeto de terceiro falha sem sujar o histórico", E.journal());
  E.addObject(0, { kind: "rect", rect: [60, 600, 160, 640] });
  const out = reopen(E.exportDoc({ flatten: true }).bytes), p = out.loadPage(0);
  ok(p.getAnnotations().length === 1 && p.getAnnotations()[0].getContents() === "comentário do cliente", "ao salvar, o comentário do cliente continua comentário");
  ok(p.getLinks().length === 1, "link preservado");
  p.destroy(); out.destroy();
  E.deleteObjects(0, [objs[0].id]);
  ok(E.objects(0).length === 1, "dá para excluir comentário de terceiro");
  // falha no meio de uma operação: desfaz e bloqueia o refazer
  const pos = E.journal().position;
  threw = false;
  try { E.addObject(0, { kind: "image", data: new Uint8Array([1, 2, 3]), x: 0, y: 0, w: 10, h: 10 }); } catch (e) { threw = true; }
  ok(threw && E.journal().position === pos && !E.journal().canRedo && E.objects(0).length === 1, "operação que falha não deixa rastro", E.journal());
  // senha
  const enc = reopen(read("doc_a4.pdf"));
  const eb = enc.saveToBuffer("encrypt=aes-256,user-password=abc,owner-password=xyz").asUint8Array().slice();
  enc.destroy();
  let r = E.open(eb, "senha.pdf");
  ok(r.needsPassword === true && !E.isOpen(), "pede senha");
  r = E.open(eb, "senha.pdf", "errada");
  ok(r.needsPassword && r.wrong, "senha errada");
  r = E.open(eb, "senha.pdf", "abc");
  ok(r.count === 3 && r.encrypted, "abre com a senha");
  E.addObject(0, { kind: "rect", rect: [10, 10, 50, 50] });
  const dec = reopen(E.exportDoc({}).bytes);
  ok(!dec.needsPassword() && dec.countPages() === 3, "cópia salva sem senha");
  dec.destroy();
  // Reunião (3.47): apagar o que foi desenhado a partir de um ponto, sem tocar no que já existia nem no que não é desenho
  {
    const n0 = E.objects(0).length, snap = E.annotIds();
    ok(snap.length >= n0 && snap.every((v) => v > 0), "annotIds: os números das anotações que já existem", [snap.length, n0]);
    ok(E.deleteNewer(snap, ["pen", "rect"], "x").n === 0 && E.objects(0).length === n0, "nada novo: não apaga nem cria etapa no histórico");
    const j0 = E.journal().position;
    E.addObject(0, { kind: "rect", rect: [200, 200, 260, 240] });
    E.addObject(1, { kind: "pen", pts: [[10, 10], [60, 40], [90, 20]], width: 2 });
    E.addObject(0, { kind: "text", text: "fica", px: 100, py: 300, size: 12 });
    E.addObject(0, { kind: "arrow", a: [20, 300], b: [90, 330] });
    const n1 = E.objects(1).length;
    const del = E.deleteNewer(snap, ["pen", "ink", "rect", "cloud", "arrow", "highlight"], "Apagar meus desenhos da reunião");
    const left = E.objects(0);
    ok(del.n === 3 && del.pages.join() === "0,1" && left.length === n0 + 1 && left.some((o) => o.kind === "text") && E.objects(1).length === n1 - 1, "deleteNewer: apaga os desenhos novos (2 folhas), deixa o texto novo e tudo o que já existia", [del, left.length, n0]);
    ok(E.journal().position === j0 + 5, "numa etapa só do histórico", [j0, E.journal().position]);
    E.undo();
    ok(E.objects(0).length === n0 + 3 && E.objects(1).length === n1, "um Desfazer traz os desenhos de volta");
    for (let k = 0; k < 4; k++) E.undo();
    ok(E.objects(0).length === n0, "e o arquivo volta ao que era");
  }
  // Salvar com senha (3.46): a cópia pede a senha, só abre com a certa, e continua com as folhas e o que foi desenhado
  const pwOut = E.exportDoc({ password: "Eq=per#2026!" });
  const lockd = reopen(pwOut.bytes);
  ok(pwOut.locked && lockd.needsPassword() && !lockd.authenticatePassword("errada") && !!lockd.authenticatePassword("Eq=per#2026!") && lockd.countPages() === 3, "Salvar com senha: a cópia só abre com a senha");
  lockd.destroy();
  r = E.open(pwOut.bytes, "protegido.pdf");
  ok(r.needsPassword === true, "o editor pede a senha da cópia protegida");
  r = E.open(pwOut.bytes, "protegido.pdf", "Eq=per#2026!");
  ok(r.count === 3 && r.encrypted, "e abre com ela");
  const again = reopen(E.exportDoc({}).bytes);
  ok(!again.needsPassword() && again.countPages() === 3, "aberta e salva de novo sem pedir senha, a cópia sai sem senha");
  again.destroy();
  for (const bad of ["abc", "com espaço", "tem,virgula", "ação1234", "", "x".repeat(65)]) {
    threw = false;
    try { E.exportDoc({ password: bad }); } catch (e) { threw = /Senha não aceita/.test(e.message); }
    ok(threw, "senha recusada: " + JSON.stringify(bad.slice(0, 12)));
  }
  ok(!reopen(E.exportDoc({}).bytes).needsPassword(), "sem senha pedida, continua saindo sem senha");
  threw = false;
  try { E.open(new Uint8Array([1, 2, 3, 4]), "lixo.pdf"); } catch (e) { threw = true; }
  ok(threw && !E.isOpen(), "arquivo inválido dá erro claro");
}

// ------------------------------------------------------------------ prancha grande
section("prancha A0");
{
  let t0 = performance.now();
  const r = E.open(read("prancha_A0.pdf"), "prancha_A0.pdf");
  const tOpen = performance.now() - t0;
  t0 = performance.now(); const base = E.renderRegion({ page: 0, k: 1600 / r.pages[0].w, x: 0, y: 0, w: 1600, h: Math.ceil(1600 * r.pages[0].h / r.pages[0].w) }); const tBase = performance.now() - t0;
  t0 = performance.now(); const det = E.renderRegion({ page: 0, k: 16 * 96 / 72, x: 30000, y: 20000, w: 2400, h: 1500 }); const tDet = performance.now() - t0;
  t0 = performance.now(); const w = E.words(0); const tWords = performance.now() - t0;
  t0 = performance.now(); const s = E.searchPages({ query: "PVC", from: 0, to: 1 }); const tSearch = performance.now() - t0;
  console.log(`   abrir ${tOpen.toFixed(0)} ms · base ${tBase.toFixed(0)} ms · detalhe 1600% (2400×1500) ${tDet.toFixed(0)} ms · palavras ${w.words.length} em ${tWords.toFixed(0)} ms · busca ${s.hits.length} em ${tSearch.toFixed(0)} ms`);
  ok(det.w === 2400 && tDet < 3000, "detalhe a 1600% sem estourar memória");
  ok(w.words.length > 20000, "palavras da prancha", w.words.length);
  const target = w.words.find((x) => x.t === "R02");
  t0 = performance.now(); E.erase({ marks: [{ page: 0, kind: "word", quads: [target.q] }] }); const tErase = performance.now() - t0;
  ok(!E.words(0).words.some((x) => x.t === "R02"), "apagar na prancha");
  console.log(`   apagar ${tErase.toFixed(0)} ms`);
}

E.close();
section("desenho à mão livre");
{
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  const strokes = [[[100, 600], [130, 620], [170, 610], [220, 650]]];
  const a = E.addObject(0, { kind: "ink", strokes, color: [0, 0.4, 0.9], width: 4 });
  ok(a.object.kind === "ink" && a.object.ours && a.object.strokes && a.object.strokes[0].length === 4, "desenho inserido", a.object);
  ok(near(a.object.props.width, 4) && a.object.bounds[0] < 100 && a.object.bounds[2] > 220, "espessura e limites", a.object.bounds);
  const m = E.updateObject(0, a.id, { move: [10, 20] });
  ok(near(m.object.strokes[0][0][0], 110) && near(m.object.strokes[0][0][1], 620), "mover desenho", m.object.strokes[0][0]);
  const b0 = m.object.bounds;
  const r = E.updateObject(0, a.id, { rect: [b0[0], b0[1], b0[0] + (b0[2] - b0[0]) * 2, b0[1] + (b0[3] - b0[1]) * 2] });
  ok(r.object.bounds[2] - r.object.bounds[0] > (b0[2] - b0[0]) * 1.8, "aumentar desenho", [b0, r.object.bounds]);
  const c = E.updateObject(0, a.id, { color: [1, 0, 0], width: 8, opacity: 0.5 });
  ok(near(c.object.props.width, 8) && near(c.object.props.opacity, 0.5, 0.02) && c.object.props.color[0] === 1, "cor, espessura e transparência", c.object.props);
  const d = E.duplicateObject(0, a.id, 12, 12);
  ok(d.object.kind === "ink" && near(d.object.strokes[0][0][0], c.object.strokes[0][0][0] + 12), "duplicar desenho");
  const dot = E.addObject(0, { kind: "ink", strokes: [[[300, 300]]], width: 6 });
  ok(dot.object.kind === "ink", "um ponto só também vira desenho");
  const out = E.exportDoc({ flatten: true });
  const doc = reopen(out.bytes), pg = doc.loadPage(0);
  ok(pg.getAnnotations().length === 0, "desenho incorporado à folha ao salvar");
  const pix = pg.toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
  const P0 = c.object.strokes[0][1], w = pix.getWidth(), px = pix.getPixels(), o = (Math.round(P0[1]) * w + Math.round(P0[0])) * 3;
  ok(px[o] > 200 && px[o + 1] < 160, "traço aparece no arquivo salvo", [px[o], px[o + 1], px[o + 2]]);
  doc.destroy();
  E.undo(); E.undo(); E.undo();
  ok(E.objects(0).filter((x) => x.kind === "ink").length === 1, "desfazer desenhos");
}

section("camadas e contagem de texto");
{
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  const a = E.addObject(0, { kind: "ink", strokes: [[[50, 50], [150, 60]]], color: [0, 0, 1], width: 2, layer: "Hidráulica" });
  const t = E.addObject(0, { kind: "text", text: "AF 5,00 m", px: 60, py: 80, size: 9, layer: "Hidráulica" });
  const g = E.addObject(0, { kind: "rect", rect: [200, 200, 260, 240] });
  const im = E.addObject(0, { kind: "stamp", text: "B-01", x: 300, y: 300, h: 20, layer: "Elétrica" });
  ok(a.object.props.layer === "Hidráulica" && t.object.props.layer === "Hidráulica" && !g.object.props.layer && im.object.props.layer === "Elétrica", "camada guardada no objeto");
  const u = E.updateObject(0, g.id, { layer: "Elétrica" });
  ok(u.object.props.layer === "Elétrica", "trocar a camada");
  const d = E.duplicateObject(0, a.id, 5, 5);
  ok(d.object.props.layer === "Hidráulica", "duplicar mantém a camada");
  const out = E.exportDoc({ flatten: false, dropLayers: ["Elétrica"] });
  ok(out.dropped === 2, "salvar sem a camada Elétrica tira 2 objetos", out.dropped);
  const doc = reopen(out.bytes);
  ok(doc.loadPage(0).getAnnotations().length === 3, "no arquivo salvo ficam 3 objetos");
  doc.destroy();
  const out2 = E.exportDoc({ flatten: false, dropLayers: ["Geral"] });
  ok(out2.dropped === 0, "Geral só pega objetos sem camada (aqui, nenhum)", out2.dropped);
  ok(E.objects(0).length === 5, "o documento aberto continua com tudo");
  const w1 = E.searchPages({ query: "Linha", from: 0, to: 1 }).hits.length, w2 = E.searchPages({ query: "Lin", from: 0, to: 1, wholeWord: true }).hits.length;
  ok(w1 > 10 && w2 === 0, "palavra inteira: “Lin” não conta dentro de “Linha”", [w1, w2]);
  ok(E.searchPages({ query: "Linha", from: 0, to: 1, wholeWord: true }).hits.length === w1, "palavra inteira acha a palavra");
}

// ------------------------------------------------------------------ Contar › Achar iguais
section("achar desenhos iguais");
{
  // símbolo: círculo (curvas) com um "rabo" e um triângulo dentro, desenhado em coordenadas locais
  const K = 8 * 0.5523;
  const sym = (extra) => [
    `18 10 m 18 ${10 + K} ${10 + K} 18 10 18 c ${10 - K} 18 2 ${10 + K} 2 10 c 2 ${10 - K} ${10 - K} 2 10 2 c ${10 + K} 2 18 ${10 - K} 18 10 c S`,
    "18 10 m 26 4 l S", "6 16 m 10 16 l 8 13 l h S", extra || "",
  ].join("\n");
  const at = (m, body) => `q ${m.join(" ")} cm\n${body}\nQ`;
  const content = [
    "0.5 w",
    at([1, 0, 0, 1, 100, 100], sym()), at([1, 0, 0, 1, 300, 100], sym()), at([1, 0, 0, 1, 500, 100], sym()),
    at([0, 1, -1, 0, 130, 280], sym()),           // girado 90°
    at([-1, 0, 0, 1, 330, 300], sym()),           // espelhado
    at([-1, 0, 0, -1, 530, 320], sym()),          // girado 180°
    at([1, 0, 0, 1, 700, 100], sym()), "650 105 m 800 105 l S",   // com um tubo passando por cima
    // não devem contar:
    at([1, 0, 0, 1, 100, 450], sym().split("\n").slice(0, 1).join("\n")),   // só o círculo
    at([1, 0, 0, 1, 300, 450], sym("4 10 m 16 10 l S")),                    // o símbolo com um traço a mais dentro
    at([1.5, 0, 0, 1.5, 500, 450], sym()),                                   // em outra escala
  ].join("\n");
  const doc = new mupdf.PDFDocument();
  const pg = doc.addPage([0, 0, 842, 595], 0, doc.newDictionary(), content);
  doc.insertPage(-1, pg);
  const bytes = doc.saveToBuffer("").asUint8Array().slice();
  doc.destroy();
  const r0 = E.open(bytes, "simbolos.pdf");
  ok(r0.count === 1, "planta de símbolos aberta");
  // o exemplo: o primeiro símbolo (PDF y para cima → tela y para baixo: y 102..118 vira 477..493)
  const t0 = Date.now();
  const r = E.findSimilar(0, [97, 470, 130, 497]);
  const ms = Date.now() - t0;
  const c = r.hits.map((h) => [Math.round(h.x), Math.round(595 - h.y)]);
  ok(r.hits.length === 7, "acha os 7 iguais (3 retos, girado, espelhado, 180°, com tubo)", c);
  const has = (x, y) => r.hits.some((h) => Math.abs(h.x - x) < 2 && Math.abs(595 - h.y - y) < 2);
  ok(has(114, 110) && has(314, 110) && has(514, 110) && has(714, 110), "os retos e o com tubo", c);
  ok(has(120, 294) && has(316, 310) && has(516, 310), "o girado 90°, o espelhado e o girado 180°", c);
  ok(!has(110, 460) && !has(314, 460), "não conta só o círculo nem o símbolo com traço a mais", c);
  ok(r.hits.find((h) => Math.abs(595 - h.y - 310) < 2 && h.x < 320).mirror === true, "marca o espelhado");
  ok(ms < 3000, "rápido", ms);
  ok(E.findSimilar(0, [700, 10, 760, 40]).error === "empty", "retângulo vazio avisa");
  const b = E.similarBegin(0, [97, 470, 130, 497]);
  ok(b.job, "procura em pedaços: começa", b);
  const s1 = E.similarStep(b.job, 1e6);
  ok(s1.done && s1.progress === 1 && s1.count >= 7, "procura em pedaços: anda até o fim", s1);
  const e1 = E.similarEnd(b.job);
  ok(e1.hits.length === 7 && e1.partial === false, "procura em pedaços: mesmo resultado", e1.hits.length);
  const b2 = E.similarBegin(0, [97, 470, 130, 497]);
  const e2 = E.similarEnd(b2.job);
  ok(e2.partial === true && e2.hits.length === 0, "interromper antes de conferir devolve o que achou até ali (nada)", e2);
  let gone = false; try { E.similarStep(b2.job, 10); } catch (err) { gone = true; }
  ok(gone, "procura encerrada não continua");
  E.close();
}

section("achar iguais girados em outro ângulo e encostados");
{
  const NL = String.fromCharCode(10);
  const K = 8 * 0.5523;
  const sym = [
    `18 10 m 18 ${10 + K} ${10 + K} 18 10 18 c ${10 - K} 18 2 ${10 + K} 2 10 c 2 ${10 - K} ${10 - K} 2 10 2 c ${10 + K} 2 18 ${10 - K} 18 10 c S`,
    "18 10 m 26 4 l S", "6 16 m 10 16 l 8 13 l h S",
  ].join(NL);
  // caixa hachurada 16x16 feita de pedacinhos (como o CAD exporta) e hachura a 45°
  const box = (hatchDir) => {
    const out = [];
    const edge = (x1, y1, x2, y2) => { const n = 40; for (let k = 0; k < n; k++) out.push(`${x1 + (x2 - x1) * k / n} ${y1 + (y2 - y1) * k / n} m ${x1 + (x2 - x1) * (k + 1) / n} ${y1 + (y2 - y1) * (k + 1) / n} l S`); };
    edge(0, 0, 16, 0); edge(16, 0, 16, 16); edge(16, 16, 0, 16); edge(0, 16, 0, 0);
    for (let d = 2; d < 32; d += 2) {   // listras paralelas a uma diagonal, cortadas no quadrado
      const pts = [];
      for (const [x, y] of hatchDir ? [[d, 0], [0, d], [d - 16, 16], [16, d - 16]] : [[16 - d, 0], [16, d], [32 - d, 16], [0, d - 16]]) if (x >= 0 && x <= 16 && y >= 0 && y <= 16) pts.push([x, y]);
      if (pts.length >= 2) out.push(`${pts[0][0]} ${pts[0][1]} m ${pts[1][0]} ${pts[1][1]} l S`);
    }
    return out.join(NL);
  };
  const at = (m, body) => `q ${m.join(" ")} cm${NL}${body}${NL}Q`;
  const R = (deg, x, y) => { const t = deg * Math.PI / 180; return [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), x, y]; };
  const walls = [];
  for (let k = 0; k < 12; k++) { const t = 30 * Math.PI / 180, x = 400 + k * 30, y = 60; walls.push(`${x} ${y} m ${x + 300 * Math.cos(t)} ${y + 300 * Math.sin(t)} l S`); }
  const content = [
    "0.5 w", ...walls,
    at([1, 0, 0, 1, 60, 500], sym), at([1, 0, 0, 1, 60, 440], sym),
    at(R(30, 200, 480), sym), at(R(120, 300, 480), sym), at([-Math.cos(Math.PI / 6), -Math.sin(Math.PI / 6), -Math.sin(Math.PI / 6), Math.cos(Math.PI / 6), 200, 380], sym)   /* espelhado e girado 30° */,
    at(R(45, 100, 300), sym),                         // 45°: não deve contar quando só procura 30°
    at([1, 0, 0, 1, 60, 200], sym), at([1, 0, 0, 1, 70, 184], sym),   // dois encostados (o de baixo toca no de cima)
    at([1, 0, 0, 1, 600, 500], box(true)), at([1, 0, 0, 1, 650, 500], box(true)),
    at(R(45, 700, 380), box(false)),                  // caixa girada 45°, com a hachura refeita na outra direção
  ].join(NL);
  const doc = new mupdf.PDFDocument();
  const pg = doc.addPage([0, 0, 842, 595], 0, doc.newDictionary(), content);
  doc.insertPage(-1, pg);
  const bytes = doc.saveToBuffer("").asUint8Array().slice();
  doc.destroy();
  E.open(bytes, "girados.pdf");
  const pa = E.pageAngles(0);
  ok(pa.includes(60), "acha as paredes a 30° (60° na tela, que tem y para baixo)", pa);
  const ex = [58, 75 - 4, 89, 98];   // o símbolo em (60,500): tela y = 595-518..595-500
  const reto = E.findSimilar(0, ex);
  const gir = E.findSimilar(0, ex, { angles: [60] });
  const sy = (h) => [Math.round(h.x), Math.round(595 - h.y), h.rot];
  ok(reto.hits.length === 4, "sem ângulos: os 2 retos e os 2 encostados", reto.hits.map(sy));
  ok(gir.hits.length === 7, "com 30°: também os girados 30°, 120° e o espelhado", gir.hits.map(sy));
  ok(!gir.hits.some((h) => Math.abs(h.x - 100) < 20 && Math.abs(595 - h.y - 310) < 20), "o de 45° fica de fora", gir.hits.map(sy));
  const t0 = Date.now();
  const cx = E.findSimilar(0, [598, 595 - 518, 618, 595 - 498], { angles: [45] });
  ok(cx.hits.length === 3, "caixa hachurada feita de pedacinhos: as 2 retas e a girada 45° com hachura refeita", cx.hits.map(sy));
  ok(Date.now() - t0 < 5000, "rápido", Date.now() - t0);
  E.close();
}

section("achar iguais: tomada baixa, média, alta, com círculo e com texto");
{
  const NL = String.fromCharCode(10);
  // triângulo (contorno) + haste + caixinha; "fill": 0 vazio, 1 meio, 2 cheio; "circ": círculo em volta
  const K = 7 * 0.5523;
  const sym = (fill, circ, gray) => [
    gray ? "0.7 0.7 0.7 RG 0.7 0.7 0.7 rg 0.4 w" : "1 0 0 RG 1 0 0 rg 0.4 w",
    fill === 2 ? "0 0 m 10 0 l 5 9 l h f" : fill === 1 ? "5 0 m 10 0 l 5 9 l h f" : "",
    "0 0 m 10 0 l 5 9 l h S", "5 0 m 5 -4 l S", "2 -4 m 8 -4 l 8 -8 l 2 -8 l h S",
    circ ? `12 3.5 m 12 ${3.5 + K} ${5 + K} 10.5 5 10.5 c ${5 - K} 10.5 -2 ${3.5 + K} -2 3.5 c -2 ${3.5 - K} ${5 - K} -3.5 5 -3.5 c ${5 + K} -3.5 12 ${3.5 - K} 12 3.5 c S` : "",
  ].join(NL);
  const at = (x, y, body) => `q 1 0 0 1 ${x} ${y} cm${NL}${body}${NL}Q`;
  const txt = (x, y, t) => `BT /F1 6 Tf ${x} ${y} Td (${t}) Tj ET`;
  const parts = [];
  const kinds = [[0, false], [1, false], [2, false], [0, true], [1, true], [2, true]];
  kinds.forEach(([f, c], k) => {
    for (let j = 0; j < 3; j++) parts.push(at(60 + k * 80, 500 - j * 60, sym(f, c)));
    parts.push(at(60 + k * 80, 300, sym(f, c)), txt(48 + k * 80, 298, "20A"));   // mais um de cada, com "20A" ao lado
  });
  parts.push(at(540, 500, sym(0, false, true)), at(540, 400, sym(0, false, true)));   // o mesmo desenho em cinza: não conta
  // o mesmo desenho em azul (como eletroduto) com listras vermelhas passando por cima: não conta
  parts.push(at(540, 300, sym(0, false, true).replace("0.7 0.7 0.7 RG 0.7 0.7 0.7 rg", "0 0 1 RG 0 0 1 rg")),
    "1 0 0 RG 0.4 w", ...[0, 3, 6, 9, 12].map((d) => `${536 + d} 290 m ${546 + d} 312 l S`));
  const doc = new mupdf.PDFDocument();
  const font = doc.addSimpleFont(new mupdf.Font("Helvetica"));
  const res = doc.newDictionary(); const fd = doc.newDictionary(); fd.put("F1", font); res.put("Font", fd);
  const pg = doc.addPage([0, 0, 600, 595], 0, res, parts.join(NL));
  doc.insertPage(-1, pg);
  const bytes = doc.saveToBuffer("").asUint8Array().slice();
  doc.destroy();
  E.open(bytes, "tomadas.pdf");
  const names = ["baixa", "média", "alta", "baixa com círculo", "média com círculo", "alta com círculo"];
  const col = (h) => Math.round((h.x - 65) / 80);
  kinds.forEach(([f, c], k) => {
    const x = 60 + k * 80, y = 595 - 509;   // tela: y para baixo
    const ex = c ? [x - 2.6, y - 0.6, x + 12.6, y + 17.6] : [x - 0.6, y - 0.6, x + 10.6, y + 17.6];
    const r = E.findSimilar(0, ex);
    const cols = [...new Set(r.hits.map(col))];
    ok(r.hits.length === 4 && cols.length === 1 && cols[0] === k, `${names[k]}: acha só as 4 iguais (nem as cinzas)`, r.hits.map((h) => [Math.round(h.x), Math.round(h.y)]));
  });
  const ex0 = [60 - 0.6, 595 - 509 - 0.6, 70.6, 595 - 509 + 17.6];
  const com = E.findSimilar(0, ex0, { text: { t: "20A", mode: "with" } });
  const sem = E.findSimilar(0, ex0, { text: { t: "20a", mode: "without" } });
  ok(com.hits.length === 1 && Math.abs(595 - com.hits[0].y - 300) < 15, "texto junto: só a de 20A", com.hits.map((h) => [Math.round(h.x), Math.round(h.y)]));
  ok(sem.hits.length === 3, "texto junto: só as sem 20A", sem.hits.length);
  E.close();
}

// ------------------------------------------------------------------ croqui de planta
section("croqui de planta");
{
  const PLAN = require("../src/plan.js");
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  const mpp = 0.3528 * 50 / 1000, M = (x) => x / mpp;
  const m = PLAN.empty(mpp);
  const c = [[100, 200], [100 + M(5), 200], [100 + M(5), 200 + M(4)], [100, 200 + M(4)]];
  for (let k = 0; k < 4; k++) m.walls.push({ id: "w" + k, a: c[k], b: c[(k + 1) % 4], t: 0.15 });
  m.ops.push({ id: "o1", w: "w0", s: M(2.5), wd: 1.2, k: "window", side: 1, hinge: 0 });
  m.ops.push({ id: "o2", w: "w2", s: M(1), wd: 0.8, k: "door", side: 1, hinge: 0 });
  m.dims.push({ id: "d1", pts: [c[0], [c[1][0], c[1][1] + 3]], off: -20, ax: "h" });
  m.rooms.push({ id: "r1", pts: c, name: "Sala" });
  m.lvls.push({ id: "l1", p: [150, 260], t: "+0,15" });
  m.furn.push({ id: "f1", type: "sofa", p: [200, 280], rot: 0 });
  const g = PLAN.geom(m);
  ok(g.white.length >= 4 && g.lines.length > 40 && g.arcs.length === 1, "croqui: paredes, hachura e arco da porta", [g.white.length, g.lines.length, g.arcs.length]);
  const cota = g.texts.find((t) => t.s === "5,00");
  ok(!!cota, "croqui: cota horizontal mede 5,00 mesmo com ponto torto", g.texts.map((t) => t.s));
  ok(g.texts.some((t) => /15,9|16,0|20,0/.test(t.s) || /m²/.test(t.s)), "croqui: área do ambiente", g.texts.map((t) => t.s));
  const r = E.addObject(0, { kind: "plan", m, layer: "Croqui" });
  const objs = E.objects(0).filter((o) => o.kind === "plan");
  ok(objs.length === 1 && objs[0].props.m.walls.length === 4, "croqui gravado na folha");
  const m2 = JSON.parse(JSON.stringify(objs[0].props.m));
  PLAN.moveWall(m2, "w1", M(1), 0);
  const L0 = Math.hypot(m2.walls[0].b[0] - m2.walls[0].a[0], m2.walls[0].b[1] - m2.walls[0].a[1]) * mpp;
  ok(Math.abs(L0 - 6) < 0.01, "mover parede: a vizinha estica junto", L0);
  E.updateObject(0, objs[0].id, { m: m2 });
  ok(E.objects(0).find((o) => o.kind === "plan").props.m.walls[1].a[0] > c[1][0] + M(0.9), "croqui alterado no PDF");
  const dxf = PLAN.dxf(m2);
  ok(/LAYER/.test(dxf) && /PAREDES/.test(dxf) && /ESQUADRIAS/.test(dxf) && /\r?\nARC\r?\n/.test(dxf) && /EOF\s*$/.test(dxf), "DXF com camadas, arco e fim");
  const ex = E.exportDoc({});
  const doc = reopen(ex.bytes);
  ok(ex.baked >= 1 || doc.loadPage(0).getAnnotations().length >= 1, "croqui continua no PDF salvo", [ex.baked, ex.dropped]);
  E.close();
}

section("girar carimbos, marcas, equipamentos e imagens");
{
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  E.pageOp({ op: "blank", at: 0 });            // folha em branco: as cores do teste não se misturam com o texto
  // imagem 40x20: metade esquerda vermelha, direita azul
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 40, 20], false), px = pix.getPixels();
  for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) { const q = (y * 40 + x) * 3; px[q] = x < 20 ? 255 : 0; px[q + 1] = 0; px[q + 2] = x < 20 ? 0 : 255; }
  const png = pix.asPNG(); pix.destroy();
  const col = (x, y) => { const p = E.renderRegion({ page: 0, k: 1, x, y, w: 1, h: 1, annots: true }).pixels; return p[0] > 200 && p[2] < 80 ? "R" : p[2] > 200 && p[0] < 80 ? "B" : "?"; };
  const obj = (id) => E.objects(0).find((o) => o.id === id);
  const bnd = (id) => obj(id).bounds.map((v) => Math.round(v * 10) / 10);
  const im = E.addObject(0, { kind: "image", data: png, x: 100, y: 100, w: 80, h: 40, name: "teste" });
  E.updateObject(0, im.id, { rot: 90 });
  ok(JSON.stringify(bnd(im.id)) === "[120,80,160,160]", "girar 90°: caixa em pé, mesmo centro", bnd(im.id));
  ok(col(140, 90) === "R" && col(140, 150) === "B", "girar 90° é no sentido horário (o lado esquerdo vai para cima)", [col(140, 90), col(140, 150)]);
  ok(obj(im.id).props.rot === 90 && near(obj(im.id).props.rw, 80) && near(obj(im.id).props.rh, 40), "ângulo e tamanho sem giro guardados", obj(im.id).props);
  E.updateObject(0, im.id, { rot: 30 });
  ok(JSON.stringify(bnd(im.id)) === "[95.4,82.7,184.6,157.3]", "girar 30°: caixa em volta do desenho girado", bnd(im.id));
  E.updateObject(0, im.id, { move: [10, 5] });
  ok(JSON.stringify(bnd(im.id)) === "[105.4,87.7,194.6,162.3]" && obj(im.id).props.rot === 30, "mover girado mantém o giro", bnd(im.id));
  const b0 = obj(im.id).bounds, cx = (b0[0] + b0[2]) / 2, cy = (b0[1] + b0[3]) / 2, k = 1.5;
  E.updateObject(0, im.id, { rect: [cx - (b0[2] - b0[0]) * k / 2, cy - (b0[3] - b0[1]) * k / 2, cx + (b0[2] - b0[0]) * k / 2, cy + (b0[3] - b0[1]) * k / 2] });
  ok(near(obj(im.id).props.rw, 120) && near(obj(im.id).props.rh, 60), "aumentar girado aumenta a medida sem giro", obj(im.id).props);
  E.updateObject(0, im.id, { rot: 0 });
  const bz = obj(im.id).bounds;
  ok(near(bz[2] - bz[0], 120) && near(bz[3] - bz[1], 60) && !("rot" in obj(im.id).props), "voltar a 0° deixa a imagem como era (no tamanho novo)", bz);
  ok(col(bz[0] + 5, (bz[1] + bz[3]) / 2) === "R" && col(bz[2] - 5, (bz[1] + bz[3]) / 2) === "B", "a 0° o vermelho volta para a esquerda");
  E.updateObject(0, im.id, { rot: 180 });
  ok(col(bz[0] + 5, (bz[1] + bz[3]) / 2) === "B", "180° vira de cabeça para baixo");
  const d = E.duplicateObject(0, im.id, 0, 100);
  ok(obj(d.id).props.rot === 180, "duplicar mantém o giro", obj(d.id).props);
  E.updateObject(0, d.id, { rot: 90 });
  ok(obj(im.id).props.rot === 180 && col(bz[0] + 5, (bz[1] + bz[3]) / 2) === "B" && col(bz[2] - 5, (bz[1] + bz[3]) / 2) === "R", "girar a cópia não mexe no original (dividem a imagem)");
  E.undo();
  ok(obj(d.id).props.rot === 180 && col(bz[0] + 5, (bz[1] + bz[3]) / 2 + 100) === "B" && col(bz[2] - 5, (bz[1] + bz[3]) / 2 + 100) === "R", "desfazer volta o giro anterior (ângulo e desenho)", obj(d.id).props);
  // carimbo de texto girado e depois trocado de cor
  const st = E.addObject(0, { kind: "stamp", text: "APROVADO", x: 300, y: 400, h: 30, rot: -90 });
  const sb = obj(st.id).bounds;
  ok(obj(st.id).props.rot === -90 && sb[3] - sb[1] > sb[2] - sb[0], "carimbo criado já girado (em pé)", sb);
  E.updateObject(0, st.id, { color: [0, 0.4, 0.9] });
  const sb2 = obj(st.id).bounds;
  ok(obj(st.id).props.rot === -90 && near(sb2[0], sb[0]) && near(sb2[3], sb[3]) && obj(st.id).props.color[2] === 0.9, "trocar a cor do carimbo girado mantém giro e lugar", [sb, sb2]);
  // salvar achatado e com objetos editáveis
  const flat = E.exportDoc({ flatten: true });
  const doc = reopen(flat.bytes), pg = doc.loadPage(0);
  const fp = pg.toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
  const at = (x, y) => { const p = fp.getPixels(), q = (Math.round(y) * fp.getWidth() + Math.round(x)) * 3; return p[q] > 200 && p[q + 2] < 80 ? "R" : p[q + 2] > 200 && p[q] < 80 ? "B" : "?"; };
  ok(at(bz[0] + 5, (bz[1] + bz[3]) / 2) === "B" && pg.getAnnotations().length === 0, "salvo achatado: o giro fica na folha", [flat.baked, at(bz[0] + 5, (bz[1] + bz[3]) / 2), at(bz[2] - 5, (bz[1] + bz[3]) / 2), pg.getAnnotations().length, bz]);
  fp.destroy(); pg.destroy(); doc.destroy();
  const keep = E.exportDoc({ flatten: false });
  E.open(keep.bytes, "x.pdf");
  const o2 = E.objects(0).find((o) => o.props && o.props.text === "APROVADO");
  ok(o2 && o2.props.rot === -90, "salvo editável: reabrindo, continua girado e dá para mudar", o2 && o2.props);
  E.updateObject(0, o2.id, { rot: 0 });
  const o3 = E.objects(0).find((o) => o.id === o2.id).bounds;
  ok(o3[2] - o3[0] > o3[3] - o3[1], "e volta a ficar deitado", o3);
  // folha girada (Rotate 90): o giro continua sendo o que se vê na tela
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  E.pageOp({ op: "blank", at: 0 });
  E.pageOp({ op: "rotate", pages: [0], angle: 90 });
  const im2 = E.addObject(0, { kind: "image", data: png, x: 100, y: 100, w: 80, h: 40, name: "teste" });
  E.updateObject(0, im2.id, { rot: 90 });
  ok(JSON.stringify(E.objects(0).find((o) => o.id === im2.id).bounds.map(Math.round)) === "[120,80,160,160]" && col(140, 90) === "R" && col(140, 150) === "B", "em folha girada, 90° também é horário na tela", [col(140, 90), col(140, 150)]);
}

section("água quente (tubos, equipamentos e simulação no PDF)");
{
  const A = require("../src/aqua.js");
  E.open(read("doc_a4.pdf"), "doc_a4.pdf");
  E.pageOp({ op: "blank", at: 0 });
  const mpp = 0.3528 * 50 / 1000;
  const m = A.empty(mpp);
  m.eq.push(Object.assign(A.newEq("boilerV", [100, 100]), { id: "bl" }), Object.assign(A.newEq("ducha", [300, 250]), { id: "du" }));
  m.pipes.push({ id: "p1", role: "ida", mat: "cpvc", d: 28, pts: [[100, 100], [100, 200], [250, 200]] }, { id: "p2", role: "ida", mat: "cpvc", d: 22, pts: [[250, 200], [300, 200], [300, 250]] });
  const r = E.addObject(0, { kind: "aq", m });
  const obj = () => E.objects(0).find((o) => o.kind === "aq");
  ok(obj() && obj().props.layer === "Água quente" && obj().props.m.pipes.length === 2, "circuito gravado na folha, camada Água quente", obj() && obj().props.layer);
  const px = (x, y) => { const p = E.renderRegion({ page: 0, k: 4, x: x * 4, y: y * 4, w: 1, h: 1, annots: true }).pixels; return [p[0], p[1], p[2]]; };
  const red = (c) => c[0] > 150 && c[1] < 90 && c[2] < 90;
  ok(red(px(100, 160)) && red(px(180, 200)), "tubo de ida desenhado em vermelho", [px(100, 160), px(180, 200)]);
  const b = obj().bounds;
  ok(b[0] < 90 && b[1] < 90 && b[2] > 305 && b[3] > 255, "caixa cobre tubos, símbolos e etiquetas", b);
  // retorno e bomba
  const m2 = JSON.parse(JSON.stringify(obj().props.m));
  m2.pipes.push({ id: "r1", role: "ret", mat: "cpvc", d: 22, pts: [[300, 250], [320, 250], [320, 120], [112, 120], [110, 112]] });
  m2.eq.push(A.newEq("bomba", [220, 120]));
  E.updateObject(0, r.id, { m: m2 });
  ok(obj().props.m.pipes.length === 3 && obj().props.m.eq.length === 3, "retorno e bomba gravados");
  const orange = (c) => c[0] > 180 && c[1] > 80 && c[1] < 170 && c[2] < 90;
  const ret = []; for (let y = 150; y < 160; y += 0.5) ret.push(px(320, y));
  ok(ret.some(orange) && ret.some((c) => c[0] > 240 && c[1] > 240), "retorno tracejado em laranja", ret);
  const res = A.results(obj().props.m);
  ok(res.an.ring && res.points[0].scen.cp && res.points[0].scen.sp.t > 5, "dados gravados dão a simulação", res.issues);
  E.updateObject(0, r.id, { move: [10, 0] });
  ok(obj().props.m.eq[0].p[0] === 110 && obj().props.m.pipes[0].pts[0][0] === 110, "mover leva o circuito junto");
  const d = E.duplicateObject(0, r.id, 0, 300);
  ok(E.objects(0).filter((o) => o.kind === "aq").length === 2 && E.objects(0).find((o) => o.id === d.id).props.m.eq[0].p[1] === 400, "duplicar");
  E.updateObject(0, d.id, { m: A.empty(mpp) });
  ok(E.objects(0).filter((o) => o.kind === "aq").length === 1, "circuito vazio sai da folha");
  const ex = E.exportDoc({ flatten: true });
  const doc = reopen(ex.bytes), pg = doc.loadPage(0), pix = pg.toPixmap([2, 0, 0, 2, 0, 0], mupdf.ColorSpace.DeviceRGB, false, true), pp = pix.getPixels(), W = pix.getWidth();
  const at = (x, y) => { const q = (Math.round(y * 2) * W + Math.round(x * 2)) * 3; return [pp[q], pp[q + 1], pp[q + 2]]; };
  ok(red(at(110, 160)), "salvo (achatado): o tubo continua no PDF", at(110, 160));
  const keep = E.exportDoc({ flatten: false });
  E.open(keep.bytes, "x.pdf");
  ok(E.objects(0).some((o) => o.kind === "aq" && o.props.m.pipes.length === 3), "salvo editável: reabre com o circuito para continuar");
  E.close();
}

console.log(`\n${failN ? "FALHOU" : "OK"}: ${pass} passaram, ${failN} falharam`);
if (failN) { for (const f of failures) console.log(" -", f); }
const relevant = warnings.filter((w) => !/unknown search option|dropping unprocessed/.test(w));
if (relevant.length) console.log("avisos do MuPDF:", [...new Set(relevant)].slice(0, 12));
process.exit(failN ? 1 : 0);
