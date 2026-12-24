/*
 * Editor de PDF · Equiper — motor
 *
 * Este arquivo roda dentro de um Web Worker (fora da tela principal) e usa o MuPDF
 * (WebAssembly) para ler, desenhar e alterar o PDF. Nada aqui acessa a rede.
 *
 * Convenção de coordenadas: tudo o que entra e sai daqui está em pontos (1/72 pol),
 * no espaço da página como ela é exibida — origem no canto superior esquerdo,
 * y para baixo, já considerando a rotação da página.
 *
 * Objetos criados pelo editor (texto, imagem, carimbo, marcações) são anotações PDF
 * marcadas com a chave privada /EQP. Enquanto o documento está aberto elas continuam
 * editáveis; ao salvar, por padrão, são incorporadas ao conteúdo da página.
 */
"use strict";

function createEngine(mupdf, options) {
  options = options || {};
  const emit = options.emit || function () {};

  const PDFPage = mupdf.PDFPage;
  const RGB = mupdf.ColorSpace.DeviceRGB;
  const IDENT = mupdf.Matrix.identity;
  const MARK = "EQP";
  const ENGINE_VERSION = "2.0";

  let pdf = null;           // PDFDocument aberto
  let docName = "";
  let redoBlocked = false;  // depois de uma operação que falhou, o "refazer" fica bloqueado
  let wasEncrypted = false;

  const openPages = new Map();   // índice -> PDFPage (nunca sobrevive a uma alteração)
  const listCache = new Map();   // índice -> DisplayList do conteúdo (sem anotações)
  const LIST_MAX = 3;
  const wordCache = new Map();   // índice -> { words, fonts, lines }
  const fontCache = new Map();   // nome -> { font, adv: Map }
  const apChecked = new Set();   // páginas cujas aparências de anotações já foram conferidas

  // ------------------------------------------------------------------ utilidades

  function fail(msg) { const e = new Error(msg); e.userMessage = msg; throw e; }
  /** Idiomas: nomes dos equipamentos da Água quente no idioma do programa, para as etiquetas escritas na folha (o motor não tem o dicionário). */
  function aquaNames(map) { const A = typeof AQUA !== "undefined" ? AQUA : null; if (A && A.setNames) A.setNames(map && typeof map === "object" ? (s) => map[s] || s : null); return true; }
  function need() { if (!pdf) fail("Nenhum PDF aberto."); }

  const normRect = (r) => [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
  const rectOfQuad = (q) => [
    Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]),
    Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7]),
  ];
  const quadOfRect = (r) => [r[0], r[1], r[2], r[1], r[0], r[3], r[2], r[3]];
  const quadCenter = (q) => [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4];

  /** Ângulo da linha de base de um quad de texto, em graus, anti-horário como visto na tela. */
  function quadAngle(q) { return Math.atan2(-(q[3] - q[1]), q[2] - q[0]) * 180 / Math.PI; }
  function isAxisAligned(q) { const a = ((quadAngle(q) % 90) + 90) % 90; return a < 0.5 || a > 89.5; }

  /** Coordenadas (s, t) de um ponto dentro do quad: 0..1 ao longo da base e 0..1 na altura. */
  function quadLocal(x, y, q) {
    const ux = q[2] - q[0], uy = q[3] - q[1], vx = q[4] - q[0], vy = q[5] - q[1];
    const det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-9) return null;
    const px = x - q[0], py = y - q[1];
    return [(px * vy - py * vx) / det, (ux * py - uy * px) / det];
  }
  function pointInQuad(x, y, q, tol) {
    const st = quadLocal(x, y, q); tol = tol || 0;
    return !!st && st[0] >= -tol && st[0] <= 1 + tol && st[1] >= -tol && st[1] <= 1 + tol;
  }
  /** Faixa central do quad: mantém a fração `keep` da altura e recua `inset` pt em cada ponta. */
  function bandOfQuad(q, keep, inset) {
    const ux = q[2] - q[0], uy = q[3] - q[1], vx = q[4] - q[0], vy = q[5] - q[1];
    const ul = Math.hypot(ux, uy) || 1;
    const a = Math.min(0.45, inset / ul), t = (1 - keep) / 2;
    const pt = (s, v) => [q[0] + ux * s + vx * v, q[1] + uy * s + vy * v];
    const p1 = pt(a, t), p2 = pt(1 - a, t), p3 = pt(a, 1 - t), p4 = pt(1 - a, 1 - t);
    return [p1[0], p1[1], p2[0], p2[1], p3[0], p3[1], p4[0], p4[1]];
  }

  /** Matriz da aparência que mantém um objeto "em pé" numa página girada. */
  function uprightMatrix(rot) {
    const th = rot * Math.PI / 180;
    const c = Math.round(Math.cos(th)), s = Math.round(Math.sin(th));
    return [c, s, -s, c, 0, 0];
  }

  function pageRotation(pg) {
    const r = pg.getObject().getInheritable("Rotate");
    return r && r.isNumber() ? (((r.asNumber() % 360) + 360) % 360) : 0;
  }

  // ------------------------------------------------------------------ páginas abertas e caches

  function P(i) {
    let pg = openPages.get(i);
    if (!pg) {
      if (i < 0 || i >= pdf.countPages()) fail("Página inexistente.");
      pg = pdf.loadPage(i);
      openPages.set(i, pg);
    }
    return pg;
  }

  /**
   * Fecha todas as páginas abertas e descarta os caches das páginas alteradas.
   * `changed` é "all" ou uma lista de índices. Precisa ser chamado em toda alteração:
   * uma página mantida aberta guardaria a lista antiga de anotações.
   */
  function invalidate(changed) {
    for (const pg of openPages.values()) { try { pg.destroy(); } catch (e) { /* já liberada */ } }
    openPages.clear();
    if (changed === "all") {
      for (const l of listCache.values()) { try { l.destroy(); } catch (e) { /* idem */ } }
      listCache.clear(); wordCache.clear(); apChecked.clear(); geomCache.clear();
    } else if (changed) {
      for (const i of changed) {
        const l = listCache.get(i);
        if (l) { try { l.destroy(); } catch (e) { /* idem */ } listCache.delete(i); }
        wordCache.delete(i); apChecked.delete(i); geomCache.delete(i);
      }
    }
  }

  function getList(i) {
    let l = listCache.get(i);
    if (l) { listCache.delete(i); listCache.set(i, l); return l; }
    const pg = P(i);
    l = new mupdf.DisplayList(pg.getBounds());
    const dev = new mupdf.DisplayListDevice(l);
    try {
      pg.runPageContents(dev, IDENT);
      pg.runPageWidgets(dev, IDENT);
      dev.close();
    } finally { dev.destroy(); }
    listCache.set(i, l);
    while (listCache.size > LIST_MAX) {
      const k = listCache.keys().next().value;
      try { listCache.get(k).destroy(); } catch (e) { /* idem */ }
      listCache.delete(k);
    }
    return l;
  }

  // ------------------------------------------------------------------ histórico (desfazer/refazer)

  function journalState() {
    if (!pdf) return { canUndo: false, canRedo: false, undoName: null, redoName: null, position: 0, count: 0 };
    const j = pdf.getJournal();
    const canRedo = pdf.canRedo() && !redoBlocked;
    return {
      canUndo: pdf.canUndo(), canRedo,
      undoName: j.steps[j.position - 1] || null,
      redoName: canRedo ? (j.steps[j.position] || null) : null,
      position: j.position, count: j.steps.length,
    };
  }

  /**
   * Executa `fn` como uma única etapa do histórico. Se `fn` falhar, a etapa é desfeita.
   * `changed` ("all" ou lista de índices) diz quais páginas precisam ser redesenhadas.
   */
  function op(name, changed, fn) {
    need();
    invalidate(null);
    const before = pdf.getJournal().position;
    pdf.beginOperation(name);
    let ok = false, result;
    try { result = fn(); ok = true; }
    finally {
      invalidate(changed);
      try { pdf.endOperation(); } catch (e) { /* nada a encerrar */ }
      const after = pdf.getJournal().position;
      if (!ok) {
        if (after > before) { try { pdf.undo(); } catch (e) { /* segue */ } redoBlocked = true; }
        invalidate("all");
      } else if (after > before) {
        redoBlocked = false;
      }
    }
    return result;
  }

  function undo() {
    need();
    if (!pdf.canUndo()) return info();
    invalidate("all"); pdf.undo(); invalidate("all");
    return info();
  }
  function redo() {
    need();
    if (!pdf.canRedo() || redoBlocked) return info();
    invalidate("all"); pdf.redo(); invalidate("all");
    return info();
  }

  // ------------------------------------------------------------------ abrir, fechar, informações

  function close() {
    if (!pdf) return;
    invalidate("all");
    try { pdf.destroy(); } catch (e) { /* idem */ }
    pdf = null; docName = ""; redoBlocked = false; wasEncrypted = false;
  }

  let locked = null;        // PDF com senha aguardando a senha: { bytes, name }

  /** Tenta de novo, com a senha, o último PDF que pediu senha. */
  function unlock(password) {
    if (!locked) fail("Nenhum PDF aguardando senha.");
    return open(locked.bytes, locked.name, password);
  }

  /** Abre um PDF. Devolve { needsPassword: true } quando é preciso informar a senha. */
  function open(bytes, name, password) {
    close();
    let d;
    try { d = mupdf.Document.openDocument(bytes, "application/pdf"); }
    catch (e) { fail("Não foi possível abrir este arquivo. Ele pode estar danificado ou não ser um PDF."); }
    let p = null;
    try { p = d.asPDF(); } catch (e) { p = null; }
    if (!p) { try { d.destroy(); } catch (e) { /* idem */ } fail("Este arquivo não é um PDF."); }
    let encrypted = false;
    if (p.needsPassword()) {
      encrypted = true;
      if (password == null) { p.destroy(); locked = { bytes, name }; return { needsPassword: true }; }
      if (!p.authenticatePassword(String(password))) { p.destroy(); locked = { bytes, name }; return { needsPassword: true, wrong: true }; }
    }
    locked = null;
    pdf = p; docName = name || "documento.pdf"; wasEncrypted = encrypted; redoBlocked = false;
    pdf.enableJournal();
    const r = info();
    r.encrypted = encrypted;
    try { r.repaired = pdf.wasRepaired(); } catch (e) { r.repaired = false; }
    return r;
  }

  function info() {
    need();
    const n = pdf.countPages(), pages = [];
    for (let i = 0; i < n; i++) {
      const pg = pdf.loadPage(i);
      try {
        const b = pg.getBounds();
        pages.push({ w: b[2] - b[0], h: b[3] - b[1], rot: pageRotation(pg) });
      } finally { pg.destroy(); }
    }
    return { name: docName, count: n, pages, journal: journalState() };
  }

  // ------------------------------------------------------------------ desenho

  /**
   * Desenha uma região da página. `k` = pixels por ponto; x, y, w, h em pixels.
   * Sem `annots`, desenha só o conteúdo da página (os objetos são desenhados à parte).
   */
  function renderRegion(a) {
    need();
    const x = Math.floor(a.x), y = Math.floor(a.y), w = Math.max(1, Math.ceil(a.w)), h = Math.max(1, Math.ceil(a.h));
    if (w * h > 48e6) fail("Região grande demais para desenhar.");
    const pix = new mupdf.Pixmap(RGB, [x, y, x + w, y + h], true);
    try {
      pix.clear(255);
      const dev = new mupdf.DrawDevice(mupdf.Matrix.scale(a.k, a.k), pix);
      try {
        if (a.annots) P(a.page).run(dev, IDENT);
        else getList(a.page).run(dev, IDENT);
        dev.close();
      } finally { dev.destroy(); }
      const px = pix.getPixels();
      const out = new Uint8ClampedArray(px.length);
      out.set(px);
      return { page: a.page, k: a.k, x, y, w: pix.getWidth(), h: pix.getHeight(), pixels: out };
    } finally { pix.destroy(); }
  }

  function findAnnot(pg, id) {
    const list = pg.getAnnotations();
    for (let i = 0; i < list.length; i++) {
      const num = list[i].getObject().asIndirect();
      if ((num || -(i + 1)) === id) return list[i];
    }
    return null;
  }

  /** Desenha um objeto (anotação) sozinho, com fundo transparente. */
  function renderObject(a) {
    need();
    const an = findAnnot(P(a.page), a.id);
    if (!an) return null;
    const b = an.getBounds(), bw = b[2] - b[0], bh = b[3] - b[1];
    if (!(bw > 0.01 && bh > 0.01)) return null;
    const maxPx = a.maxPixels || 4e6;
    let k = a.k;
    if (bw * bh * k * k > maxPx) k = Math.sqrt(maxPx / (bw * bh));
    const pix = an.toPixmap(mupdf.Matrix.scale(k, k), RGB, true);
    try {
      const px = pix.getPixels();
      const out = new Uint8ClampedArray(px.length);
      // O MuPDF entrega cores pré-multiplicadas pelo alfa; o canvas espera cores "puras".
      for (let i = 0; i < px.length; i += 4) {
        const al = px[i + 3];
        if (al === 255) { out[i] = px[i]; out[i + 1] = px[i + 1]; out[i + 2] = px[i + 2]; out[i + 3] = 255; }
        else if (al !== 0) {
          const f = 255 / al;
          out[i] = px[i] * f; out[i + 1] = px[i + 1] * f; out[i + 2] = px[i + 2] * f; out[i + 3] = al;
        }
      }
      return { page: a.page, id: a.id, k, x: pix.getX(), y: pix.getY(), w: pix.getWidth(), h: pix.getHeight(), bounds: b, pixels: out };
    } finally { pix.destroy(); }
  }

  // ------------------------------------------------------------------ texto da página

  const isSpace = (c) => c === " " || c === " " || c === "\t" || c === "\n" || c === "\r";

  /**
   * Lê o texto da página uma vez e guarda: as palavras (com posição, fonte, tamanho e cor)
   * e as linhas (texto corrido + quad de cada caractere, usadas na busca).
   */
  function pageText(i) {
    need();
    let c = wordCache.get(i);
    if (c) return c;
    const pg = P(i);
    const st = pg.toStructuredText("preserve-whitespace");
    const fontIds = new Map(), fonts = [], out = [], lines = [];
    let cur = null, line = -1, lt = null, lq = null, lo = null, lf = null, ls = null, lc = null;
    const flush = () => { if (cur) { out.push(cur); cur = null; } };
    const fontId = (font) => {
      let fid = fontIds.get(font.pointer);
      if (fid === undefined) {
        fid = fonts.length; fontIds.set(font.pointer, fid);
        fonts.push({ name: font.getName(), bold: font.isBold(), italic: font.isItalic(), serif: font.isSerif(), mono: font.isMono() });
      }
      return fid;
    };
    const c8 = (v) => Math.max(0, Math.min(255, Math.round((v || 0) * 255)));
    try {
      st.walk({
        beginLine() { flush(); line++; lt = []; lq = []; lo = []; lf = []; ls = []; lc = []; },
        endLine() {
          flush();
          if (lt && lt.length) lines.push({ t: lt.join(""), q: Float32Array.from(lq), o: Float32Array.from(lo), f: Int32Array.from(lf), s: Float32Array.from(ls), c: Uint32Array.from(lc) });
          lt = lq = lo = lf = ls = lc = null;
        },
        onChar(ch, origin, font, size, quad, color) {
          const fid = fontId(font);
          if (lt) {
            lt.push(ch); for (let k = 0; k < 8; k++) lq.push(quad[k]);
            lo.push(origin[0], origin[1]); lf.push(fid); ls.push(size);
            lc.push(c8(color[0]) * 65536 + c8(color[1]) * 256 + c8(color[2]));
          }
          if (isSpace(ch)) { flush(); return; }
          if (!cur) {
            cur = { t: ch, q: [quad[0], quad[1], quad[2], quad[3], quad[4], quad[5], quad[6], quad[7]], o: [origin[0], origin[1]], l: line, f: fid, s: size, c: [color[0] || 0, color[1] || 0, color[2] || 0] };
          } else {
            cur.t += ch;
            cur.q[2] = quad[2]; cur.q[3] = quad[3]; cur.q[6] = quad[6]; cur.q[7] = quad[7];
          }
        },
      });
      flush();
    } finally { st.destroy(); }
    c = { words: out, fonts, lines };
    wordCache.set(i, c);
    return c;
  }

  function words(i) { const c = pageText(i); return { words: c.words, fonts: c.fonts }; }

  /** Linhas de texto da página na ordem de leitura: texto e quad de cada caractere (8 números por caractere). */
  function lines(i) { const c = pageText(i); return c.lines.map((l) => ({ t: l.t, q: l.q })); }

  /** Caracteres (não brancos) da página: quad e centro. Usado para apagar com precisão. */
  function pageChars(pg) {
    const st = pg.toStructuredText("preserve-whitespace");
    const out = [];
    try {
      st.walk({
        onChar(ch, origin, font, size, quad) {
          if (isSpace(ch)) return;
          out.push({ q: quad, cx: (quad[0] + quad[2] + quad[4] + quad[6]) / 4, cy: (quad[1] + quad[3] + quad[5] + quad[7]) / 4, s: size });
        },
      });
    } finally { st.destroy(); }
    return out;
  }

  // ---- busca

  const foldCache = new Map();
  /** Tira acentos (e, se pedido, iguala maiúsculas/minúsculas), sempre devolvendo um caractere. */
  function foldChar(ch, keepCase) {
    const key = keepCase ? "C" + ch : ch;
    let f = foldCache.get(key);
    if (f !== undefined) return f;
    f = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (!keepCase) f = f.toLowerCase();
    f = f.length >= 1 ? f[0] : ch;
    if (isSpace(f)) f = " ";
    foldCache.set(key, f);
    return f;
  }
  /** Versão "dobrada" de uma linha, com espaços repetidos unidos, e o índice original de cada caractere. */
  function foldLine(text, keepCase) {
    const out = [], map = [];
    let lastSpace = true;
    for (let k = 0; k < text.length; k++) {
      const f = foldChar(text[k], keepCase);
      if (f === " ") { if (lastSpace) continue; lastSpace = true; } else lastSpace = false;
      out.push(f); map.push(k);
    }
    return { s: out.join(""), map };
  }

  /**
   * Busca em um intervalo de páginas [from, to). Não diferencia acentos; por padrão também
   * não diferencia maiúsculas de minúsculas. Devolve os trechos encontrados.
   */
  const WORDCH = /[\p{L}\p{N}_]/u;
  function searchPages(a) {
    need();
    const keepCase = !!a.caseSensitive;
    const needle = foldLine(String(a.query || "").trim(), keepCase).s.trim();
    const n = pdf.countPages(), from = Math.max(0, a.from || 0), to = Math.min(n, a.to == null ? n : a.to);
    const hits = [];
    if (!needle) return { hits, from, to };
    for (let i = from; i < to; i++) {
      const cached = wordCache.has(i);
      const lines = pageText(i).lines;
      let found = 0;
      for (const ln of lines) {
        const key = keepCase ? "_fc" : "_f";
        const fl = ln[key] || (ln[key] = foldLine(ln.t, keepCase));
        let at = -1;
        while ((at = fl.s.indexOf(needle, at + 1)) >= 0) {
          if (a.wholeWord && (WORDCH.test(fl.s[at - 1] || "") || WORDCH.test(fl.s[at + needle.length] || ""))) continue;
          const i0 = fl.map[at] * 8, i1 = fl.map[at + needle.length - 1] * 8, q = ln.q;
          const quad = [q[i0], q[i0 + 1], q[i1 + 2], q[i1 + 3], q[i0 + 4], q[i0 + 5], q[i1 + 6], q[i1 + 7]];
          hits.push({ page: i, quads: [quad], rect: rectOfQuad(quad) });
          found++;
        }
      }
      // frase que continua na linha seguinte: deixa o MuPDF procurar
      if (!found && needle.includes(" ")) {
        const res = P(i).search(String(a.query).trim(), keepCase ? "" : "ignore-case,ignore-diacritics");
        for (const quads of res) hits.push({ page: i, quads, rect: rectOfQuad(quads.length === 1 ? quads[0] : unionQuads(quads)) });
      }
      // em documentos longos, não acumula o texto de todas as páginas na memória
      if (!cached && to - from > 8) { wordCache.delete(i); const pg = openPages.get(i); if (pg) { pg.destroy(); openPages.delete(i); } }
    }
    return { hits, from, to };
  }
  function unionQuads(quads) {
    let r = rectOfQuad(quads[0]);
    for (let i = 1; i < quads.length; i++) {
      const b = rectOfQuad(quads[i]);
      r = [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])];
    }
    return quadOfRect(r);
  }

  /** Palavras cujo centro cai dentro das áreas indicadas (para conferir o que foi apagado). */
  function textInAreas(a) {
    need();
    const out = [];
    for (const m of a.areas) {
      const ws = words(m.page).words, found = [];
      for (const w of ws) {
        const c = quadCenter(w.q);
        const inside = m.quad ? pointInQuad(c[0], c[1], m.quad, 0.02)
          : (c[0] >= m.rect[0] && c[0] <= m.rect[2] && c[1] >= m.rect[1] && c[1] <= m.rect[3]);
        if (inside) found.push(w.t);
      }
      if (found.length) out.push({ page: m.page, text: found.join(" ") });
    }
    return out;
  }

  // ------------------------------------------------------------------ fontes e composição de texto

  const FAMILIES = {
    sans: ["Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"],
    serif: ["Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"],
    mono: ["Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"],
  };
  function fontRec(name) {
    let r = fontCache.get(name);
    if (!r) { r = { font: new mupdf.Font(name), adv: new Map() }; fontCache.set(name, r); }
    return r;
  }
  function fontFor(family, bold, italic) {
    const fam = FAMILIES[family] || FAMILIES.sans;
    return fontRec(fam[(bold ? 1 : 0) + (italic ? 2 : 0)]);
  }
  /** Fonte e avanço de um caractere; cai para a fonte Symbol (letras gregas, sinais) e depois para "?". */
  function glyphOf(rec, ch) {
    let g = rec.adv.get(ch);
    if (g) return g;
    let font = rec.font, gid = font.encodeCharacter(ch);
    if (!gid) {
      const sym = fontRec("Symbol");
      const sg = sym.font.encodeCharacter(ch);
      if (sg) { font = sym.font; gid = sg; }
    }
    let out = ch;
    if (!gid) { out = "?"; font = rec.font; gid = font.encodeCharacter("?"); }
    g = { font, ch: out, adv: font.advanceGlyph(gid, 0) };
    rec.adv.set(ch, g);
    return g;
  }
  function measure(rec, str, size, hs) {
    let w = 0;
    for (const ch of str) w += glyphOf(rec, ch).adv;
    return w * size * (hs || 1);
  }

  /** Quebra o texto em linhas (por parágrafo e, se houver largura fixa, por palavras). */
  function breakLines(rec, text, size, hs, wrap) {
    const paras = String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n");
    if (!wrap) return paras;
    const lines = [];
    for (const para of paras) {
      const tokens = para.split(/(\s+)/);
      let cur = "";
      for (let tk of tokens) {
        if (!tk) continue;
        if (measure(rec, cur + tk, size, hs) <= wrap) { cur += tk; continue; }
        if (cur.trim()) { lines.push(cur.replace(/\s+$/, "")); cur = ""; }
        tk = tk.replace(/^\s+/, "");
        // palavra mais larga que a caixa: quebra por caracteres
        while (tk && measure(rec, tk, size, hs) > wrap) {
          let n = 1;
          const chars = Array.from(tk);
          while (n < chars.length && measure(rec, chars.slice(0, n + 1).join(""), size, hs) <= wrap) n++;
          lines.push(chars.slice(0, n).join(""));
          tk = chars.slice(n).join("");
        }
        cur = tk;
      }
      lines.push(cur.replace(/\s+$/, ""));
    }
    return lines;
  }

  function roundRectPath(x0, y0, x1, y1, r) {
    r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
    const k = 0.5523 * r, p = new mupdf.Path();
    if (r === 0) { p.rect(x0, y0, x1, y1); return p; }
    p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.curveTo(x1 - r + k, y0, x1, y0 + r - k, x1, y0 + r);
    p.lineTo(x1, y1 - r); p.curveTo(x1, y1 - r + k, x1 - r + k, y1, x1 - r, y1);
    p.lineTo(x0 + r, y1); p.curveTo(x0 + r - k, y1, x0, y1 - r + k, x0, y1 - r);
    p.lineTo(x0, y0 + r); p.curveTo(x0, y0 + r - k, x0 + r - k, y0, x0 + r, y0);
    p.closePath();
    return p;
  }
  function strokeOf(width) {
    return new mupdf.StrokeState({ lineCap: "Round", lineJoin: "Round", lineWidth: width, miterLimit: 10 });
  }

  /** Escreve uma linha de texto (com troca de fonte quando falta o caractere). Devolve a largura. */
  function showLine(dev, ctm, rec, str, size, hs, x, y, color) {
    const text = new mupdf.Text();
    let m = [size * hs, 0, 0, -size, x, y], run = "", runFont = null, any = false;
    const flush = () => { if (run) { m = text.showString(runFont, m, run); any = true; run = ""; } };
    for (const ch of str) {
      const g = glyphOf(rec, ch);
      if (g.font !== runFont) { flush(); runFont = g.font; }
      run += g.ch;
    }
    flush();
    if (any) dev.fillText(text, ctm, RGB, color, 1);
    text.destroy();
  }

  /**
   * Monta a aparência de um objeto de texto (kinds "text" e "note").
   * Devolve a lista de desenho, o tamanho da caixa e onde ficou a origem da 1ª linha.
   */
  function buildText(p) {
    const size = Math.max(1, +p.size || 10), hs = +p.hs || 1;
    const rec = fontFor(p.font || "sans", !!p.bold, !!p.italic);
    const asc = size * 1.0, desc = size * 0.3, lead = size * (+p.lh || 1.2);
    const pad = p.pad != null ? +p.pad : (p.k === "note" ? size * 0.55 : size * 0.12);
    const wrap = p.wrap ? Math.max(size, +p.wrap - 2 * pad) : 0;
    const lines = breakLines(rec, p.text, size, hs, wrap);
    const widths = lines.map((l) => measure(rec, l, size, hs));
    const inner = wrap || Math.max(size * 0.3, ...widths);
    const w = inner + 2 * pad, h = 2 * pad + asc + desc + lead * (lines.length - 1);

    // rotação própria do texto (texto vertical ou inclinado em desenhos)
    const ang = (+p.angle || 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    let T = [ca, -sa, sa, ca, 0, 0];
    const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => [x * T[0] + y * T[2], x * T[1] + y * T[3]]);
    const minX = Math.min(...corners.map((c) => c[0])), minY = Math.min(...corners.map((c) => c[1]));
    const maxX = Math.max(...corners.map((c) => c[0])), maxY = Math.max(...corners.map((c) => c[1]));
    T = [T[0], T[1], T[2], T[3], -minX, -minY];
    const bw = maxX - minX, bh = maxY - minY;

    const list = new mupdf.DisplayList([0, 0, bw, bh]);
    const dev = new mupdf.DisplayListDevice(list);
    try {
      if (p.fill || p.border) {
        const bwid = p.border ? (+p.bw || 0.75) : 0;
        const path = roundRectPath(bwid / 2, bwid / 2, w - bwid / 2, h - bwid / 2, Math.min(3, size * 0.3));
        if (p.fill) dev.fillPath(path, false, T, RGB, p.fill, 1);
        if (p.border) { const st = strokeOf(bwid); dev.strokePath(path, st, T, RGB, p.border, 1); st.destroy(); }
        path.destroy();
      }
      const color = p.color || [0, 0, 0];
      for (let i = 0; i < lines.length; i++) {
        let x = pad;
        if (p.align === "center") x = pad + (inner - widths[i]) / 2;
        else if (p.align === "right") x = pad + (inner - widths[i]);
        showLine(dev, T, rec, lines[i], size, hs, x, pad + asc + i * lead, color);
      }
      dev.close();
    } finally { dev.destroy(); }

    const tp = (x, y) => [x * T[0] + y * T[2] + T[4], x * T[1] + y * T[3] + T[5]];
    let x0 = pad;
    if (p.align === "center") x0 = pad + (inner - widths[0]) / 2; else if (p.align === "right") x0 = pad + (inner - widths[0]);
    return {
      list, w: bw, h: bh,
      originL: tp(x0, pad + asc),                 // início da linha de base da 1ª linha
      originR: tp(x0 + widths[0], pad + asc),     // fim da linha de base da 1ª linha
      topLeft: tp(0, 0),
    };
  }

  /** Aparência de um carimbo de texto (borda dupla arredondada). */
  function buildStamp(p) {
    const color = p.color || [0.84, 0.1, 0.12];
    const hasSub = !!(p.sub && String(p.sub).trim());
    const main = fontFor("sans", true, false), subf = fontFor("sans", false, false);
    const size = 18, ssize = 8, padX = 14;
    const tw = measure(main, p.text || "", size, 1), sw = hasSub ? measure(subf, p.sub, ssize, 1) : 0;
    const w = Math.max(tw, sw) + 2 * padX, h = hasSub ? 50 : 38;
    const list = new mupdf.DisplayList([0, 0, w, h]);
    const dev = new mupdf.DisplayListDevice(list);
    try {
      const outer = roundRectPath(1.25, 1.25, w - 1.25, h - 1.25, 7), so = strokeOf(2.5);
      dev.strokePath(outer, so, IDENT, RGB, color, 1);
      const inner = roundRectPath(4.6, 4.6, w - 4.6, h - 4.6, 4.2), si = strokeOf(0.7);
      dev.strokePath(inner, si, IDENT, RGB, color, 1);
      outer.destroy(); inner.destroy(); so.destroy(); si.destroy();
      showLine(dev, IDENT, main, p.text || "", size, 1, (w - tw) / 2, hasSub ? 24.5 : 25.5, color);
      if (hasSub) showLine(dev, IDENT, subf, p.sub, ssize, 1, (w - sw) / 2, 38.5, color);
      dev.close();
    } finally { dev.destroy(); }
    return { list, w, h };
  }

  // ---- croqui de planta (kind "plan"): a geometria vem de plan.js (a mesma da tela e do DXF)

  const PL = typeof PLAN !== "undefined" ? PLAN : (typeof require === "function" ? require("./plan.js") : null);

  function buildPlan(model) {
    const g = PL.geom(model);
    if (!g.rect) fail("O croqui está vazio.");
    const r = g.rect, color = (model.st && model.st.color) || [0, 0, 0];
    const T = [1, 0, 0, 1, -r[0], -r[1]];
    const list = new mupdf.DisplayList([0, 0, r[2] - r[0], r[3] - r[1]]);
    const dev = new mupdf.DisplayListDevice(list);
    const polyPath = (polys, close) => {
      const path = new mupdf.Path();
      for (const pl of polys) { if (pl.length < 2) continue; path.moveTo(pl[0][0], pl[0][1]); for (let k = 1; k < pl.length; k++) path.lineTo(pl[k][0], pl[k][1]); if (close) path.closePath(); }
      return path;
    };
    try {
      if (g.white.length) { const path = polyPath(g.white, true); dev.fillPath(path, false, T, RGB, [1, 1, 1], 1); path.destroy(); }
      if (g.solid.length) { const path = polyPath(g.solid.map((x) => x.pts), true); dev.fillPath(path, false, T, RGB, color, 1); path.destroy(); }
      const byW = new Map(), put = (w, pl, closed) => { if (!byW.has(w)) byW.set(w, []); byW.get(w).push(closed ? pl.concat([pl[0]]) : pl); };
      for (const l of g.lines) put(l.w, [l.a, l.b], false);
      for (const pl of g.polys) put(pl.w, pl.pts, pl.closed);
      for (const a of g.arcs) put(a.w, PL.arcPts(a), false);
      for (const [w, pls] of byW) {
        const path = polyPath(pls, false), st = new mupdf.StrokeState({ lineCap: "Round", lineJoin: "Round", lineWidth: w, miterLimit: 10 });
        dev.strokePath(path, st, T, RGB, color, 1);
        st.destroy(); path.destroy();
      }
      for (const t of g.texts) {
        const rec = fontFor("sans", !!t.bold, false), tw = measure(rec, t.s, t.size, 1);
        const ox = t.align === "l" ? t.p[0] : t.p[0] - t.r[0] * tw / 2, oy = t.align === "l" ? t.p[1] : t.p[1] - t.r[1] * tw / 2;
        showLine(dev, [t.r[0], t.r[1], -t.r[1], t.r[0], ox - r[0], oy - r[1]], rec, t.s, t.size, 1, 0, 0, color);
      }
      dev.close();
    } finally { dev.destroy(); }
    return { list, rect: r };
  }
  function placePlan(pg, an, props) {
    const b = buildPlan(props.m);
    setCustom(pg, an, b.rect, b.list);
    writeMark(an, props);
    applyCustom(pg, an, b.list);
  }
  function cleanPlanProps(s) {
    const p = { k: "plan", m: PL.norm(s.m || s.model) };
    if (!(p.m.mpp > 0)) fail("O croqui precisa de uma escala.");
    p.layer = s.layer || "Croqui";
    return p;
  }

  // ---- água quente (kind "aq"): tubos, equipamentos e pontos de uso, com cores (aqua.js)

  const AQX = typeof AQUA !== "undefined" ? AQUA : (typeof require === "function" ? require("./aqua.js") : null);

  function buildAq(model) {
    const g = AQX.geom(model);
    if (!g.rect) fail("O circuito de água quente está vazio.");
    const r = g.rect, T = [1, 0, 0, 1, -r[0], -r[1]];
    const list = new mupdf.DisplayList([0, 0, r[2] - r[0], r[3] - r[1]]);
    const dev = new mupdf.DisplayListDevice(list);
    try {
      for (const it of g.items) {
        if (it.pts.length < 2) continue;
        const path = new mupdf.Path();
        path.moveTo(it.pts[0][0], it.pts[0][1]);
        for (let k = 1; k < it.pts.length; k++) path.lineTo(it.pts[k][0], it.pts[k][1]);
        if (it.closed) path.closePath();
        if (it.fill) dev.fillPath(path, false, T, RGB, it.fill, 1);
        if (it.stroke && it.w > 0) {
          const st = new mupdf.StrokeState({ lineCap: "Round", lineJoin: "Round", lineWidth: it.w, miterLimit: 10 });
          dev.strokePath(path, st, T, RGB, it.stroke, 1);
          st.destroy();
        }
        path.destroy();
      }
      for (const t of g.texts) {
        const rec = fontFor("sans", !!t.bold, false), tw = measure(rec, t.s, t.size, 1);
        const ox = t.align === "l" ? t.p[0] : t.p[0] - t.r[0] * tw / 2, oy = t.align === "l" ? t.p[1] : t.p[1] - t.r[1] * tw / 2;
        showLine(dev, [t.r[0], t.r[1], -t.r[1], t.r[0], ox - r[0], oy - r[1]], rec, t.s, t.size, 1, 0, 0, t.color || [0, 0, 0]);
      }
      dev.close();
    } finally { dev.destroy(); }
    return { list, rect: r };
  }
  function placeAq(pg, an, props) {
    const b = buildAq(props.m);
    setCustom(pg, an, b.rect, b.list);
    writeMark(an, props);
    applyCustom(pg, an, b.list);
  }
  function cleanAqProps(s) {
    const p = { k: "aq", m: AQX.norm(s.m || s.model) };
    if (AQX.isEmpty(p.m)) fail("O circuito de água quente está vazio.");
    p.layer = s.layer || "Água quente";
    return p;
  }

  // ---- traço à mão livre com aparência própria (kind "pen"): pincéis, tracejados, seta e nome no traço

  const PEN_BRUSHES = { pen: 1, marker: 1, brush: 1, sketch: 1, dash: 1, dot: 1, axis: 1 };

  /** Pontos densos (curva suave Catmull-Rom quando `smooth`) e larguras de cada ponto. */
  function penDense(pts, ws, smooth) {
    const W = (k) => (ws && ws[k] != null ? ws[k] : 1);
    if (!smooth || pts.length < 3) return { pts: pts.map((p) => [p[0], p[1]]), ws: pts.map((_, k) => W(k)) };
    const out = [[pts[0][0], pts[0][1]]], ow = [W(0)];
    for (let k = 0; k < pts.length - 1; k++) {
      const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
      const n = Math.max(1, Math.min(16, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2)));
      for (let j = 1; j <= n; j++) {
        const t = j / n, t2 = t * t, t3 = t2 * t;
        const c = (a, b, cc, d) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
        out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
        ow.push(W(k) + (W(k + 1) - W(k)) * t);
      }
    }
    return { pts: out, ws: ow };
  }
  function cumLen(pts) {
    const c = [0];
    for (let k = 1; k < pts.length; k++) c.push(c[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    return c;
  }
  /** Ponto a uma distância `s` ao longo da linha. */
  function atLen(pts, cum, s) {
    if (s <= 0) return pts[0];
    const L = cum[cum.length - 1];
    if (s >= L) return pts[pts.length - 1];
    let k = 1;
    while (k < cum.length - 1 && cum[k] < s) k++;
    const t = (s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
    return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t];
  }
  /** Trecho da linha entre as distâncias s0 e s1. */
  function subLine(pts, cum, s0, s1) {
    const out = [atLen(pts, cum, s0)];
    for (let k = 1; k < pts.length - 1; k++) if (cum[k] > s0 && cum[k] < s1) out.push(pts[k]);
    out.push(atLen(pts, cum, s1));
    return out;
  }
  /** Gerador pseudoaleatório estável (o esboço sai igual toda vez que é redesenhado). */
  function seeded(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; }; }

  /**
   * Geometria de um traço: linhas (com tracejado), áreas preenchidas (pincel, ponta de seta) e textos (nome).
   * p: { pts, ws?, width, color, opacity, brush, smooth, arrow: none|end|both, label, lsize, lrep }
   */
  function penGeom(p) {
    const width = Math.max(0.1, +p.width || 2), brush = PEN_BRUSHES[p.brush] ? p.brush : "pen";
    const src = (p.pts || []).filter((q) => q && isFinite(q[0]) && isFinite(q[1]));
    if (!src.length) fail("Desenho vazio.");
    if (src.length === 1) src.push([src[0][0] + 0.01, src[0][1]]);
    const d = penDense(src, brush === "brush" ? p.ws : null, p.smooth !== false);
    const pts = d.pts, cum = cumLen(pts), L = cum[cum.length - 1];
    const strokes = [], fills = [], texts = [];
    const dash = brush === "dash" ? [Math.max(4, width * 4), Math.max(3, width * 2.5)]
      : brush === "dot" ? [0, Math.max(2.5, width * 2.4)]
        : brush === "axis" ? [Math.max(9, width * 9), Math.max(2.5, width * 2.2), 0, Math.max(2.5, width * 2.2)] : null;

    // ponta de seta: a linha para na base da ponta
    const head = Math.max(6, width * 4), arrowEnd = p.arrow === "end" || p.arrow === "both", arrowStart = p.arrow === "both";
    let s0 = 0, s1 = L;
    const heads = [];
    const addHead = (atEnd) => {
      if (L < head * 1.2) return;
      const tip = atEnd ? pts[pts.length - 1] : pts[0], back = atLen(pts, cum, atEnd ? L - head : head);
      let ux = tip[0] - back[0], uy = tip[1] - back[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
      const bx = tip[0] - ux * head, by = tip[1] - uy * head, hw = head * 0.42;
      heads.push([[tip[0], tip[1]], [bx - uy * hw, by + ux * hw], [bx + uy * hw, by - ux * hw]]);
      if (atEnd) s1 = L - head * 0.75; else s0 = head * 0.75;
    };
    if (arrowEnd) addHead(true);
    if (arrowStart) addHead(false);

    // nome no traço: no meio ou repetido; nos traços de largura fixa a linha abre espaço para o texto
    const label = String(p.label || "").trim(), lsize = Math.max(3, +p.lsize || 8);
    const gaps = [];
    if (label) {
      const rec = fontFor("sans", true, false), tw = measure(rec, label, lsize, 1);
      const step = Math.max(tw + lsize * 8, 110);
      let spots = [];
      if (p.lrep && L > step) { const n = Math.floor(L / step); for (let k = 0; k < n; k++) spots.push((L - (n - 1) * step) / 2 + k * step); }
      else if (L > tw + lsize) spots = [L / 2];
      else spots = [L / 2];
      for (const s of spots) {
        const a = atLen(pts, cum, Math.max(0, s - tw / 2)), b = atLen(pts, cum, Math.min(L, s + tw / 2)), c = atLen(pts, cum, s);
        let rx = b[0] - a[0], ry = b[1] - a[1]; const rl = Math.hypot(rx, ry);
        if (rl < 1e-6) { rx = 1; ry = 0; } else { rx /= rl; ry /= rl; }
        if (rx < -1e-6 || (Math.abs(rx) <= 1e-6 && ry > 0)) { rx = -rx; ry = -ry; }
        const ux = ry, uy = -rx;   // "para cima" do texto
        const inline = brush !== "brush" && brush !== "sketch" && L > tw + lsize;
        const lift = inline ? -0.35 * lsize : width / 2 + lsize * 0.25;
        const ox = c[0] - rx * tw / 2 + ux * lift, oy = c[1] - ry * tw / 2 + uy * lift;
        texts.push({ s: label, size: lsize, m: [rx, ry, -ry, rx, ox, oy], w: tw, rec });
        if (inline) gaps.push([s - tw / 2 - lsize * 0.45, s + tw / 2 + lsize * 0.45]);
      }
    }
    // trechos da linha entre os espaços dos nomes
    const pieces = [];
    let cur = s0;
    for (const g of gaps.sort((a, b) => a[0] - b[0])) {
      if (g[0] > cur) pieces.push([cur, Math.min(g[0], s1)]);
      cur = Math.max(cur, g[1]);
    }
    if (cur < s1) pieces.push([cur, s1]);
    const lines = pieces.filter((q) => q[1] - q[0] > 0.05).map((q) => subLine(pts, cum, q[0], q[1]));

    const op = brush === "marker" ? Math.min(+p.opacity || 1, 0.45) : (+p.opacity || 1);
    if (brush === "brush") {
      // pincel: contorno de largura variável (pressão da caneta ou velocidade), cheio
      const polys = [];
      const wOf = (k) => Math.max(0.15, width * d.ws[k]);
      const circle = (cx, cy, r) => { const c = []; for (let j = 0; j < 12; j++) { const t = -j / 12 * Math.PI * 2; c.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return c; };
      for (let k = 0; k < pts.length; k++) {
        if (cum[k] < s0 - 0.01 || cum[k] > s1 + 0.01) continue;
        polys.push(circle(pts[k][0], pts[k][1], wOf(k) / 2));
        if (k > 0 && cum[k - 1] >= s0 - 0.01) {
          const a = pts[k - 1], b = pts[k], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
          if (l < 1e-6) continue;
          const nx = -dy / l, ny = dx / l, ra = wOf(k - 1) / 2, rb = wOf(k) / 2;
          polys.push([[a[0] + nx * ra, a[1] + ny * ra], [b[0] + nx * rb, b[1] + ny * rb], [b[0] - nx * rb, b[1] - ny * rb], [a[0] - nx * ra, a[1] - ny * ra]]);
        }
      }
      // todos no mesmo sentido, para a união (regra nonzero) não abrir buracos
      for (const q of polys) { let s = 0; for (let j = 0; j < q.length; j++) { const a = q[j], b = q[(j + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } if (s < 0) q.reverse(); }
      fills.push({ polys, op });
    } else if (brush === "sketch") {
      // esboço: duas passadas levemente tremidas, com a ponta passando um pouco, como desenho de arquiteto
      const rnd = seeded(Math.round(src[0][0] * 31 + src[0][1] * 17 + src.length * 7));
      for (let pass = 0; pass < 2; pass++) {
        const amp = 0.5 + width * 0.35, f1 = 0.02 + rnd() * 0.03, ph = rnd() * 6.28, ext = 1.5 + rnd() * 2.5;
        for (const ln of lines) {
          const out = [];
          const c2 = cumLen(ln);
          for (let k = 0; k < ln.length; k++) {
            const a = ln[Math.max(0, k - 1)], b = ln[Math.min(ln.length - 1, k + 1)];
            let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
            const off = amp * Math.sin(c2[k] * f1 + ph) * (pass ? -0.8 : 1);
            out.push([ln[k][0] - ty * off, ln[k][1] + tx * off]);
          }
          if (out.length >= 2) {
            const e0 = out[0], e1 = out[1], z0 = out[out.length - 1], z1 = out[out.length - 2];
            const dl0 = Math.hypot(e0[0] - e1[0], e0[1] - e1[1]) || 1, dl1 = Math.hypot(z0[0] - z1[0], z0[1] - z1[1]) || 1;
            out.unshift([e0[0] + (e0[0] - e1[0]) / dl0 * ext, e0[1] + (e0[1] - e1[1]) / dl0 * ext]);
            out.push([z0[0] + (z0[0] - z1[0]) / dl1 * ext, z0[1] + (z0[1] - z1[1]) / dl1 * ext]);
          }
          strokes.push({ pts: out, w: width * (pass ? 0.7 : 1), op: op * (pass ? 0.7 : 0.95), cap: "Round" });
        }
      }
    } else if (dash) {
      // tracejado feito aqui mesmo (o PDF gravado não guarda o padrão de traço da aparência)
      const dots = [];
      for (const ln of lines) {
        const c2 = cumLen(ln), LL = c2[c2.length - 1];
        let s = 0, k = 0;
        while (s < LL && k < 100000) {
          const len = dash[k % dash.length];
          if (k % 2 === 0) {
            if (len <= 0) { const q = atLen(ln, c2, s); dots.push(q); }
            else strokes.push({ pts: subLine(ln, c2, s, Math.min(LL, s + len)), w: width, op, cap: "Round" });
          }
          s += len; k++;
        }
      }
      if (dots.length) {
        const r = width / 2 * 1.15;
        fills.push({ polys: dots.map((q) => { const c = []; for (let j = 0; j < 10; j++) { const t = -j / 10 * Math.PI * 2; c.push([q[0] + r * Math.cos(t), q[1] + r * Math.sin(t)]); } return c; }), op });
      }
    } else {
      for (const ln of lines) strokes.push({ pts: ln, w: width, op, cap: brush === "marker" ? "Butt" : "Round" });
    }
    if (heads.length) fills.push({ polys: heads, op: brush === "marker" ? op : 1 });

    // caixa que contém tudo
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (x, y, r) => { if (x - r < x0) x0 = x - r; if (y - r < y0) y0 = y - r; if (x + r > x1) x1 = x + r; if (y + r > y1) y1 = y + r; };
    for (const s of strokes) for (const q of s.pts) grow(q[0], q[1], s.w / 2 + 0.5);
    for (const f of fills) for (const pl of f.polys) for (const q of pl) grow(q[0], q[1], 0.5);
    for (const t of texts) {
      const m = t.m;
      for (const [gx, gy] of [[0, 0.3 * t.size], [t.w, 0.3 * t.size], [0, -1.05 * t.size], [t.w, -1.05 * t.size]]) grow(gx * m[0] + gy * m[2] + m[4], gx * m[1] + gy * m[3] + m[5], 0.5);
    }
    if (!isFinite(x0)) { x0 = src[0][0]; y0 = src[0][1]; x1 = x0 + 1; y1 = y0 + 1; }
    return { strokes, fills, texts, rect: [x0, y0, Math.max(x1, x0 + 1), Math.max(y1, y0 + 1)] };
  }

  /** Lista de desenho do traço, no sistema local da caixa (origem no canto superior esquerdo). */
  function buildPen(p) {
    const g = penGeom(p), r = g.rect, color = p.color || [0.1, 0.4, 0.86];
    const T = [1, 0, 0, 1, -r[0], -r[1]];
    const list = new mupdf.DisplayList([0, 0, r[2] - r[0], r[3] - r[1]]);
    const dev = new mupdf.DisplayListDevice(list);
    try {
      for (const s of g.strokes) {
        if (s.pts.length < 2) continue;
        const path = new mupdf.Path();
        path.moveTo(s.pts[0][0], s.pts[0][1]);
        for (let k = 1; k < s.pts.length; k++) path.lineTo(s.pts[k][0], s.pts[k][1]);
        const st = new mupdf.StrokeState({ lineCap: s.cap || "Round", lineJoin: "Round", lineWidth: s.w, miterLimit: 10 });
        dev.strokePath(path, st, T, RGB, color, s.op);
        st.destroy(); path.destroy();
      }
      for (const f of g.fills) {
        const path = new mupdf.Path();
        for (const pl of f.polys) { path.moveTo(pl[0][0], pl[0][1]); for (let k = 1; k < pl.length; k++) path.lineTo(pl[k][0], pl[k][1]); path.closePath(); }
        dev.fillPath(path, false, T, RGB, color, f.op);
        path.destroy();
      }
      for (const t of g.texts) {
        const m = t.m;
        showLine(dev, [m[0], m[1], m[2], m[3], m[4] - r[0], m[5] - r[1]], t.rec, t.s, t.size, 1, 0, 0, color);
      }
      dev.close();
    } finally { dev.destroy(); }
    return { list, rect: r };
  }
  /** Propriedades guardadas de um traço (pontos com 2 casas, para o arquivo não crescer à toa). */
  function cleanPenProps(s) {
    const p = { k: "pen", brush: PEN_BRUSHES[s.brush] ? s.brush : "pen", width: +s.width || 2, color: s.color || [0.1, 0.4, 0.86], opacity: s.opacity != null ? +s.opacity : 1, smooth: s.smooth !== false };
    p.pts = (s.pts || []).map((q) => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]);
    if (p.brush === "brush" && s.ws && s.ws.length === p.pts.length) p.ws = s.ws.map((v) => Math.round(v * 100) / 100);
    if (s.arrow === "end" || s.arrow === "both") p.arrow = s.arrow;
    if (s.label && String(s.label).trim()) { p.label = String(s.label).trim().slice(0, 80); p.lsize = +s.lsize || 8; if (s.lrep) p.lrep = true; }
    if (s.layer) p.layer = s.layer;
    return p;
  }
  function placePen(pg, an, props) {
    const b = buildPen(props);
    setCustom(pg, an, b.rect, b.list);
    writeMark(an, props);
    applyCustom(pg, an, b.list);
  }

  /**
   * Gira um carimbo ou imagem (kinds "stamp" e "image") em torno do centro.
   * deg = ângulo final em graus, no sentido horário como se vê na tela (0 = sem giro).
   * A aparência original não é tocada: ela vai dentro de um quadro (Form XObject) girado,
   * marcado com /EQPRot. Assim girar várias vezes não perde qualidade nem duplica a imagem,
   * e duplicados que dividem a mesma aparência não se afetam.
   * Na marca ficam rot (graus) e rw, rh (largura e altura sem giro, em pt da folha).
   */
  function rotateAppearance(pg, an, deg) {
    const data = readMark(an) || {};
    deg = ((+deg || 0) % 360 + 540) % 360 - 180;          // (-180, 180]
    if (Math.abs(deg) < 0.05 || Math.abs(Math.abs(deg) - 360) < 0.05) deg = 0;
    if (deg === -180) deg = 180;
    const r = an.getRect();
    const cur = +data.rot || 0;
    const w = cur && data.rw ? +data.rw : r[2] - r[0], h = cur && data.rh ? +data.rh : r[3] - r[1];
    const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
    const th = deg * Math.PI / 180, c = Math.abs(Math.cos(th)), sn = Math.abs(Math.sin(th));
    const W = w * c + h * sn, H = w * sn + h * c;
    const ap = an.getObject().get("AP");
    if (!ap || !ap.isDictionary()) fail("Este objeto não tem desenho para girar.");
    let base = ap.get("N");
    const isWrap = (o) => o && o.isStream() && o.get("EQPRot").isNumber();
    if (isWrap(base)) {
      const res = base.get("Resources"), xo = res.isDictionary() ? res.get("XObject") : null;
      const x0 = xo && xo.isDictionary() ? xo.get("X0") : null;
      if (x0 && x0.isStream()) base = x0;
    }
    if (!base || !base.isStream()) fail("Este objeto não tem desenho para girar.");
    // ficha de aparência nova: a antiga pode ser dividida com um duplicado
    const nap = pdf.newDictionary();
    an.getObject().put("AP", nap);
    if (deg === 0) {
      nap.put("N", base);
      delete data.rot; delete data.rw; delete data.rh;
    } else {
      // caixa do desenho original já transformada pela matriz dele
      const num = (arr, k, d) => (arr && arr.isArray() && arr.length > k ? arr.get(k).asNumber() : d);
      const bx = base.get("BBox"), mx = base.get("Matrix");
      const b = [num(bx, 0, 0), num(bx, 1, 0), num(bx, 2, w), num(bx, 3, h)];
      const m = [num(mx, 0, 1), num(mx, 1, 0), num(mx, 2, 0), num(mx, 3, 1), num(mx, 4, 0), num(mx, 5, 0)];
      const pts = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
      const bb = [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))];
      // o PDF tem y para cima: horário na tela = ângulo negativo no PDF
      const ca = Math.cos(-th), sa = Math.sin(-th), ox = (bb[0] + bb[2]) / 2, oy = (bb[1] + bb[3]) / 2;
      const M = [ca, sa, -sa, ca, ox - (ca * ox - sa * oy), oy - (sa * ox + ca * oy)];
      const res = pdf.newDictionary(), xo = pdf.newDictionary();
      xo.put("X0", base); res.put("XObject", xo);
      const box = pdf.newArray(); for (const v of bb) box.push(pdf.newReal(v));
      const mat = pdf.newArray(); for (const v of M) mat.push(pdf.newReal(v));
      const form = pdf.addStream("q /X0 Do Q", { Type: "XObject", Subtype: "Form", BBox: box, Matrix: mat, Resources: res, EQPRot: pdf.newInteger(1) });
      nap.put("N", form);
      data.rot = Math.round(deg * 100) / 100; data.rw = w; data.rh = h;
    }
    const nw = deg === 0 ? w : W, nh = deg === 0 ? h : H;
    putRectDirect(pg, an, [cx - nw / 2, cy - nh / 2, cx + nw / 2, cy + nh / 2]);
    writeMark(an, data);
  }

  function buildImage(image, w, h) {
    const list = new mupdf.DisplayList([0, 0, w, h]);
    const dev = new mupdf.DisplayListDevice(list);
    try { dev.fillImage(image, [w, 0, 0, h, 0, 0], 1); dev.close(); } finally { dev.destroy(); }
    return list;
  }

  // ------------------------------------------------------------------ objetos (anotações)

  function readMark(an) {
    const m = an.getObject().get(MARK);
    if (m && m.isString()) { try { return JSON.parse(m.asString()); } catch (e) { return null; } }
    return null;
  }
  function writeMark(an, data) { an.getObject().put(MARK, pdf.newString(JSON.stringify(data))); }

  /** Grava o /Rect direto no dicionário (não dispara a recriação da aparência pelo MuPDF). */
  function putRectDirect(pg, an, rect) {
    const r = normRect(mupdf.Rect.transform(rect, mupdf.Matrix.invert(pg.getTransform())));
    const arr = pdf.newArray();
    for (const v of r) arr.push(pdf.newReal(v));
    an.getObject().put("Rect", arr);
  }

  const safe = (fn, dflt) => { try { return fn(); } catch (e) { return dflt; } };
  const SKIP_TYPES = { Link: 1, Popup: 1, Widget: 1 };

  function describe(an, idx) {
    const type = an.getType();
    if (SKIP_TYPES[type]) return null;
    const num = an.getObject().asIndirect();
    const data = readMark(an);
    const d = { id: num || -(idx + 1), type, kind: data ? data.k : "other", ours: !!data, bounds: an.getBounds() };
    if (an.hasRect()) d.rect = safe(() => an.getRect(), d.bounds); else d.rect = d.bounds;
    if (type === "Line" && an.hasLine()) d.line = safe(() => an.getLine(), null);
    if (an.hasQuadPoints()) d.quads = safe(() => an.getQuadPoints(), null);
    if (type === "Ink") d.strokes = safe(() => an.getInkList(), null);
    if (data) {
      d.props = data;
      if (data.k === "pen" && data.pts) d.strokes = [data.pts];
      if (data.k === "rect" || data.k === "cloud" || data.k === "arrow" || data.k === "highlight" || data.k === "ink") {
        d.props = Object.assign({}, data, {
          color: safe(() => an.getColor(), [0, 0, 0]),
          width: an.hasBorder() ? safe(() => an.getBorderWidth(), 1) : 0,
          opacity: safe(() => an.getOpacity(), 1),
        });
      }
    } else {
      d.contents = safe(() => an.getContents(), "");
    }
    return d;
  }

  /** Cria aparências que faltam em anotações vindas de outros programas (uma vez por página). */
  function ensureAppearances(i) {
    if (apChecked.has(i)) return;
    apChecked.add(i);
    const pg = P(i);
    if (!pg.getAnnotations().length) return;
    try { pdf.beginImplicitOperation(); pg.update(); pdf.endOperation(); }
    catch (e) { try { pdf.endOperation(); } catch (e2) { /* segue */ } }
  }

  function objects(i) {
    need();
    ensureAppearances(i);
    const list = P(i).getAnnotations(), out = [];
    for (let k = 0; k < list.length; k++) { const d = describe(list[k], k); if (d) out.push(d); }
    return out;
  }

  // ---- formas nativas (aparência feita pelo MuPDF)

  function styleShape(an, s) {
    if (s.color) an.setColor(s.color);
    if (s.width != null && an.hasBorder()) an.setBorderWidth(s.width);
    if (s.fill !== undefined && an.hasInteriorColor()) an.setInteriorColor(s.fill || []);
    if (s.opacity != null) an.setOpacity(s.opacity);
  }

  function createShape(pg, s) {
    let an;
    if (s.kind === "rect" || s.kind === "cloud") {
      an = pg.createAnnotation("Square");
      an.setRect(normRect(s.rect));
      styleShape(an, { color: s.color || [0.84, 0.1, 0.12], width: s.width != null ? s.width : 1.5, fill: s.fill, opacity: s.opacity });
      if (s.kind === "cloud") { an.setBorderEffect("Cloudy"); an.setBorderEffectIntensity(s.intensity || 1.6); }
    } else if (s.kind === "arrow") {
      an = pg.createAnnotation("Line");
      an.setLine(s.a, s.b);
      an.setLineEndingStyles("None", "ClosedArrow");
      const c = s.color || [0.84, 0.1, 0.12];
      an.setColor(c); an.setInteriorColor(c);
      an.setBorderWidth(s.width != null ? s.width : 1.8);
      if (s.opacity != null) an.setOpacity(s.opacity);
    } else if (s.kind === "ink") {
      const strokes = (s.strokes || []).filter((st) => st && st.length);
      if (!strokes.length) fail("Desenho vazio.");
      an = pg.createAnnotation("Ink");
      an.setInkList(strokes.map((st) => st.length === 1 ? [st[0], [st[0][0] + 0.01, st[0][1]]] : st));
      an.setColor(s.color || [0.1, 0.4, 0.86]);
      an.setBorderWidth(s.width != null ? s.width : 2);
      if (s.opacity != null) an.setOpacity(s.opacity);
    } else if (s.kind === "highlight") {
      an = pg.createAnnotation("Highlight");
      an.setQuadPoints(s.quads);
      an.setColor(s.color || [1, 0.9, 0.2]);
      if (s.opacity != null) an.setOpacity(s.opacity);
    } else {
      fail("Tipo de objeto desconhecido.");
    }
    writeMark(an, s.layer ? { k: s.kind, layer: s.layer } : { k: s.kind });
    an.update();
    return an;
  }

  // ---- objetos com aparência própria (texto, nota, imagem, carimbo)

  function setCustom(pg, an, rect, list) {
    an.setRect(normRect(rect));
    return list; // a aparência é aplicada por último, em applyCustom
  }
  function applyCustom(pg, an, list) {
    an.setAppearanceFromDisplayList(null, null, uprightMatrix(pageRotation(pg)), list);
    an.update();
    list.destroy();
  }

  /** Posiciona e desenha um objeto de texto a partir das suas propriedades (inclui a âncora). */
  function placeText(pg, an, props) {
    const b = buildText(props);
    const anchor = props.anchor || "tl";
    const ref = anchor === "bl" ? b.originL : anchor === "br" ? b.originR : [0, 0];
    const x = props.px - ref[0], y = props.py - ref[1];
    setCustom(pg, an, [x, y, x + b.w, y + b.h], b.list);
    writeMark(an, props);
    applyCustom(pg, an, b.list);
  }

  const TEXT_DEFAULTS = { font: "sans", bold: false, italic: false, size: 11, color: [0, 0, 0], hs: 1, angle: 0, align: "left", wrap: 0, anchor: "tl" };
  const NOTE_DEFAULTS = { size: 10, wrap: 170, fill: [1, 0.96, 0.72], border: [0.86, 0.7, 0.15], bw: 0.75 };

  function cleanTextProps(s, kind) {
    const p = Object.assign({}, TEXT_DEFAULTS, kind === "note" ? NOTE_DEFAULTS : {}, s, { k: kind });
    delete p.kind; delete p.page; delete p.id;
    p.text = String(p.text == null ? "" : p.text);
    return p;
  }

  function addObject(i, s) {
    need();
    const names = { plan: "Croqui", aq: "Água quente", pen: "Desenho", ink: "Desenho", rect: "Retângulo", cloud: "Nuvem de revisão", arrow: "Seta", highlight: "Marca-texto", text: "Texto", note: "Nota", image: "Imagem", stamp: "Carimbo" };
    return op("Inserir " + (names[s.kind] || "objeto").toLowerCase(), [i], () => {
      const pg = P(i);
      let an;
      if (s.kind === "text" || s.kind === "note") {
        an = pg.createAnnotation("FreeText");
        placeText(pg, an, cleanTextProps(s, s.kind));
      } else if (s.kind === "image") {
        if (!s.data) fail("Imagem vazia.");
        let img;
        try { img = new mupdf.Image(s.data); } catch (e) { fail("Formato de imagem não reconhecido."); }
        an = pg.createAnnotation("Stamp");
        const list = buildImage(img, s.w, s.h);
        setCustom(pg, an, [s.x, s.y, s.x + s.w, s.y + s.h], list);
        writeMark(an, Object.assign({ k: "image", name: s.name || "" }, s.layer ? { layer: s.layer } : {}, s.meta || {}));
        applyCustom(pg, an, list);
        img.destroy();
        if (s.rot) rotateAppearance(pg, an, s.rot);
      } else if (s.kind === "stamp") {
        an = pg.createAnnotation("Stamp");
        const props = { k: "stamp", text: String(s.text || ""), sub: s.sub ? String(s.sub) : "", color: s.color || [0.84, 0.1, 0.12] };
        if (s.layer) props.layer = s.layer;
        const b = buildStamp(props);
        const scale = s.h ? s.h / b.h : (s.scale || 1);
        setCustom(pg, an, [s.x, s.y, s.x + b.w * scale, s.y + b.h * scale], b.list);
        writeMark(an, props);
        applyCustom(pg, an, b.list);
        if (s.rot) rotateAppearance(pg, an, s.rot);
      } else if (s.kind === "pen") {
        an = pg.createAnnotation("Stamp");
        placePen(pg, an, cleanPenProps(s));
      } else if (s.kind === "plan") {
        an = pg.createAnnotation("Stamp");
        placePlan(pg, an, cleanPlanProps(s));
      } else if (s.kind === "aq") {
        an = pg.createAnnotation("Stamp");
        placeAq(pg, an, cleanAqProps(s));
      } else {
        an = createShape(pg, s);
      }
      const id = an.getObject().asIndirect();
      return { id, object: describe(an, 0) };
    });
  }

  /** Vários traços à mão de uma vez, numa única etapa do histórico (riscos de uma reunião): [{ page, spec }]. */
  function addPens(list, name) {
    need();
    list = (list || []).filter((x) => x && x.spec && x.spec.pts && x.spec.pts.length && x.page >= 0 && x.page < pdf.countPages());
    if (!list.length) return { n: 0, pages: [] };
    const pages = [...new Set(list.map((x) => x.page))];
    return op(name || "Inserir desenhos", pages, () => {
      for (const x of list) { const pg = P(x.page); placePen(pg, pg.createAnnotation("Stamp"), cleanPenProps(x.spec)); }
      return { n: list.length, pages };
    });
  }

  /** Números (do PDF) das anotações de uma folha, lidos direto do dicionário da folha (sem carregar a folha). */
  function annotNums(i) {
    const out = [];
    try {
      const arr = pdf.findPage(i).get("Annots");
      if (arr && arr.isArray()) for (let k = 0; k < arr.length; k++) { const n = arr.get(k).asIndirect(); if (n > 0) out.push(n); }
    } catch (e) { /* folha sem anotações legíveis */ }
    return out;
  }
  /** Números de todas as anotações do PDF neste momento: serve para saber, depois, o que foi criado a partir daqui. */
  function annotIds() {
    need();
    const out = [];
    for (let i = 0; i < pdf.countPages(); i++) for (const n of annotNums(i)) out.push(n);
    return out;
  }
  /**
   * Exclui, numa etapa só do histórico, os objetos do editor criados depois de `before` (o que annotIds devolveu) e que
   * sejam de um dos tipos em `kinds`. Usado pela Reunião: "apagar tudo, incluindo os meus desenhos".
   */
  function deleteNewer(before, kinds, name) {
    need();
    const old = new Set(before || []), want = new Set(kinds || []), hits = [];
    for (let i = 0; i < pdf.countPages(); i++) {
      if (!annotNums(i).some((n) => !old.has(n))) continue;
      const list = P(i).getAnnotations(), ids = [];
      for (let k = 0; k < list.length; k++) {
        const num = list[k].getObject().asIndirect();
        if (!(num > 0) || old.has(num)) continue;
        const data = readMark(list[k]);
        if (data && want.has(data.k)) ids.push(num);
      }
      if (ids.length) hits.push({ page: i, ids });
    }
    if (!hits.length) return { n: 0, pages: [] };
    const pages = hits.map((h) => h.page);
    return op(name || "Excluir desenhos", pages, () => {
      let n = 0;
      for (const h of hits) { const pg = P(h.page); for (const id of h.ids) { const an = findAnnot(pg, id); if (an) { pg.deleteAnnotation(an); n++; } } }
      return { n, pages };
    });
  }

  function shiftQuads(quads, dx, dy) { return quads.map((q) => q.map((v, j) => v + (j % 2 === 0 ? dx : dy))); }

  /**
   * Altera um objeto. O `patch` pode trazer:
   *  - move: [dx, dy]            desloca
   *  - rect: [x0, y0, x1, y1]    novo retângulo (formas, imagem, carimbo; em texto, redimensiona)
   *  - scale: n                  em texto, multiplica o tamanho da fonte (usado ao arrastar o canto)
   *  - a, b                      pontas da seta
   *  - demais chaves             propriedades (cor, espessura, texto, fonte…)
   */
  function updateObject(i, id, patch) {
    need();
    return op("Alterar objeto", [i], () => {
      const pg = P(i), an = findAnnot(pg, id);
      if (!an) fail("Objeto não encontrado.");
      const data = readMark(an);
      if (!data) fail("Este objeto veio de outro programa e não pode ser alterado aqui.");
      const k = data.k;
      const mv = patch.move || null;

      if (k === "text" || k === "note") {
        const props = Object.assign({}, data);
        for (const key of Object.keys(patch)) if (key !== "move" && key !== "rect" && key !== "scale") props[key] = patch[key];
        if (patch.scale && patch.scale > 0) {
          props.size = Math.max(2, props.size * patch.scale);
          if (props.wrap) props.wrap *= patch.scale;
        }
        if (mv) { props.px += mv[0]; props.py += mv[1]; }
        if (patch.rect) {
          // reposiciona pelo canto superior esquerdo do novo retângulo
          const r = normRect(patch.rect), b = buildText(props);
          const ref = props.anchor === "bl" ? b.originL : props.anchor === "br" ? b.originR : [0, 0];
          props.px = r[0] + ref[0]; props.py = r[1] + ref[1];
          b.list.destroy();
        }
        const onlyMove = mv && Object.keys(patch).length === 1;
        if (onlyMove) {
          const r = an.getRect();
          putRectDirect(pg, an, [r[0] + mv[0], r[1] + mv[1], r[2] + mv[0], r[3] + mv[1]]);
          writeMark(an, props);
        } else {
          placeText(pg, an, props);
        }
      } else if (k === "image" || k === "stamp") {
        const r0 = an.getRect();
        let r = r0;
        const rot = +data.rot || 0;
        if (mv) r = [r[0] + mv[0], r[1] + mv[1], r[2] + mv[0], r[3] + mv[1]];
        if (patch.rect) r = normRect(patch.rect);
        if (k === "stamp" && (patch.text !== undefined || patch.sub !== undefined || patch.color !== undefined)) {
          const props = Object.assign({}, data);
          for (const key of ["text", "sub", "color"]) if (patch[key] !== undefined) props[key] = patch[key];
          delete props.rot; delete props.rw; delete props.rh;
          // aparência nova em folha: a antiga pode ser dividida com um duplicado (ou ser o quadro girado)
          an.getObject().delete("AP");
          const b = buildStamp(props);
          // girado: refaz sem giro no mesmo centro e gira de novo
          const hgt = rot && data.rh ? +data.rh : r[3] - r[1], wid = b.w * (hgt / b.h);
          const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
          const nr = rot ? [cx - wid / 2, cy - hgt / 2, cx + wid / 2, cy + hgt / 2] : [r[0], r[1], r[0] + wid, r[1] + hgt];
          setCustom(pg, an, nr, b.list);
          writeMark(an, props);
          applyCustom(pg, an, b.list);
          if (rot) rotateAppearance(pg, an, rot);
        } else {
          putRectDirect(pg, an, r);
          // girado e com tamanho novo: a medida sem giro acompanha
          if (rot && patch.rect && r0[2] > r0[0]) {
            const f = (r[2] - r[0]) / (r0[2] - r0[0]);
            data.rw = +data.rw * f; data.rh = +data.rh * f;
            writeMark(an, data);
          }
        }
        if (patch.rot !== undefined) rotateAppearance(pg, an, patch.rot);
      } else if (k === "plan") {
        let model = patch.m ? PL.norm(patch.m) : PL.norm(data.m);
        if (mv) model = PL.moveAll(model, mv[0], mv[1]);
        if (patch.rect) { const o = an.getRect(), r = normRect(patch.rect); model = PL.moveAll(model, r[0] - o[0], r[1] - o[1]); }
        if (patch.color) model.st = Object.assign({}, model.st, { color: patch.color });
        const hasAny = model.walls.length + model.dims.length + model.lvls.length + model.rooms.length + model.furn.length;
        if (!hasAny) { pg.deleteAnnotation(an); return { id, deleted: true }; }
        placePlan(pg, an, Object.assign({}, data, { m: model }));
      } else if (k === "aq") {
        let model = AQX.norm(patch.m || data.m);
        if (mv) model = AQX.moveAll(model, mv[0], mv[1]);
        if (patch.rect) { const o = an.getRect(), r = normRect(patch.rect); model = AQX.moveAll(model, r[0] - o[0], r[1] - o[1]); }
        if (AQX.isEmpty(model)) { pg.deleteAnnotation(an); return { id, deleted: true }; }
        placeAq(pg, an, Object.assign({}, data, { m: model }));
      } else if (k === "pen") {
        const props = Object.assign({}, data);
        for (const key of ["brush", "width", "color", "opacity", "smooth", "arrow", "label", "lsize", "lrep"]) if (patch[key] !== undefined) props[key] = patch[key];
        let pts = props.pts || [];
        if (mv) pts = pts.map((q) => [q[0] + mv[0], q[1] + mv[1]]);
        if (patch.rect) {
          // estica os pontos da caixa atual para a nova
          const o = an.getRect(), r = normRect(patch.rect);
          const sx = (r[2] - r[0]) / ((o[2] - o[0]) || 1), sy = (r[3] - r[1]) / ((o[3] - o[1]) || 1);
          pts = pts.map((q) => [r[0] + (q[0] - o[0]) * sx, r[1] + (q[1] - o[1]) * sy]);
        }
        props.pts = pts;
        const onlyMove = mv && Object.keys(patch).length === 1;
        if (onlyMove) {
          const r = an.getRect();
          putRectDirect(pg, an, [r[0] + mv[0], r[1] + mv[1], r[2] + mv[0], r[3] + mv[1]]);
          writeMark(an, cleanPenProps(props));
        } else {
          placePen(pg, an, cleanPenProps(props));
        }
      } else if (k === "rect" || k === "cloud") {
        let r = an.getRect();
        if (mv) r = [r[0] + mv[0], r[1] + mv[1], r[2] + mv[0], r[3] + mv[1]];
        if (patch.rect) r = normRect(patch.rect);
        an.setRect(r);
        styleShape(an, patch);
        if (k === "cloud" && patch.intensity) an.setBorderEffectIntensity(patch.intensity);
        an.update();
      } else if (k === "arrow") {
        let l = an.getLine();
        let a = l[0], b = l[1];
        if (mv) { a = [a[0] + mv[0], a[1] + mv[1]]; b = [b[0] + mv[0], b[1] + mv[1]]; }
        if (patch.a) a = patch.a;
        if (patch.b) b = patch.b;
        an.setLine(a, b);
        if (patch.color) { an.setColor(patch.color); an.setInteriorColor(patch.color); }
        if (patch.width != null) an.setBorderWidth(patch.width);
        if (patch.opacity != null) an.setOpacity(patch.opacity);
        an.update();
      } else if (k === "ink") {
        let strokes = an.getInkList();
        if (mv) strokes = strokes.map((st) => st.map((p) => [p[0] + mv[0], p[1] + mv[1]]));
        if (patch.rect) {
          // estica os traços do retângulo atual (dos pontos) para o novo
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (const st of strokes) for (const p of st) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
          const b = an.getBounds(), padX = (x0 - b[0]), padY = (y0 - b[1]);
          const r = normRect(patch.rect), nx0 = r[0] + padX, ny0 = r[1] + padY, nx1 = r[2] - padX, ny1 = r[3] - padY;
          const sx = x1 > x0 ? (nx1 - nx0) / (x1 - x0) : 1, sy = y1 > y0 ? (ny1 - ny0) / (y1 - y0) : 1;
          strokes = strokes.map((st) => st.map((p) => [nx0 + (p[0] - x0) * sx, ny0 + (p[1] - y0) * sy]));
        }
        if (mv || patch.rect) { an.clearInkList(); an.setInkList(strokes); }
        if (patch.color) an.setColor(patch.color);
        if (patch.width != null) an.setBorderWidth(patch.width);
        if (patch.opacity != null) an.setOpacity(patch.opacity);
        an.update();
      } else if (k === "highlight") {
        if (mv) an.setQuadPoints(shiftQuads(an.getQuadPoints(), mv[0], mv[1]));
        if (patch.color) an.setColor(patch.color);
        if (patch.opacity != null) an.setOpacity(patch.opacity);
        an.update();
      }
      if (patch.meta) { const d2 = readMark(an) || data; Object.assign(d2, patch.meta); delete d2.k; writeMark(an, Object.assign({ k }, d2)); }
      if (patch.layer !== undefined) {
        const d2 = readMark(an) || data;
        if (patch.layer) d2.layer = patch.layer; else delete d2.layer;
        writeMark(an, d2);
      }
      return { id, object: describe(an, 0) };
    });
  }

  function deleteObjects(i, ids) {
    need();
    return op(ids.length > 1 ? "Excluir objetos" : "Excluir objeto", [i], () => {
      const pg = P(i);
      let n = 0;
      for (const id of ids) {
        const an = findAnnot(pg, id);
        if (an) { pg.deleteAnnotation(an); n++; }
      }
      return { deleted: n };
    });
  }

  /** Copia um objeto do editor, deslocado. */
  function duplicateObject(i, id, dx, dy) {
    need();
    return op("Duplicar objeto", [i], () => {
      const pg = P(i), src = findAnnot(pg, id);
      if (!src) fail("Objeto não encontrado.");
      const data = readMark(src);
      if (!data) fail("Este objeto veio de outro programa e não pode ser duplicado aqui.");
      let an;
      if (data.k === "text" || data.k === "note") {
        an = pg.createAnnotation("FreeText");
        placeText(pg, an, Object.assign({}, data, { px: data.px + dx, py: data.py + dy }));
      } else if (data.k === "plan") {
        an = pg.createAnnotation("Stamp");
        placePlan(pg, an, Object.assign({}, data, { m: PL.moveAll(data.m, dx, dy) }));
      } else if (data.k === "aq") {
        an = pg.createAnnotation("Stamp");
        placeAq(pg, an, Object.assign({}, data, { m: AQX.moveAll(data.m, dx, dy) }));
      } else if (data.k === "pen") {
        an = pg.createAnnotation("Stamp");
        placePen(pg, an, cleanPenProps(Object.assign({}, data, { pts: (data.pts || []).map((q) => [q[0] + dx, q[1] + dy]) })));
      } else if (data.k === "image" || data.k === "stamp") {
        const r = src.getRect();
        an = pg.createAnnotation("Stamp");
        an.setRect([r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy]);
        an.update();
        // o mesmo desenho (imagem) serve aos dois, mas cada um com a sua ficha /AP (girar um não gira o outro)
        const nap = pdf.newDictionary();
        nap.put("N", src.getObject().get("AP").get("N"));
        an.getObject().put("AP", nap);
        writeMark(an, data);
      } else if (data.k === "arrow") {
        const l = src.getLine();
        an = createShape(pg, { kind: "arrow", a: [l[0][0] + dx, l[0][1] + dy], b: [l[1][0] + dx, l[1][1] + dy], color: src.getColor(), width: src.getBorderWidth() });
      } else if (data.k === "ink") {
        an = createShape(pg, { kind: "ink", strokes: src.getInkList().map((st) => st.map((p) => [p[0] + dx, p[1] + dy])), color: src.getColor(), width: src.getBorderWidth(), opacity: src.getOpacity() });
      } else if (data.k === "highlight") {
        an = createShape(pg, { kind: "highlight", quads: shiftQuads(src.getQuadPoints(), dx, dy), color: src.getColor() });
      } else {
        const r = src.getRect();
        an = createShape(pg, { kind: data.k, rect: [r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy], color: src.getColor(), width: src.getBorderWidth() });
      }
      if (data.layer) { const d2 = readMark(an); if (d2 && !d2.layer) { d2.layer = data.layer; writeMark(an, d2); } }
      return { id: an.getObject().asIndirect(), object: describe(an, 0) };
    });
  }

  // ------------------------------------------------------------------ apagar

  function addRedact(pg, rect) { pg.createAnnotation("Redact").setRect(normRect(rect)); }

  /** Retângulos que removem só os caracteres de um trecho de texto, sem tocar nos vizinhos. */
  function preciseTextRects(pg, quad, chars) {
    const h = Math.hypot(quad[4] - quad[0], quad[5] - quad[1]);
    if (isAxisAligned(quad)) return [rectOfQuad(bandOfQuad(quad, 0.5, Math.min(0.5, h * 0.05)))];
    // texto inclinado: um quadradinho no centro de cada caractere
    const out = [], list = chars.get();
    for (const c of list) {
      if (!pointInQuad(c.cx, c.cy, quad, 0.02)) continue;
      const e = Math.max(0.15, c.s * 0.03);
      out.push([c.cx - e, c.cy - e, c.cx + e, c.cy + e]);
    }
    return out;
  }

  function redactPage(pg, marks, blackBoxes, textOnly) {
    const chars = { list: null, get() { return this.list || (this.list = pageChars(pg)); } };
    const precise = [], full = [];
    for (const m of marks) {
      if (m.kind === "area") { const r = normRect(m.rect); precise.push(r); full.push(r); }
      else {
        const quads = m.quads || [m.quad];
        for (const q of quads) { for (const r of preciseTextRects(pg, q, chars)) precise.push(r); full.push(rectOfQuad(q)); }
      }
    }
    // 1ª passada: remove o texto com precisão
    for (const r of precise) addRedact(pg, r);
    pg.applyRedactions(false, PDFPage.REDACT_IMAGE_NONE, PDFPage.REDACT_LINE_ART_NONE, PDFPage.REDACT_TEXT_REMOVE);
    if (textOnly) return;
    // 2ª passada: apaga imagem e traços sob a área (sem tocar em texto vizinho) e põe a tarja
    for (const r of full) addRedact(pg, r);
    pg.applyRedactions(!!blackBoxes, PDFPage.REDACT_IMAGE_PIXELS, PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED, PDFPage.REDACT_TEXT_NONE);
  }

  /**
   * Apaga definitivamente. marks: [{ page, kind: "word", quads: [[8]…] } | { page, kind: "area", rect }]
   */
  function erase(a) {
    need();
    const byPage = new Map();
    for (const m of a.marks) { if (!byPage.has(m.page)) byPage.set(m.page, []); byPage.get(m.page).push(m); }
    const pagesChanged = [...byPage.keys()];
    op("Apagar", pagesChanged, () => {
      for (const [i, ms] of byPage) redactPage(P(i), ms, a.blackBoxes, false);
    });
    // conferência: nada de texto pode ter sobrado dentro das áreas apagadas
    const areas = [];
    for (const m of a.marks) {
      if (m.kind === "area") areas.push({ page: m.page, rect: normRect(m.rect) });
      else for (const q of (m.quads || [m.quad])) areas.push({ page: m.page, quad: bandOfQuad(q, 0.5, 0.2) });
    }
    return { pages: pagesChanged, count: a.marks.length, leftovers: textInAreas({ areas }), journal: journalState() };
  }

  // ------------------------------------------------------------------ substituir texto

  function baseFamily(f) {
    const n = String(f.name || "").toLowerCase();
    const bold = f.bold || /bold|black|heavy|semibold|demi/.test(n);
    const italic = f.italic || /italic|oblique/.test(n);
    const mono = f.mono || /courier|mono|consol/.test(n);
    const serif = !mono && !/sans/.test(n) && (f.serif || /times|serif|georgia|garamond|cambria|roman|minion|book/.test(n));
    return { font: mono ? "mono" : serif ? "serif" : "sans", bold: !!bold, italic: !!italic };
  }

  /**
   * Troca um trecho de texto por outro, em uma etapa.
   *  a.quads    quads das palavras escolhidas (mesma linha)
   *  a.origin   início da linha de base da 1ª palavra
   *  a.oldText  texto original (para ajustar a largura da fonte substituta)
   *  a.fontInfo { name, bold, italic, serif, mono }, a.size, a.color
   *  a.align    "left" ou "right" (qual ponta fica fixa)
   */
  function replaceText(a) {
    need();
    const quads = a.quads;
    if (!quads || !quads.length) fail("Nenhum texto escolhido.");
    const props = replacementProps(a);
    return op("Substituir texto", [a.page], () => {
      const pg = P(a.page);
      redactPage(pg, [{ kind: "word", quads }], false, true);
      if (!String(a.newText).trim()) return { id: 0, object: null };
      const an = pg.createAnnotation("FreeText");
      placeText(pg, an, props);
      return { id: an.getObject().asIndirect(), object: describe(an, 0) };
    });
  }

  /** Propriedades do texto novo que ocupa o lugar do antigo (fonte parecida, mesma largura de letra). */
  function replacementProps(a) {
    const quads = a.quads;
    const first = quads[0], last = quads[quads.length - 1];
    const ang = quadAngle(first), rad = ang * Math.PI / 180;
    const dir = [Math.cos(rad), -Math.sin(rad)];
    // largura original ao longo da linha de base
    const origW = (last[2] - first[0]) * dir[0] + (last[3] - first[1]) * dir[1];
    const fam = baseFamily(a.fontInfo || {});
    const rec = fontFor(fam.font, fam.bold, fam.italic);
    const size = a.size || 10;
    let hs = 1;
    const natural = measure(rec, a.oldText || "", size, 1);
    if (natural > 0 && origW > 0) { hs = origW / natural; if (Math.abs(hs - 1) < 0.03) hs = 1; hs = Math.max(0.7, Math.min(1.35, hs)); }
    const props = cleanTextProps({
      text: a.newText, font: fam.font, bold: fam.bold, italic: fam.italic, size, color: a.color || [0, 0, 0],
      hs, angle: Math.abs(ang) < 0.3 ? 0 : ang, pad: size * 0.12, repl: 1,
    }, "text");
    if (a.align === "right") {
      props.anchor = "br"; props.align = "left";
      props.px = a.origin[0] + dir[0] * origW; props.py = a.origin[1] + dir[1] * origW;
    } else {
      props.anchor = "bl"; props.px = a.origin[0]; props.py = a.origin[1];
    }
    return props;
  }

  /**
   * Busca e substitui todas as ocorrências (dentro de uma linha) em uma etapa só.
   * a: { query, newText, caseSensitive, pages? }  →  { count, pages, skipped }
   */
  function replaceAll(a) {
    need();
    const keepCase = !!a.caseSensitive;
    const needle = foldLine(String(a.query || "").trim(), keepCase).s.trim();
    if (!needle) fail("Digite o texto a procurar.");
    const n = pdf.countPages(), list = a.pages || Array.from({ length: n }, (_, k) => k);
    const byPage = new Map();
    let count = 0;
    for (const i of list) {
      if (i < 0 || i >= n) continue;
      const c = pageText(i), found = [];
      for (const ln of c.lines) {
        const key = keepCase ? "_fc" : "_f";
        const fl = ln[key] || (ln[key] = foldLine(ln.t, keepCase));
        let at = -1;
        while ((at = fl.s.indexOf(needle, at + 1)) >= 0) {
          const k0 = fl.map[at], k1 = fl.map[at + needle.length - 1], q = ln.q;
          const quad = [q[k0 * 8], q[k0 * 8 + 1], q[k1 * 8 + 2], q[k1 * 8 + 3], q[k0 * 8 + 4], q[k0 * 8 + 5], q[k1 * 8 + 6], q[k1 * 8 + 7]];
          const col = ln.c[k0];
          found.push({
            quads: [quad], origin: [ln.o[k0 * 2], ln.o[k0 * 2 + 1]], oldText: ln.t.slice(k0, k1 + 1),
            fontInfo: c.fonts[ln.f[k0]] || {}, size: ln.s[k0], color: [(col >> 16 & 255) / 255, (col >> 8 & 255) / 255, (col & 255) / 255],
            newText: String(a.newText == null ? "" : a.newText),
          });
          at += needle.length - 1;
        }
      }
      if (found.length) { byPage.set(i, found); count += found.length; }
    }
    if (!count) return { count: 0, pages: [] };
    if (count > 3000) fail("São " + count + " ocorrências. Restrinja a busca (no máximo 3000 de uma vez).");
    const pages = [...byPage.keys()];
    const prepared = new Map();
    for (const [i, hits] of byPage) prepared.set(i, hits.map((h) => replacementProps(h)));
    op("Substituir todos", pages, () => {
      for (const [i, hits] of byPage) {
        const pg = P(i);
        redactPage(pg, hits.map((h) => ({ kind: "word", quads: h.quads })), false, true);
        if (!String(a.newText || "").trim()) continue;
        for (const props of prepared.get(i)) placeText(pg, pg.createAnnotation("FreeText"), props);
      }
    });
    return { count, pages };
  }

  // ------------------------------------------------------------------ linhas em branco

  function pageContentString(obj) {
    const c = obj.get("Contents"), parts = [];
    if (c.isArray()) { for (let k = 0; k < c.length; k++) parts.push(c.get(k).readStream().asString()); }
    else if (c.isStream()) parts.push(c.readStream().asString());
    return parts.join("\n");
  }

  /**
   * Acompanha o deslocamento do conteúdo: anotações com centro acima de A ficam onde estão,
   * as que têm centro entre A e B (faixa removida) são excluídas e as demais descem `dy` pt.
   */
  function shiftAnnots(pg, A, B, dy) {
    const list = pg.getAnnotations(), remove = [];
    for (const an of list) {
      const b = an.getBounds(), cy = (b[1] + b[3]) / 2;
      if (cy < A) continue;
      if (cy < B) { remove.push(an); continue; }
      const o = an.getObject();
      // no espaço do PDF (y para cima) o deslocamento é -dy; só páginas sem rotação chegam aqui
      const bump = (arr, odd) => { for (let k = 0; k < arr.length; k++) if ((k % 2 === 1) === odd) arr.put(k, pdf.newReal(arr.get(k).asNumber() - dy)); };
      for (const key of ["Rect", "QuadPoints", "L", "Vertices", "CL"]) { const arr = o.get(key); if (arr && arr.isArray()) bump(arr, true); }
      const ink = o.get("InkList");
      if (ink && ink.isArray()) for (let k = 0; k < ink.length; k++) { const s = ink.get(k); if (s.isArray()) bump(s, true); }
      const data = readMark(an);
      if (data && data.py != null) { data.py += dy; writeMark(an, data); }
    }
    for (const an of remove) pg.deleteAnnotation(an);
  }

  /**
   * Insere ou remove uma faixa horizontal.
   *  mode "insert": abre `height` pt em branco a partir de y = at (o que está abaixo desce)
   *  mode "remove": apaga a faixa [at, at + height] e sobe o que está abaixo
   *  resize: ajusta a altura da página
   */
  function shiftContent(a) {
    need();
    const i = a.page, insert = a.mode === "insert", hgt = Math.abs(a.height);
    if (!(hgt >= 0.5)) fail("Altura inválida.");
    return op(insert ? "Inserir linha em branco" : "Remover linhas", "all", () => {
      const page = P(i), obj = page.getObject();
      if (pageRotation(page) !== 0) fail("Esta ferramenta não funciona em página girada. Gire a página para 0°, edite e gire de volta.");
      let bx = obj.getInheritable("CropBox");
      if (!bx || !bx.isArray()) bx = obj.getInheritable("MediaBox");
      const v = [0, 1, 2, 3].map((k) => bx.get(k).asNumber());
      const box = [Math.min(v[0], v[2]), Math.min(v[1], v[3]), Math.max(v[0], v[2]), Math.max(v[1], v[3])];
      const top = box[3], W = box[2] - box[0], H = box[3] - box[1];
      const A = Math.max(0, Math.min(H, a.at)), B = insert ? A : Math.max(A, Math.min(H, a.at + hgt));

      // Cada caractere fica inteiro de um lado do corte, decidido pelo seu centro:
      // acima de A fica na parte de cima; de B para baixo, na parte de baixo; entre A e B é removido.
      // CT e CB são os limites reais das duas partes (uma linha de texto nunca é cortada ao meio).
      const chars = pageChars(page);
      let CT = A, CB = B;
      for (const c of chars) {
        const r = rectOfQuad(c.q); c.top = r[1]; c.bot = r[3];
        if (c.cy < A) { if (c.bot > CT) CT = c.bot; }
        else if (c.cy >= B) { if (c.top < CB) CB = c.top; }
      }
      // deslocamento da parte de baixo (pt, para baixo): inserir desce `hgt`; remover sobe até encostar
      const delta = insert ? hgt : -Math.max(0, CB - CT);
      const removedText = insert ? 0 : chars.filter((c) => c.cy >= A && c.cy < B).length;

      const tiny = (c) => { const e = Math.max(0.15, c.s * 0.03); return [c.cx - e, c.cy - e, c.cx + e, c.cy + e]; };
      const cutCopy = (pg, textRects, areaRect) => {
        for (const r of textRects) addRedact(pg, r);
        pg.applyRedactions(false, PDFPage.REDACT_IMAGE_NONE, PDFPage.REDACT_LINE_ART_NONE, PDFPage.REDACT_TEXT_REMOVE);
        addRedact(pg, areaRect);
        pg.applyRedactions(false, PDFPage.REDACT_IMAGE_PIXELS, PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED, PDFPage.REDACT_TEXT_NONE);
      };
      // parte de cima: sai tudo cujo centro está de A para baixo
      const topRects = [[-5, CT + 0.05, W + 5, H + 5]];
      for (const c of chars) if (c.cy >= A && c.bot - 0.1 * (c.bot - c.top) < CT + 0.4) topRects.push(tiny(c));
      // parte de baixo: sai tudo cujo centro está acima de B
      const botRects = [[-5, -5, W + 5, CB - 0.05]];
      for (const c of chars) if (c.cy < B && c.top + 0.1 * (c.bot - c.top) > CB - 0.4) botRects.push(tiny(c));

      const n0 = pdf.countPages();
      pdf.graftPage(-1, pdf, i); pdf.graftPage(-1, pdf, i);
      const c1 = pdf.loadPage(n0), c2 = pdf.loadPage(n0 + 1);
      let f1, f2;
      try {
        cutCopy(c1, topRects, [-5, CT, W + 5, H + 5]);
        cutCopy(c2, botRects, [-5, -5, W + 5, CB]);
        const form = (pg) => {
          const o = pg.getObject();
          return pdf.addStream(pageContentString(o), { Type: "XObject", Subtype: "Form", BBox: box, Resources: o.getInheritable("Resources") });
        };
        f1 = form(c1); f2 = form(c2);
      } finally { c1.destroy(); c2.destroy(); }
      pdf.deletePage(n0 + 1); pdf.deletePage(n0);

      // Nova página: a parte de cima recortada em CT e a de baixo deslocada, recortada onde passa a começar.
      // Os recortes ("re W n") estão nas coordenadas finais da página (o PDF usa y para cima).
      const res = pdf.newDictionary(), xo = pdf.newDictionary();
      xo.put("Fm0", f1); xo.put("Fm1", f2); res.put("XObject", xo);
      const f = (x) => x.toFixed(3);
      const low = box[1] - Math.max(0, delta) - 1, upper = top - CB - delta;
      const stream =
        `q ${f(box[0])} ${f(top - CT)} ${f(W)} ${f(CT + 1)} re W n /Fm0 Do Q\n` +
        `q ${f(box[0])} ${f(low)} ${f(W)} ${f(upper - low)} re W n 1 0 0 1 0 ${f(-delta)} cm /Fm1 Do Q\n`;
      shiftAnnots(page, A, B, delta);
      obj.put("Resources", res);
      obj.put("Contents", pdf.addStream(stream, {}));
      if (a.resize) {
        const arr = pdf.newArray();
        for (const x of [box[0], box[1] - delta, box[2], box[3]]) arr.push(pdf.newReal(x));
        obj.put("MediaBox", arr); obj.put("CropBox", arr);
      }
      return { page: i, delta, removedText };
    });
  }

  // ------------------------------------------------------------------ páginas

  function pageOp(a) {
    need();
    const n = pdf.countPages();
    const list = (a.pages || []).filter((i) => i >= 0 && i < n);
    switch (a.op) {
      case "rotate":
        return op(list.length > 1 ? "Girar páginas" : "Girar página", "all", () => {
          for (const i of list) {
            const o = pdf.findPage(i), r = o.getInheritable("Rotate"), cur = r && r.isNumber() ? r.asNumber() : 0;
            o.put("Rotate", pdf.newInteger((((cur + a.angle) % 360) + 360) % 360));
          }
        });
      case "delete":
        if (list.length >= n) fail("O PDF precisa ficar com ao menos uma página.");
        return op(list.length > 1 ? "Excluir páginas" : "Excluir página", "all", () => {
          for (const i of [...list].sort((x, y) => y - x)) pdf.deletePage(i);
        });
      case "duplicate":
        return op("Duplicar página", "all", () => { pdf.graftPage(list[0] + 1, pdf, list[0]); });
      case "reorder":
        if (!a.order || a.order.length !== n) fail("Ordem de páginas inválida.");
        return op("Reordenar páginas", "all", () => { pdf.rearrangePages(a.order); });
      case "blank":
        return op("Inserir página em branco", "all", () => {
          const at = Math.max(0, Math.min(n, a.at));
          const ref = pdf.loadPage(Math.max(0, Math.min(n - 1, at - 1)));
          let w, h;
          try { const b = ref.getBounds(); w = b[2] - b[0]; h = b[3] - b[1]; } finally { ref.destroy(); }
          pdf.insertPage(at, pdf.addPage([0, 0, w, h], 0, pdf.newDictionary(), ""));
        });
      default:
        fail("Operação de página desconhecida.");
    }
  }

  /** Insere as páginas de outro PDF a partir da posição `at` (-1 = no fim). */
  function merge(a) {
    need();
    let other;
    try { other = mupdf.Document.openDocument(a.bytes, "application/pdf").asPDF(); } catch (e) { other = null; }
    if (!other) fail("O arquivo escolhido não é um PDF válido.");
    if (other.needsPassword()) { other.destroy(); fail("O PDF escolhido é protegido por senha. Abra-o sozinho primeiro e salve uma cópia."); }
    try {
      const m = other.countPages(), n = pdf.countPages();
      const at = a.at == null || a.at < 0 ? n : Math.min(n, a.at);
      op("Juntar PDF", "all", () => {
        const map = pdf.newGraftMap();
        for (let k = 0; k < m; k++) map.graftPage(at + k, other, k);
      });
      return { added: m, at };
    } finally { other.destroy(); }
  }

  /** Copia as páginas indicadas para um PDF novo e devolve os bytes. */
  function extract(a) {
    need();
    invalidate(null);
    const out = new mupdf.PDFDocument();
    try {
      const map = out.newGraftMap();
      for (const i of a.pages) map.graftPage(-1, pdf, i);
      const buf = out.saveToBuffer("garbage=deduplicate,compress");
      const bytes = buf.asUint8Array().slice();
      buf.destroy();
      return { bytes, count: a.pages.length };
    } finally { out.destroy(); }
  }

  // ------------------------------------------------------------------ salvar

  /** Incorpora ao conteúdo das páginas só os objetos criados pelo editor; o resto fica intacto. */
  /** Tira do documento os objetos do editor que estão nas camadas indicadas. */
  function dropLayers(doc, layers) {
    const set = new Set(layers);
    let n = 0;
    for (let i = 0; i < doc.countPages(); i++) {
      const po = doc.findPage(i), an = po.get("Annots");
      if (!an || !an.isArray() || an.length === 0) continue;
      const keep = doc.newArray();
      for (let j = 0; j < an.length; j++) {
        const o = an.get(j), mk = o.get(MARK);
        let lay = null;
        if (mk && mk.isString()) { try { lay = JSON.parse(mk.asString()).layer || "Geral"; } catch (e) { lay = null; } }
        if (lay && set.has(lay)) n++; else keep.push(o);
      }
      po.put("Annots", keep);
    }
    return n;
  }

  function bakeOurs(doc) {
    const n = doc.countPages(), restore = [];
    let ours = 0;
    for (let i = 0; i < n; i++) {
      const po = doc.findPage(i), an = po.get("Annots");
      if (!an || !an.isArray() || an.length === 0) continue;
      const mine = doc.newArray(), others = [];
      for (let j = 0; j < an.length; j++) {
        const o = an.get(j), mk = o.get(MARK);
        if (mk && !mk.isNull()) { mine.push(o); ours++; } else others.push(o);
      }
      po.put("Annots", mine);
      restore.push([i, others]);
    }
    if (ours) doc.bake(true, false);
    for (const [i, others] of restore) {
      if (!others.length) continue;
      const po = doc.findPage(i);
      let an = po.get("Annots");
      if (!an || !an.isArray()) { po.put("Annots", doc.newArray()); an = po.get("Annots"); }
      for (const o of others) an.push(o);
    }
    return ours;
  }

  function countOurs() {
    let n = 0;
    for (let i = 0; i < pdf.countPages(); i++) {
      const an = pdf.findPage(i).get("Annots");
      if (!an || !an.isArray()) continue;
      for (let j = 0; j < an.length; j++) { const mk = an.get(j).get(MARK); if (mk && !mk.isNull()) n++; }
    }
    return n;
  }

  /** Carimbos, marcas e equipamentos colocados pelo editor, agrupados: [{ key, kind, label, n, pages }]. */
  function countPlaced() {
    const map = new Map();
    for (let i = 0; i < pdf.countPages(); i++) {
      const an = pdf.findPage(i).get("Annots");
      if (!an || !an.isArray()) continue;
      for (let j = 0; j < an.length; j++) {
        const mk = an.get(j).get(MARK);
        if (!mk || !mk.isString()) continue;
        let d; try { d = JSON.parse(mk.asString()); } catch (e) { continue; }
        let key, kind, label;
        if (d.k === "stamp") { key = "s:" + d.text; kind = "stamp"; label = d.text; }
        else if (d.k === "image" && d.eq) { key = "e:" + d.eq; kind = "equip"; label = d.eq; }
        else if (d.k === "image" && d.layer === "Marcas") { key = "m:" + d.name; kind = "mark"; label = d.name; }
        else continue;
        let g = map.get(key);
        if (!g) { g = { key, kind, label, n: 0, pages: [] }; map.set(key, g); }
        g.n++;
        if (!g.pages.includes(i + 1)) g.pages.push(i + 1);
      }
    }
    return [...map.values()];
  }

  /** Senha aceita no Salvar com senha: caracteres visíveis do teclado sem acento, menos a vírgula. */
  const PASSWORD_OK = /^[\x21-\x2B\x2D-\x7E]{4,64}$/;

  /**
   * Gera o PDF final. flatten: incorpora os objetos do editor; cleanMeta: limpa autor, título etc.;
   * password: protege o arquivo com essa senha (sem ela, o arquivo sai sem senha, mesmo que o original tivesse).
   * Trabalha numa cópia, então o documento aberto (e o histórico) não mudam.
   */
  function exportDoc(a) {
    need();
    a = a || {};
    invalidate(null);
    const rawBuf = pdf.saveToBuffer(wasEncrypted ? "encrypt=none" : "");
    let copy;
    try { copy = new mupdf.PDFDocument(rawBuf.asUint8Array().slice()); } finally { rawBuf.destroy(); }
    try {
      let baked = 0, dropped = 0;
      if (a.dropLayers && a.dropLayers.length) dropped = dropLayers(copy, a.dropLayers);
      if (a.flatten !== false) baked = bakeOurs(copy);
      if (a.cleanMeta) {
        for (const k of ["Title", "Author", "Subject", "Keywords", "Creator", "Producer"]) { try { copy.setMetaData("info:" + k, ""); } catch (e) { /* segue */ } }
        try { copy.getTrailer().get("Root").delete("Metadata"); } catch (e) { /* segue */ }
      }
      try { copy.subsetFonts(); } catch (e) { /* segue sem reduzir as fontes */ }
      let opts = "garbage=deduplicate,compress";
      if (a.password != null) {
        // Salvar com senha: AES de 256 bits; a mesma senha abre e libera tudo. As opções do MuPDF são separadas por vírgula,
        // por isso a senha não pode ter vírgula (nem espaço ou acento, para ser digitada igual em qualquer leitor de PDF).
        const pw = String(a.password);
        if (!PASSWORD_OK.test(pw)) fail("Senha não aceita: use de 4 a 64 letras sem acento, números ou símbolos, sem espaço e sem vírgula.");
        opts += ",encrypt=aes-256,user-password=" + pw + ",owner-password=" + pw;
      }
      const buf = copy.saveToBuffer(opts);
      const bytes = buf.asUint8Array().slice();
      buf.destroy();
      return { bytes, baked, dropped, pages: copy.countPages(), locked: a.password != null };
    } finally { copy.destroy(); }
  }

  // ------------------------------------------------------------------ reduzir o tamanho do PDF (Salvar › Reduzir o tamanho)

  /**
   * Reduz o PDF sem deixar de ser PDF. `step` nulo: só recompacta (nada muda na folha). Com `step = { dpi, q, requant }`:
   * as fotos e imagens que estão na folha com mais de `dpi` pontos por polegada são diminuídas até esse valor e gravadas em
   * JPEG de qualidade `q`; `requant` regrava também as que já são JPEG e não precisam diminuir. Textos e desenhos em linha
   * não são tocados. Ficam como estão: imagens de 1 bit (digitalização em preto e branco), máscaras, cores especiais (CMYK
   * etc.), imagens pequenas e as que não diminuiriam. A transparência (SMask) é mantida.
   * O tamanho na folha vem de desenhar cada página num aparelho que só anota as imagens.
   */
  const SHRINK_SAVE = "garbage=deduplicate,compress,compress-fonts,compress-images,objstms";
  function shrinkOnce(bytes, step) {
    const doc = new mupdf.PDFDocument(bytes.slice());
    const st = { images: 0, eligible: 0, changed: 0, before: 0, after: 0, skipped: {} };
    const skip = (why) => { st.skipped[why] = (st.skipped[why] || 0) + 1; };
    try {
      if (step) {
        const list = [], byPtr = new Map(), bySig = new Map();
        const n = doc.countObjects();
        for (let i = 1; i < n; i++) {
          let o;
          try { o = doc.newIndirect(i); if (!o.isStream()) continue; const s = o.get("Subtype"); if (!s || !s.isName() || s.asName() !== "Image") continue; } catch (e) { continue; }
          let img; try { img = doc.loadImage(o); } catch (e) { continue; }
          const it = { o, img, W: img.getWidth(), H: img.getHeight(), w: 0, h: 0 };
          list.push(it); byPtr.set(img.pointer, it);
          const sig = it.W + "x" + it.H; (bySig.get(sig) || bySig.set(sig, []).get(sig)).push(it);
        }
        st.images = list.length;
        const seen = (image, ctm) => {
          const w = Math.hypot(ctm[0], ctm[1]), h = Math.hypot(ctm[2], ctm[3]);
          const hit = byPtr.get(image.pointer), all = hit ? [hit] : bySig.get(image.getWidth() + "x" + image.getHeight()) || [];
          for (const it of all) { if (w > it.w) it.w = w; if (h > it.h) it.h = h; }
        };
        const dev = new mupdf.Device({ fillImage: (image, ctm) => seen(image, ctm) });
        const np = doc.countPages();
        for (let p = 0; p < np; p++) { try { const pg = doc.loadPage(p); pg.run(dev, mupdf.Matrix.identity); pg.destroy(); } catch (e) { /* segue */ } }
        try { dev.close(); } catch (e) { /* segue */ }
        for (const it of list) {
          try {
            const { o, img, W, H } = it;
            if (!(it.w > 0 && it.h > 0)) { skip("sem uso nas folhas"); continue; }
            if (img.getImageMask() || img.getBitsPerComponent() === 1) { skip("1 bit"); continue; }
            const mk = o.get("Mask"); if (mk && mk.isArray()) { skip("cor transparente"); continue; }
            const raw = o.readRawStream(), rawLen = raw.getLength(); raw.destroy();
            if (W * H < 200 * 200 || rawLen < 12000) { skip("pequena"); continue; }
            const f = o.get("Filter"), fname = f && f.isName() ? f.asName() : f && f.isArray() && f.length === 1 ? f.get(0).asName() : f && f.isArray() ? "varios" : "";
            const isJpeg = fname === "DCTDecode" || fname === "JPXDecode";
            const dpi = Math.max(W / (it.w / 72), H / (it.h / 72));
            let k = Math.min(1, step.dpi / dpi); if (k > 0.9) k = 1;
            if (k === 1 && isJpeg && !step.requant) { skip("já está boa"); continue; }
            st.eligible++;
            let pix = img.toPixmap();
            let cs = pix.getColorSpace();
            if (pix.getAlpha() || !cs || !(cs.isGray() || cs.isRGB())) { pix.destroy(); skip("cor especial"); st.eligible--; continue; }
            let out = pix;
            if (k < 1) {
              const w2 = Math.max(1, Math.round(W * k)), h2 = Math.max(1, Math.round(H * k));
              const base = new mupdf.Image(pix);
              out = new mupdf.Pixmap(cs, [0, 0, w2, h2], false); out.clear(255);
              const dd = new mupdf.DrawDevice(mupdf.Matrix.identity, out);
              dd.fillImage(base, [w2, 0, 0, h2, 0, 0], 1); dd.close(); dd.destroy(); base.destroy(); pix.destroy();
            }
            const jpg = out.asJPEG(step.q, false), w2 = out.getWidth(), h2 = out.getHeight(), gray = cs.isGray();
            out.destroy();
            if (jpg.length > rawLen * 0.9) { skip("não diminui"); continue; }
            const d = doc.newDictionary();
            d.put("Type", doc.newName("XObject")); d.put("Subtype", doc.newName("Image"));
            d.put("Width", w2); d.put("Height", h2); d.put("BitsPerComponent", 8);
            d.put("ColorSpace", doc.newName(gray ? "DeviceGray" : "DeviceRGB")); d.put("Filter", doc.newName("DCTDecode"));
            for (const key of ["SMask", "Mask", "OC", "Interpolate", "StructParent"]) { const v = o.get(key); if (v && !v.isNull()) d.put(key, v); }
            o.writeObject(d); o.writeRawStream(jpg);
            st.changed++; st.before += rawLen; st.after += jpg.length;
          } catch (e) { skip("erro: " + (e && e.message)); }
        }
        for (const it of list) { try { it.img.destroy(); } catch (e) { /* segue */ } }
      }
      try { doc.subsetFonts(); } catch (e) { /* segue */ }
      const buf = doc.saveToBuffer(SHRINK_SAVE), outBytes = buf.asUint8Array().slice(); buf.destroy();
      return { bytes: outBytes, st };
    } finally { doc.destroy(); }
  }
  const Shrink = { src: null, best: null, info: null };
  /** Tem assinatura digital? (reduzir invalida a assinatura) */
  function shrinkInfo() {
    need();
    let signed = false;
    try {
      const n = pdf.countObjects();
      for (let i = 1; i < n && !signed; i++) {
        try { const o = pdf.newIndirect(i); if (!o.isDictionary()) continue; const ft = o.get("FT"); if (ft && ft.isName() && ft.asName() === "Sig") { const v = o.get("V"); if (v && !v.isNull()) signed = true; } } catch (e) { /* segue */ }
      }
    } catch (e) { /* segue */ }
    return { signed };
  }
  /** Prepara o PDF como no Salvar e guarda para as tentativas de redução. */
  function shrinkStart(a) {
    const out = exportDoc(a);
    Shrink.src = out.bytes; Shrink.best = null;
    Shrink.info = { baked: out.baked, dropped: out.dropped, pages: out.pages };
    return { size: out.bytes.length, baked: out.baked, dropped: out.dropped };
  }
  /** Uma tentativa; fica guardada a menor até agora. */
  function shrinkStep(a) {
    if (!Shrink.src) throw new Error("Nada para reduzir.");
    const r = shrinkOnce(Shrink.src, (a && a.step) || null);
    if (!Shrink.best || r.bytes.length < Shrink.best.bytes.length) Shrink.best = { bytes: r.bytes, step: (a && a.step) || null, st: r.st };
    return { size: r.bytes.length, st: r.st };
  }
  /** Entrega o menor resultado (ou o PDF como estava, se nada diminuiu) e solta a memória. */
  function shrinkTake() {
    if (!Shrink.src) throw new Error("Nada para reduzir.");
    const b = Shrink.best && Shrink.best.bytes.length < Shrink.src.length ? Shrink.best : { bytes: Shrink.src, step: null, st: null };
    const out = Object.assign({ bytes: b.bytes, step: b.step, st: b.st }, Shrink.info);
    Shrink.src = null; Shrink.best = null; Shrink.info = null;
    return out;
  }
  function shrinkCancel() { Shrink.src = null; Shrink.best = null; Shrink.info = null; return true; }

  // ------------------------------------------------------------------ desenhos iguais (Contar › Achar iguais)

  const geomCache = new Map();   // índice -> { segs: Float64Array [x1,y1,x2,y2,…], subs: [{ b:[x0,y0,x1,y1], s0, s1 }] }
  const GEOM_MAX = 3000000;      // segmentos por folha (acima disso a folha é pesada demais para procurar)

  /** Linhas do conteúdo da folha (traços e preenchimentos); curvas viram pequenos segmentos. */
  function pageGeom(i) {
    let g = geomCache.get(i);
    if (g) return g;
    const segs = [], subs = [], fills = [], segC = [], colors = [], colorIdx = new Map();   // segC: cor de cada segmento (índice em colors)
    const colorNo = (k) => { let n = colorIdx.get(k); if (n == null) { n = colors.length; colors.push(k); colorIdx.set(k, n); } return n; };
    const tagColor = (s0, key) => { const n = colorNo(key); for (let k = s0 / 4; k < segs.length / 4; k++) segC[k] = n; };   // fills: { b, a (área), c (cor) } de cada preenchimento
    let cur = null, cx = 0, cy = 0, sx = 0, sy = 0, tooBig = false;
    const endSub = () => { if (cur) { cur.s1 = segs.length / 4; if (cur.s1 > cur.s0) subs.push(cur); cur = null; } };
    const startSub = (x, y) => { endSub(); cur = { b: [x, y, x, y], s0: segs.length / 4, s1: 0 }; };
    const seg = (x1, y1, x2, y2) => {
      if (x1 === x2 && y1 === y2) return;
      if (segs.length >= GEOM_MAX * 4) { tooBig = true; return; }
      if (!cur) startSub(x1, y1);
      segs.push(x1, y1, x2, y2);
      const b = cur.b;
      if (x2 < b[0]) b[0] = x2; if (x2 > b[2]) b[2] = x2; if (y2 < b[1]) b[1] = y2; if (y2 > b[3]) b[3] = y2;
    };
    function addPath(path, m) {
      const tp = (x, y) => [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]];
      cur = null;
      path.walk({
        moveTo(x, y) { [x, y] = tp(x, y); startSub(x, y); cx = sx = x; cy = sy = y; },
        lineTo(x, y) { [x, y] = tp(x, y); seg(cx, cy, x, y); cx = x; cy = y; },
        curveTo(x1, y1, x2, y2, x3, y3) {
          [x1, y1] = tp(x1, y1); [x2, y2] = tp(x2, y2); [x3, y3] = tp(x3, y3);
          const len = Math.hypot(x1 - cx, y1 - cy) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
          const n = Math.max(4, Math.min(32, Math.ceil(len / 2)));
          let px = cx, py = cy;
          for (let k = 1; k <= n; k++) {
            const t = k / n, u = 1 - t;
            const x = u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
            const y = u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
            seg(px, py, x, y); px = x; py = y;
          }
          cx = x3; cy = y3;
        },
        closePath() { seg(cx, cy, sx, sy); cx = sx; cy = sy; },
      });
      endSub();
    }
    const colorKey = (cs, color) => {
      try { const n = cs ? cs.getNumberOfComponents() : color.length; return n + ":" + Array.from(color).slice(0, n).map((v) => Math.round(v * 20)).join(","); } catch (e) { return "?"; }
    };
    const dev = new mupdf.Device({
      fillPath(path, evenOdd, ctm, cs, color) {
        const s0 = segs.length;
        addPath(path, ctm);
        if (segs.length === s0) return;
        tagColor(s0, colorKey(cs, color));
        // fundo branco (máscara) não aparece no papel: não conta como preenchimento
        try {
          const n = cs ? cs.getNumberOfComponents() : color.length;
          if (n === 4 ? Array.from(color).every((v) => v <= 0.05) : Array.from(color).slice(0, n).every((v) => v >= 0.95)) return;
        } catch (e) { /* cor desconhecida: conta */ }
        // área (fórmula do laço) e caixa do que foi preenchido
        let a = 0;
        const b = [Infinity, Infinity, -Infinity, -Infinity];
        for (let k = s0; k < segs.length; k += 4) {
          const x1 = segs[k], y1 = segs[k + 1], x2 = segs[k + 2], y2 = segs[k + 3];
          a += x1 * y2 - x2 * y1;
          if (x1 < b[0]) b[0] = x1; if (x1 > b[2]) b[2] = x1; if (y1 < b[1]) b[1] = y1; if (y1 > b[3]) b[3] = y1;
          if (x2 < b[0]) b[0] = x2; if (x2 > b[2]) b[2] = x2; if (y2 < b[1]) b[1] = y2; if (y2 > b[3]) b[3] = y2;
        }
        fills.push({ b, a: Math.abs(a) / 2, c: colorKey(cs, color) });
      },
      strokePath(path, stroke, ctm, cs, color) { const s0 = segs.length; addPath(path, ctm); if (segs.length > s0) tagColor(s0, colorKey(cs, color)); },
    });
    try { getList(i).run(dev, IDENT); dev.close(); } finally { dev.destroy(); }
    g = { segs: Float64Array.from(segs), subs, fills, segC: Int32Array.from(segC), colors, tooBig };
    geomCache.set(i, g);
    while (geomCache.size > 2) geomCache.delete(geomCache.keys().next().value);
    return g;
  }

  /**
   * Grade de busca: célula → índices dos segmentos que passam por ela.
   * Linhas longas (paredes, malhas, hachuras) vão para uma grade de células 32× maiores: na grade fina
   * elas ocupariam milhares de células cada uma (lento e com muita memória numa prancha A0).
   * É montada aos poucos (gridAdd), para a procura poder parar e perguntar no meio.
   */
  function gridNew(cs) { return { cs, fine: new Map(), cs2: cs * 32, coarse: new Map() }; }
  function gridAdd(G, segs, s) {
    const x1 = segs[4 * s], y1 = segs[4 * s + 1], x2 = segs[4 * s + 2], y2 = segs[4 * s + 3];
    const len = Math.hypot(x2 - x1, y2 - y1), long = len > 8 * G.cs;
    const cs = long ? G.cs2 : G.cs, grid = long ? G.coarse : G.fine;
    const steps = Math.max(1, Math.ceil(len / (cs / 2)));
    let last = NaN;
    for (let k = 0; k <= steps; k++) {
      const key = Math.floor((x1 + (x2 - x1) * k / steps) / cs) * 65536 + Math.floor((y1 + (y2 - y1) * k / steps) / cs);
      if (key === last) continue;
      last = key;
      const a = grid.get(key);
      if (a) { if (a[a.length - 1] !== s) a.push(s); } else grid.set(key, [s]);
    }
  }
  function segGrid(segs, n, cs) { const G = gridNew(cs); for (let s = 0; s < n; s++) gridAdd(G, segs, s); return G; }
  function distSeg(px, py, segs, s) {
    const x1 = segs[4 * s], y1 = segs[4 * s + 1], dx = segs[4 * s + 2] - x1, dy = segs[4 * s + 3] - y1;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
  }
  function nearIn(grid, cs, segs, px, py, tol) {
    const ax = Math.floor((px - tol) / cs), bx = Math.floor((px + tol) / cs);
    const ay = Math.floor((py - tol) / cs), by = Math.floor((py + tol) / cs);
    for (let gx = ax; gx <= bx; gx++) for (let gy = ay; gy <= by; gy++) {
      const a = grid.get(gx * 65536 + gy);
      if (a) for (const s of a) if (distSeg(px, py, segs, s) <= tol) return true;
    }
    return false;
  }
  function nearSeg(G, segs, px, py, tol) {
    if (G.occ) {   // atalho: célula vazia no mapa de ocupação = nenhuma linha perto
      const ox = Math.floor((px - G.ox) / G.oc), oy = Math.floor((py - G.oy) / G.oc);
      if (ox < 0 || oy < 0 || ox >= G.ow || oy >= G.oh || !G.occ[oy * G.ow + ox]) return false;
    }
    return nearIn(G.fine, G.cs, segs, px, py, tol) || (G.coarse.size > 0 && nearIn(G.coarse, G.cs2, segs, px, py, tol));
  }
  /** Prepara o mapa de ocupação (células >= tol) para a área [x0,y0,x1,y1]. */
  function occNew(G, b, tol) {
    let oc = tol;
    const area = (b[2] - b[0] + 2) * (b[3] - b[1] + 2);
    if (area / (oc * oc) > 40e6) oc = Math.sqrt(area / 40e6);
    G.oc = oc; G.ox = b[0] - oc; G.oy = b[1] - oc;
    G.ow = Math.ceil((b[2] - b[0]) / oc) + 3; G.oh = Math.ceil((b[3] - b[1]) / oc) + 3;
    G.occW = new Uint8Array(G.ow * G.oh);
  }
  function occAdd(G, segs, s) {
    const x1 = segs[4 * s], y1 = segs[4 * s + 1], x2 = segs[4 * s + 2], y2 = segs[4 * s + 3], oc = G.oc, M = G.occW, W = G.ow, H = G.oh;
    const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (oc / 2)));
    let last = -1;
    for (let k = 0; k <= steps; k++) {
      const cx = Math.floor((x1 + (x2 - x1) * k / steps - G.ox) / oc), cy = Math.floor((y1 + (y2 - y1) * k / steps - G.oy) / oc);
      const key = cy * W + cx;
      if (key === last) continue;
      last = key;
      for (let dy = -1; dy <= 1; dy++) { const yy = cy + dy; if (yy < 0 || yy >= H) continue; for (let dx = -1; dx <= 1; dx++) { const xx = cx + dx; if (xx >= 0 && xx < W) M[yy * W + xx] = 1; } }
    }
  }
  /**
   * Pontos ao longo dos segmentos, um a cada `step` de comprimento (contando seguido de um segmento para o outro).
   * Assim cada parte do desenho pesa pelo tamanho do traço: plantas do CAD vêm com o desenho quebrado em centenas
   * de pedacinhos (o círculo, o preenchimento, a caixinha da tomada) e, contando por pedaço, a caixinha cheia de
   * detalhe pesava mais que o círculo inteiro.
   */
  function samplePts(segs, idx, step) {
    const out = [];
    let rem = step / 2;
    for (const s of idx) {
      const x1 = segs[4 * s], y1 = segs[4 * s + 1], x2 = segs[4 * s + 2], y2 = segs[4 * s + 3];
      const L = Math.hypot(x2 - x1, y2 - y1);
      let d = rem;
      for (; d <= L; d += step) { const t = L ? d / L : 0; out.push(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t); }
      rem = d - L;
    }
    return out;
  }

  // os 8 jeitos de colocar um desenho: 4 giros, com e sem espelho. [a,b,c,d]: (x,y) → (a·x + c·y, b·x + d·y)
  const ORIENT = [
    { m: [1, 0, 0, 1], rot: 0, mir: false }, { m: [0, 1, -1, 0], rot: 90, mir: false },
    { m: [-1, 0, 0, -1], rot: 180, mir: false }, { m: [0, -1, 1, 0], rot: 270, mir: false },
    { m: [-1, 0, 0, 1], rot: 0, mir: true }, { m: [0, -1, -1, 0], rot: 90, mir: true },
    { m: [1, 0, 0, -1], rot: 180, mir: true }, { m: [0, 1, 1, 0], rot: 270, mir: true },
  ];

  /** Ângulos (entre 0 e 90, sem contar 0) em que estão as linhas longas da folha, ex.: [45] numa ala girada. */
  /** Segmentos do desenho da folha dentro de um retângulo (para o croqui encaixar nas linhas da planta). */
  function segsNear(i, rect, max) {
    need();
    const g = pageGeom(i), S = g.segs, n = S.length / 4, out = [], lim = max || 3000;
    const [x0, y0, x1, y1] = rect;
    for (let k = 0; k < n && out.length < lim; k++) {
      const a = S[4 * k], b = S[4 * k + 1], c = S[4 * k + 2], d = S[4 * k + 3];
      if (Math.max(a, c) < x0 || Math.min(a, c) > x1 || Math.max(b, d) < y0 || Math.min(b, d) > y1) continue;
      if (Math.hypot(c - a, d - b) < 0.8) continue;
      out.push([a, b, c, d]);
    }
    return { segs: out, full: out.length >= lim };
  }

  function pageAngles(i) {
    need();
    const g = pageGeom(i), segs = g.segs, n = segs.length / 4, hist = new Float64Array(90);
    let total = 0;
    for (let s = 0; s < n; s++) {
      const dx = segs[4 * s + 2] - segs[4 * s], dy = segs[4 * s + 3] - segs[4 * s + 1], L = Math.hypot(dx, dy);
      if (L < 20) continue;
      let a = Math.atan2(dy, dx) * 180 / Math.PI; a = ((a % 90) + 90) % 90;
      hist[Math.round(a) % 90] += L; total += L;
    }
    const out = [];
    for (let a = 3; a <= 87; a++) {
      const w = hist[a - 1] + hist[a] + hist[a + 1];
      if (w > total * 0.04 && hist[a] >= hist[a - 1] && hist[a] >= hist[a + 1]) out.push(a);
    }
    return out;
  }

  /**
   * Acha na folha os desenhos iguais ao que está dentro de `rect` (o exemplo), inclusive girados e espelhados.
   * Compara a forma das linhas (não a imagem). O próprio exemplo também volta na lista.
   * A procura anda em pedaços, para a tela mostrar o andamento e poder perguntar se continua:
   *   similarBegin(i, rect) → { job } ou { error: "empty" | "small" | "big" | "heavy" }
   *   similarStep(job, ms)  → anda por até `ms` milissegundos (grade, lugares possíveis, conferência) → { done, progress (0..1), count }
   *   similarEnd(job)       → { hits: [{ x, y, rect, rot, mirror, score }], template, partial } (partial: foi interrompida)
   * findSimilar(i, rect) faz tudo de uma vez.
   */
  const simJobs = new Map();
  let simSeq = 0;
  function findSimilar(i, rect, opt) {
    const b = similarBegin(i, rect, opt);
    if (b.error) return b;
    while (!similarStep(b.job, 1e9).done) { /* até o fim */ }
    return similarEnd(b.job);
  }
  /** Anda a procura por até `ms` milissegundos (todas as etapas param e voltam depois, inclusive a montagem da grade). */
  function similarStep(job, ms) {
    const J = simJobs.get(job);
    if (!J) fail("A procura foi cancelada.");
    const end = Date.now() + (ms || 1500);
    while (!J.done) {
      const r = J.gen.next();
      if (r.done) { J.done = true; J.progress = 1; break; }
      J.progress = r.value;
      if (Date.now() > end) break;
    }
    return { done: J.done, progress: J.progress, count: J.found.length };
  }
  function similarEnd(job) {
    const J = simJobs.get(job);
    if (!J) fail("A procura foi cancelada.");
    simJobs.delete(job);
    const found = J.found.slice().sort((a, b) => b.score - a.score), diag = J.diag;
    const hits = [];
    for (const h of found) if (!hits.some((k) => Math.hypot(k.x - h.x, k.y - h.y) < diag * 0.3)) hits.push(h);
    hits.sort((a, b) => (Math.abs(a.y - b.y) > diag ? a.y - b.y : a.x - b.x));
    return { hits, template: J.tb, partial: !J.done };
  }
  /** Começa a procura: lê a folha e o exemplo (rápido) e prepara as etapas, que andam em similarStep. */
  function similarBegin(i, rect, opt) {
    need();
    opt = opt || {};
    // folga em volta da seleção: se a pessoa selecionou justo demais e cortou a borda do desenho, a borda entra mesmo assim
    const box = normRect(rect), eps = Math.max(0.5, Math.min(3, 0.06 * Math.hypot(box[2] - box[0], box[3] - box[1])));
    const g = pageGeom(i), segs = g.segs, n = segs.length / 4;
    if (g.tooBig) return { hits: [], error: "heavy" };
    const inBox = (x, y) => x >= box[0] - eps && x <= box[2] + eps && y >= box[1] - eps && y <= box[3] + eps;
    const tIdx = [];
    for (let s = 0; s < n; s++) if (inBox(segs[4 * s], segs[4 * s + 1]) && inBox(segs[4 * s + 2], segs[4 * s + 3])) tIdx.push(s);
    if (!tIdx.length) return { hits: [], error: "empty" };
    if (tIdx.length > 20000) return { hits: [], error: "big" };
    // Pedaços soltos na beirada da seleção (a ponta do símbolo vizinho, numa legenda com os símbolos juntos) saem do exemplo:
    // agrupa os traços que se encostam; grupo pequeno (< 12% do traço) que chega perto da borda da seleção não é do desenho.
    {
      const jt = Math.max(0.3, 0.015 * Math.hypot(box[2] - box[0], box[3] - box[1]));
      const par = tIdx.map((_, k) => k), find = (k) => { while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; };
      const ends = new Map();
      tIdx.forEach((s, k) => {
        for (const e of [0, 2]) {
          const bx = Math.round(segs[4 * s + e] / jt), by = Math.round(segs[4 * s + e + 1] / jt);
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const o = ends.get((bx + dx) * 1000003 + by + dy); if (o != null) par[find(o)] = find(k); }
          ends.set(bx * 1000003 + by, k);
        }
      });
      // ponta que encosta no meio de outro traço (como a haste no meio da base do triângulo) também junta
      if (tIdx.length <= 4000) {
        const cs = jt * 4, cells = new Map();
        tIdx.forEach((s, k) => {
          const x1 = segs[4 * s], y1 = segs[4 * s + 1], x2 = segs[4 * s + 2], y2 = segs[4 * s + 3];
          const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / cs));
          for (let j = 0; j <= n; j++) {
            const key = Math.floor((x1 + (x2 - x1) * j / n) / cs) * 1000003 + Math.floor((y1 + (y2 - y1) * j / n) / cs);
            const a = cells.get(key); if (!a) cells.set(key, [k]); else if (a[a.length - 1] !== k) a.push(k);
          }
        });
        tIdx.forEach((s, k) => {
          for (const e of [0, 2]) {
            const px = segs[4 * s + e], py = segs[4 * s + e + 1], cx = Math.floor(px / cs), cy = Math.floor(py / cs);
            for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
              const a = cells.get((cx + dx) * 1000003 + cy + dy);
              if (a) for (const o of a) if (find(o) !== find(k)) {
                const t = tIdx[o];
                if (distSeg(px, py, segs, t) <= jt) par[find(o)] = find(k);
              }
            }
          }
        });
      }
      const len = (s) => Math.hypot(segs[4 * s + 2] - segs[4 * s], segs[4 * s + 3] - segs[4 * s + 1]);
      const ink = new Map(), gb = new Map();
      let total = 0;
      tIdx.forEach((s, k) => {
        const r = find(k), L = len(s); total += L; ink.set(r, (ink.get(r) || 0) + L);
        let b = gb.get(r); if (!b) gb.set(r, (b = [Infinity, Infinity, -Infinity, -Infinity]));
        for (const e of [0, 2]) { const x = segs[4 * s + e], y = segs[4 * s + e + 1]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y; }
      });
      // o grupo com mais traço é o desenho; grupo pequeno fora do quadro dele (com folga) é do vizinho
      let main = -1, mainL = -1;
      for (const [r, L] of ink) if (L > mainL) { mainL = L; main = r; }
      const mb = gb.get(main), f = jt * 2, drop = new Set();
      for (const [r, L] of ink) {
        if (r === main || L >= total * 0.12) continue;
        const b = gb.get(r), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        if (cx < mb[0] - f || cx > mb[2] + f || cy < mb[1] - f || cy > mb[3] + f) drop.add(r);
      }
      if (drop.size && drop.size < ink.size) {
        const keep = tIdx.filter((s, k) => !drop.has(find(k)));
        tIdx.length = 0; for (const s of keep) tIdx.push(s);
      }
    }
    const tb = [Infinity, Infinity, -Infinity, -Infinity];
    for (const s of tIdx) for (const k of [0, 2]) {
      const x = segs[4 * s + k], y = segs[4 * s + k + 1];
      if (x < tb[0]) tb[0] = x; if (x > tb[2]) tb[2] = x; if (y < tb[1]) tb[1] = y; if (y > tb[3]) tb[3] = y;
    }
    const cxT = (tb[0] + tb[2]) / 2, cyT = (tb[1] + tb[3]) / 2, hw = (tb[2] - tb[0]) / 2, hh = (tb[3] - tb[1]) / 2;
    const diag = Math.hypot(2 * hw, 2 * hh);
    if (diag < 1) return { hits: [], error: "small" };
    const tol = Math.max(0.4, diag * (opt.tol || 0.025));
    const G = gridNew(Math.max(tol * 2, diag / 4));

    // o exemplo, em coordenadas relativas ao centro dele
    const tSegs = new Float64Array(tIdx.length * 4);
    tIdx.forEach((s, k) => { tSegs[4 * k] = segs[4 * s] - cxT; tSegs[4 * k + 1] = segs[4 * s + 1] - cyT; tSegs[4 * k + 2] = segs[4 * s + 2] - cxT; tSegs[4 * k + 3] = segs[4 * s + 3] - cyT; });
    const tG = segGrid(tSegs, tIdx.length, Math.max(tol * 2, diag / 8));
    const allT = tIdx.map((s, k) => k);
    let step = Math.max(diag / 40, tol * 0.8), tPts = samplePts(tSegs, allT, step);
    for (let k = 0; k < 12 && tPts.length > 2400; k++) { step *= 1.5; tPts = samplePts(tSegs, allT, step); }
    if (tPts.length > 2400) {   // desenho com muitos pedacinhos (hachura, texto do CAD em linhas): fica com uma amostra espalhada
      const every = Math.ceil(tPts.length / 2 / 1200), keep = [];
      for (let k = 0; k < tPts.length / 2; k += every) keep.push(tPts[2 * k], tPts[2 * k + 1]);
      tPts = keep;
    }
    // ordem espalhada: um desenho diferente falha logo e a conferência para cedo
    const order = []; for (let k = 0; k < tPts.length / 2; k++) order.push(k);
    for (let k = order.length - 1; k > 0; k--) { const j = (k * 7919) % (k + 1); const t = order[k]; order[k] = order[j]; order[j] = t; }

    // peça-chave: o trecho (subcaminho) inteiro dentro do exemplo com a maior diagonal; sem nenhum, o maior segmento
    const tSet = new Set(tIdx);
    let key = null;
    for (const sp of g.subs) {
      if (sp.s0 > tIdx[tIdx.length - 1] || sp.s1 <= tIdx[0]) continue;
      let all = true;
      for (let s = sp.s0; s < sp.s1 && all; s++) if (!tSet.has(s)) all = false;
      if (!all) continue;
      const w = sp.b[2] - sp.b[0], h = sp.b[3] - sp.b[1], d = Math.hypot(w, h) + (w > tol && h > tol ? diag : 0);
      if (!key || d > key.d) key = { d, w, h, cx: (sp.b[0] + sp.b[2]) / 2 - cxT, cy: (sp.b[1] + sp.b[3]) / 2 - cyT, sub: true };
    }
    if (!key) for (const s of tIdx) {
      const x1 = segs[4 * s], y1 = segs[4 * s + 1], x2 = segs[4 * s + 2], y2 = segs[4 * s + 3];
      const d = Math.hypot(x2 - x1, y2 - y1);
      if (!key || d > key.d) key = { d, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), cx: (x1 + x2) / 2 - cxT, cy: (y1 + y2) / 2 - cyT, sub: false };
    }
    // ---- girados em outros ângulos (opt.angles, ex.: [45]) ----
    // Num desenho girado o CAD costuma refazer a hachura (listras em outra direção) e quebrar o contorno em pedacinhos.
    // Por isso, nesses ângulos compara-se o contorno; a hachura só precisa existir (se o exemplo tiver).
    const famOf = (dx, dy) => { let a = Math.atan2(dy, dx) * 180 / Math.PI; a = ((a % 180) + 180) % 180; return Math.round(a / 3) % 60; };
    const onBorder = (x1, y1, x2, y2) => (Math.abs(Math.abs(x1) - hw) < tol && Math.abs(Math.abs(x2) - hw) < tol && Math.sign(x1) === Math.sign(x2)) || (Math.abs(Math.abs(y1) - hh) < tol && Math.abs(Math.abs(y2) - hh) < tol && Math.sign(y1) === Math.sign(y2));
    /** Índices (dentro de `list`) que formam hachura: 5 ou mais segmentos paralelos que não estão na borda. */
    function hatchOf(sg, list, tx, ty, m) {
      const fams = new Map();
      for (const k of list) {
        let x1 = sg[4 * k], y1 = sg[4 * k + 1], x2 = sg[4 * k + 2], y2 = sg[4 * k + 3];
        if (Math.hypot(x2 - x1, y2 - y1) <= 2 * tol) continue;
        if (m) {   // da folha para o espaço do exemplo
          const a1 = x1 - tx, b1 = y1 - ty, a2 = x2 - tx, b2 = y2 - ty;
          x1 = m[0] * a1 + m[1] * b1; y1 = m[2] * a1 + m[3] * b1; x2 = m[0] * a2 + m[1] * b2; y2 = m[2] * a2 + m[3] * b2;
        }
        if (onBorder(x1, y1, x2, y2)) continue;
        const f = famOf(x2 - x1, y2 - y1), a = fams.get(f);
        if (a) a.push(k); else fams.set(f, [k]);
      }
      const out = new Set();
      for (const a of fams.values()) if (a.length >= 5) for (const k of a) out.add(k);
      return out;
    }
    const angles = (opt.angles || []).map(Number).filter((a) => a > 0.5 && a < 89.5);
    const tHatch = hatchOf(tSegs, allT);
    /** Como é a hachura: comprimento total e quanto dela vai de borda a borda (no espaço do exemplo). */
    function hatchStats(sg, set, tx, ty, m) {
      let len = 0, edge = 0;
      const nearB = (x, y) => Math.abs(Math.abs(x) - hw) < 2 * tol || Math.abs(Math.abs(y) - hh) < 2 * tol;
      for (const k of set) {
        let x1 = sg[4 * k], y1 = sg[4 * k + 1], x2 = sg[4 * k + 2], y2 = sg[4 * k + 3];
        if (m) { const a1 = x1 - tx, b1 = y1 - ty, a2 = x2 - tx, b2 = y2 - ty; x1 = m[0] * a1 + m[1] * b1; y1 = m[2] * a1 + m[3] * b1; x2 = m[0] * a2 + m[1] * b2; y2 = m[2] * a2 + m[3] * b2; }
        const L = Math.hypot(x2 - x1, y2 - y1);
        len += L;
        if (nearB(x1, y1) && nearB(x2, y2)) edge += L;
      }
      return { len, edge: len ? edge / len : 0 };
    }
    const tHS = hatchStats(tSegs, tHatch);
    const oIdx = allT.filter((k) => !tHatch.has(k));
    let oPts = samplePts(tSegs, oIdx, step);
    if (oPts.length > 2400) { const every = Math.ceil(oPts.length / 2 / 1200), keep = []; for (let k = 0; k < oPts.length / 2; k += every) keep.push(oPts[2 * k], oPts[2 * k + 1]); oPts = keep; }
    const oSegs = new Float64Array(oIdx.length * 4); oIdx.forEach((k, j) => { for (let c = 0; c < 4; c++) oSegs[4 * j + c] = tSegs[4 * k + c]; });
    const oGrid = segGrid(oSegs, oIdx.length, Math.max(tol * 2, diag / 8));
    // âncora: o ponto do contorno mais longe do centro (um canto); a conferência começa pelo ponto mais longe dela
    let anc = 0, far = 0;
    for (let k = 0; k < oPts.length / 2; k++) { const d = Math.hypot(oPts[2 * k], oPts[2 * k + 1]); if (d > Math.hypot(oPts[2 * anc], oPts[2 * anc + 1])) anc = k; }
    for (let k = 0; k < oPts.length / 2; k++) { const d = Math.hypot(oPts[2 * k] - oPts[2 * anc], oPts[2 * k + 1] - oPts[2 * anc + 1]); if (d > Math.hypot(oPts[2 * far] - oPts[2 * anc], oPts[2 * far + 1] - oPts[2 * anc + 1])) far = k; }
    const oOrder = [far]; for (let k = 0; k < oPts.length / 2; k++) if (k !== far) oOrder.push(k);
    for (let k = oOrder.length - 1; k > 1; k--) { const j = 1 + ((k * 7919) % k); const t = oOrder[k]; oOrder[k] = oOrder[j]; oOrder[j] = t; }
    const oMaxMiss = Math.floor(oOrder.length * (1 - (opt.min || 0.92)));
    function forwardO(m, tx, ty) {
      let miss = 0;
      for (const k of oOrder) {
        const x = oPts[2 * k], y = oPts[2 * k + 1];
        if (!nearSeg(G, segs, m[0] * x + m[2] * y + tx, m[1] * x + m[3] * y + ty, tol)) { if (++miss > oMaxMiss) return -1; }
      }
      return 1 - miss / oOrder.length;
    }
    /** Como backward, mas tira a hachura de dentro (qualquer direção) e exige hachura se o exemplo tiver. */
    function backwardO(m, tx, ty, r) {
      const seen = new Set(), idx = [], cs = G.cs;
      const ax = Math.floor(r[0] / cs), bx = Math.floor(r[2] / cs), ay = Math.floor(r[1] / cs), by = Math.floor(r[3] / cs);
      const inR = (x, y) => { const dx = x - tx, dy = y - ty; return Math.abs(m[0] * dx + m[1] * dy) <= inX && Math.abs(m[2] * dx + m[3] * dy) <= inY; };
      // a hachura vai de borda a borda: para achá-la, vale o quadro inteiro (com folga)
      const inF = (x, y) => { const dx = x - tx, dy = y - ty; return Math.abs(m[0] * dx + m[1] * dy) <= hw + tol && Math.abs(m[2] * dx + m[3] * dy) <= hh + tol; };
      const idxF = [];
      for (let gx = ax; gx <= bx; gx++) for (let gy = ay; gy <= by; gy++) {
        const a = G.fine.get(gx * 65536 + gy);
        if (a) for (const s of a) if (!seen.has(s)) {
          seen.add(s);
          const x1 = segs[4 * s], y1 = segs[4 * s + 1], x2 = segs[4 * s + 2], y2 = segs[4 * s + 3];
          if (inF(x1, y1) && inF(x2, y2)) { idxF.push(s); if (inR(x1, y1) && inR(x2, y2)) idx.push(s); }
        }
      }
      const h = hatchOf(segs, idxF, tx, ty, m);
      if (tHatch.size && !h.size) return 0;   // o exemplo é hachurado e este não
      if (!tHatch.size && h.size) return 0;   // este é hachurado e o exemplo não
      if (h.size) {   // hachura parecida: quantidade perto da do exemplo e listras de borda a borda (não uma grelha qualquer)
        const hs = hatchStats(segs, h, tx, ty, m);
        if (hs.len < tHS.len * 0.5 || hs.len > tHS.len * 2) return 0;
        if (tHS.edge > 0.6 && hs.edge < Math.min(0.7, tHS.edge * 0.8)) return 0;
      }
      const pts = samplePts(segs, idx.filter((s) => !h.has(s)), step);
      if (!pts.length) return 1;
      let hit = 0;
      for (let k = 0; k < pts.length; k += 2) {
        const dx = pts[k] - tx, dy = pts[k + 1] - ty;
        if (nearSeg(oGrid, oSegs, m[0] * dx + m[1] * dy, m[2] * dx + m[3] * dy, tol)) hit++;
      }
      return hit / (pts.length / 2);
    }
    const unitOf = key.sub ? (k) => g.subs[k].b : (s) => [Math.min(segs[4 * s], segs[4 * s + 2]), Math.min(segs[4 * s + 1], segs[4 * s + 3]), Math.max(segs[4 * s], segs[4 * s + 2]), Math.max(segs[4 * s + 1], segs[4 * s + 3])];
    const nUnits = key.sub ? g.subs.length : n;

    const maxMiss = Math.floor(order.length * (1 - (opt.min || 0.92)));
    function forward(m, tx, ty) {
      let miss = 0;
      for (const k of order) {
        const x = tPts[2 * k], y = tPts[2 * k + 1];
        if (!nearSeg(G, segs, m[0] * x + m[2] * y + tx, m[1] * x + m[3] * y + ty, tol)) { if (++miss > maxMiss) return -1; }
      }
      return 1 - miss / order.length;
    }
    /** O que está desenhado inteiro ali dentro também tem de estar no exemplo (senão um desenho maior "contém" o exemplo).
     *  Linhas longas (grade grossa) nunca cabem inteiras no quadro, por isso basta a grade fina. */
    // margem para dentro: o que encosta na borda do desenho (fio, eletroduto, a tomada de cima numa tomada dupla) não conta como traço a mais
    const inX = Math.max(0, hw - Math.min(2 * tol, hw * 0.25)), inY = Math.max(0, hh - Math.min(2 * tol, hh * 0.25));
    function backward(m, tx, ty, r) {
      const seen = new Set(), idx = [], cs = G.cs;
      const ax = Math.floor(r[0] / cs), bx = Math.floor(r[2] / cs), ay = Math.floor(r[1] / cs), by = Math.floor(r[3] / cs);
      // dentro do exemplo (girado junto), um pouco para dentro da borda: o que só encosta na borda é de um desenho vizinho
      const inR = (x, y) => { const dx = x - tx, dy = y - ty; return Math.abs(m[0] * dx + m[1] * dy) <= inX && Math.abs(m[2] * dx + m[3] * dy) <= inY; };
      for (let gx = ax; gx <= bx; gx++) for (let gy = ay; gy <= by; gy++) {
        const a = G.fine.get(gx * 65536 + gy);
        if (a) for (const s of a) if (!seen.has(s)) {
          seen.add(s);
          if (inR(segs[4 * s], segs[4 * s + 1]) && inR(segs[4 * s + 2], segs[4 * s + 3])) idx.push(s);
        }
      }
      const pts = samplePts(segs, idx, step);
      if (!pts.length) return 1;   // nada a mais lá dentro
      let hit = 0;
      for (let k = 0; k < pts.length; k += 2) {
        const dx = pts[k] - tx, dy = pts[k + 1] - ty;
        // a inversa de uma matriz ortogonal é a transposta
        if (nearSeg(tG, tSegs, m[0] * dx + m[1] * dy, m[2] * dx + m[3] * dy, tol)) hit++;
      }
      return hit / (pts.length / 2);
    }

    // ---- preenchimento: tomada baixa (vazia), média (meio cheia) e alta (cheia) têm o mesmo contorno ----
    // Compara a área preenchida, por cor, do exemplo com a de cada achado.
    const fills = g.fills || [], FG = new Map(), fcs = Math.max(tol * 4, diag / 2);
    // só as cores do próprio desenho (um eletroduto azul que passa por cima de uma tomada vermelha não conta)
    const tColors = new Set();
    if (g.segC) for (const s of tIdx) tColors.add(g.colors[g.segC[s]]);
    const fcNear = new Map();
    const fillColorNear = (key) => {
      let r = fcNear.get(key);
      if (r == null) {
        const a = rgbOf(key); r = false;
        if (a) for (const k of tColors) { const b = rgbOf(k); if (b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.3) { r = true; break; } }
        fcNear.set(key, r);
      }
      return r;
    };
    fills.forEach((f, k) => {
      if ((f.b[2] - f.b[0]) + (f.b[3] - f.b[1]) > 4 * diag) return;   // preenchimentos grandes (eletroduto, parede) não entram
      const key = Math.floor((f.b[0] + f.b[2]) / 2 / fcs) * 65536 + Math.floor((f.b[1] + f.b[3]) / 2 / fcs);
      const a = FG.get(key); if (a) a.push(k); else FG.set(key, [k]);
    });
    /** Área preenchida por cor, dos preenchimentos com o centro dentro do quadro (girado junto) e não maiores que ele. */
    function fillSig(m, tx, ty) {
      const sig = new Map(), ex = Math.abs(m[0]) * hw + Math.abs(m[2]) * hh + tol, ey = Math.abs(m[1]) * hw + Math.abs(m[3]) * hh + tol;
      for (let gx = Math.floor((tx - ex) / fcs); gx <= Math.floor((tx + ex) / fcs); gx++) for (let gy = Math.floor((ty - ey) / fcs); gy <= Math.floor((ty + ey) / fcs); gy++) {
        const a = FG.get(gx * 65536 + gy);
        if (a) for (const k of a) {
          const f = fills[k];
          if (!tColors.has(f.c) && !fillColorNear(f.c)) continue;
          // só o que está inteiro dentro do quadro (um eletroduto que passa por cima não é preenchimento do símbolo)
          let inside = true;
          for (const [cx2, cy2] of [[f.b[0], f.b[1]], [f.b[2], f.b[1]], [f.b[0], f.b[3]], [f.b[2], f.b[3]]]) {
            const dx = cx2 - tx, dy = cy2 - ty;
            if (Math.abs(m[0] * dx + m[1] * dy) > hw + 2 * tol || Math.abs(m[2] * dx + m[3] * dy) > hh + 2 * tol) { inside = false; break; }
          }
          if (!inside && (m[0] === 0 || m[1] === 0)) continue;   // reto: a caixa do preenchimento tem de caber
          if (!inside) {   // girado em outro ângulo: a caixa reta do preenchimento fica maior; basta o centro estar bem dentro
            const dx = (f.b[0] + f.b[2]) / 2 - tx, dy = (f.b[1] + f.b[3]) / 2 - ty;
            if (Math.abs(m[0] * dx + m[1] * dy) > hw * 0.6 || Math.abs(m[2] * dx + m[3] * dy) > hh * 0.6) continue;
          }
          if (Math.max(f.b[2] - f.b[0], f.b[3] - f.b[1]) > 1.5 * diag + 2 * tol || f.a > 6 * hw * hh + diag * tol) continue;   // (girado, a caixa do fundo branco fica maior)
          sig.set(f.c, (sig.get(f.c) || 0) + f.a);
        }
      }
      return sig;
    }
    const tFill = fillSig([1, 0, 0, 1], cxT, cyT), fillEps = Math.max(tol * tol * 4, hw * hh * 4 * 0.015);
    const fillOk = (m, tx, ty) => {
      const s2 = fillSig(m, tx, ty);
      for (const c of new Set([...tFill.keys(), ...s2.keys()])) {
        const a = tFill.get(c) || 0, b = s2.get(c) || 0;
        if (Math.abs(a - b) > 0.3 * Math.max(a, b) + fillEps) return false;
      }
      return true;
    };

    // ---- volta do desenho: tomada com e sem círculo em volta ----
    // (a) Partes inteiras do exemplo que faltam: o exemplo dividido em 8×8 casas; casas com traço e quase tudo
    //     faltando, em quantidade, = falta um pedaço (ex.: o círculo em volta de uma tomada cheia).
    const NC = 8, cellOf = (x, y) => Math.min(NC - 1, Math.max(0, Math.floor((x + hw + tol) / (2 * hw + 2 * tol) * NC))) * NC + Math.min(NC - 1, Math.max(0, Math.floor((y + hh + tol) / (2 * hh + 2 * tol) * NC)));
    const cellsOf = (P) => { const c = new Array(NC * NC).fill(0); for (let k = 0; k < P.length; k += 2) c[cellOf(P[k], P[k + 1])]++; return c; };
    let cellsT = null, cellsO = null;
    /** rotated: girado em outro ângulo, onde a hachura vem refeita; então só o contorno conta. */
    function partsOk(m, tx, ty, rotated) {
      if (!cellsT) { cellsT = cellsOf(tPts); cellsO = cellsOf(oPts); }
      const P = rotated ? oPts : tPts, tCell = rotated ? cellsO : cellsT, slMin = Math.max(4, Math.ceil(P.length / 2 * 0.03));
      const miss = new Array(NC * NC).fill(0);
      for (let k = 0; k < P.length; k += 2) {
        const x = P[k], y = P[k + 1];
        if (!nearSeg(G, segs, m[0] * x + m[2] * y + tx, m[1] * x + m[3] * y + ty, tol)) miss[cellOf(x, y)]++;
      }
      let bad = 0;
      for (let k = 0; k < NC * NC; k++) {
        if (tCell[k] >= slMin && miss[k] > tCell[k] * 0.5) return false;
        if (tCell[k] >= 2 && miss[k] >= tCell[k] * 0.6) bad++;
      }
      return bad < 3;
    }
    const SL = 16, slOf = (x, y) => ((Math.floor((Math.atan2(y, x) + Math.PI) / (2 * Math.PI) * SL) % SL) + SL) % SL;
    // (b) Algo a mais em volta: traços que não são do exemplo, até meio desenho para fora do quadro;
    //     se eles dão a volta (ocupam muitas fatias) e no exemplo não dão, é outro símbolo (ex.: com círculo).
    // Os traços em volta são juntados pelas pontas (o que se encosta vira um grupo). Um círculo é um grupo só que dá a volta;
    // pedaços soltos de eletroduto, fio e texto em volta são vários grupos pequenos. Conta-se quantas fatias o maior grupo ocupa.
    function around(m, tx, ty, inside) {
      const ex = 1.5 * hw + tol, ey = 1.5 * hh + tol, cs = G.cs, seen = new Set(), idx = [];
      const R = Math.abs(m[0]) * ex + Math.abs(m[2]) * ey, Rv = Math.abs(m[1]) * ex + Math.abs(m[3]) * ey;
      const loc = (x, y) => { const dx = x - tx, dy = y - ty; return [m[0] * dx + m[1] * dy, m[2] * dx + m[3] * dy]; };
      for (let gx = Math.floor((tx - R) / cs); gx <= Math.floor((tx + R) / cs); gx++) for (let gy = Math.floor((ty - Rv) / cs); gy <= Math.floor((ty + Rv) / cs); gy++) {
        const a = G.fine.get(gx * 65536 + gy);
        if (a) for (const s of a) if (!seen.has(s)) {
          seen.add(s);
          const [x1, y1] = loc(segs[4 * s], segs[4 * s + 1]), [x2, y2] = loc(segs[4 * s + 2], segs[4 * s + 3]);
          if (Math.abs(x1) > ex || Math.abs(y1) > ey || Math.abs(x2) > ex || Math.abs(y2) > ey) continue;
          if (nearSeg(tG, tSegs, x1, y1, tol) && nearSeg(tG, tSegs, x2, y2, tol) && nearSeg(tG, tSegs, (x1 + x2) / 2, (y1 + y2) / 2, tol)) continue;   // é do próprio desenho
          idx.push([s, x1, y1, x2, y2]);
        }
      }
      if (!idx.length) return 0;
      // grupos pelas pontas (casas do tamanho da tolerância)
      const par = idx.map((_, k) => k), find = (k) => { while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; };
      const ends = new Map(), key = (x, y) => Math.round(x / tol) * 100003 + Math.round(y / tol);
      idx.forEach((e, k) => {
        for (const [x, y] of [[e[1], e[2]], [e[3], e[4]]]) {
          const bx = Math.round(x / tol), by = Math.round(y / tol);
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const o = ends.get((bx + dx) * 100003 + by + dy); if (o != null) par[find(o)] = find(k); }
          ends.set(key(x, y), k);
        }
      });
      const cover = new Map();
      idx.forEach((e, k) => {
        const [, x1, y1, x2, y2] = e, L = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.ceil(L / step));
        for (let j = 0; j <= n; j++) {
          const x = x1 + (x2 - x1) * j / n, y = y1 + (y2 - y1) * j / n;
          if (inside && Math.abs(x) <= hw + tol && Math.abs(y) <= hh + tol) continue;   // girado em outro ângulo: dentro, a hachura vem refeita
          if (nearSeg(tG, tSegs, x, y, tol)) continue;
          const r = find(k); let b = cover.get(r); if (!b) cover.set(r, (b = new Set()));
          b.add(slOf(x, y));
        }
      });
      let best = 0;
      for (const b of cover.values()) best = Math.max(best, b.size);
      return best;
    }
    let tAround = -1;
    let tAroundO = -1;
    function aroundOk(m, tx, ty, rotated) {
      if (tAround < 0) { tAround = around([1, 0, 0, 1], cxT, cyT, false); tAroundO = around([1, 0, 0, 1], cxT, cyT, true); }
      const a = around(m, tx, ty, rotated), tA = rotated ? tAroundO : tAround;
      return !(a >= 12 && a - tA >= 6);
    }
    // ---- texto junto do símbolo (ex.: "20A"): opt.text = { t, mode: "with" | "without" } ----
    let nearWords = null;
    if (opt.text && String(opt.text.t || "").trim()) {
      const fold = (t) => foldLine(String(t), false).s.trim();
      const want = fold(opt.text.t);
      nearWords = pageText(i).words.filter((w) => fold(w.t).includes(want)).map((w) => [(w.q[0] + w.q[2] + w.q[4] + w.q[6]) / 4, (w.q[1] + w.q[3] + w.q[5] + w.q[7]) / 4]);
    }
    const textOk = (h) => {
      if (!nearWords) return true;
      const r = h.rect, k = Math.max(r[2] - r[0], r[3] - r[1]) * 0.6;
      const has = nearWords.some(([x, y]) => x >= r[0] - k && x <= r[2] + k && y >= r[1] - k && y <= r[3] + k);
      return opt.text.mode === "without" ? !has : has;
    };
    // ---- cores: um símbolo vermelho não é achado numa grelha cinza ----
    // O traço de cada cor do exemplo (quanto ele mede) tem de existir no achado, pelo menos pela metade.
    const segC = g.segC, tInk = new Map();
    let tInkAll = 0;
    if (segC) for (const s of tIdx) { const c = segC[s], L = Math.hypot(segs[4 * s + 2] - segs[4 * s], segs[4 * s + 3] - segs[4 * s + 1]); tInk.set(c, (tInk.get(c) || 0) + L); tInkAll += L; }
    // cor parecida (o vermelho da legenda e o da planta podem ser tons diferentes): distância em RGB
    function rgbOf(key) {   // (declarada como function: é usada antes, no preenchimento)
      const [n, v] = String(key).split(":"); const c = (v || "").split(",").map((x) => +x / 20);
      if (+n === 1) return [c[0], c[0], c[0]];
      if (+n === 4) return [(1 - c[0]) * (1 - c[3]), (1 - c[1]) * (1 - c[3]), (1 - c[2]) * (1 - c[3])];
      return c.length >= 3 ? c.slice(0, 3) : null;
    }
    // as cores do exemplo em grupos de tons parecidos (dois vermelhos quase iguais contam como um só)
    const tKeys = [...tInk.keys()].map((c) => [c, g.colors ? rgbOf(g.colors[c]) : null]);
    const near3 = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.3;
    const grpOf = new Map();
    for (const [c, a] of tKeys) { let gId = c; for (const [c2, b] of tKeys) { if (c2 === c) break; if (near3(a, b)) { gId = grpOf.get(c2); break; } } grpOf.set(c, gId); }
    { const agg = new Map(); for (const [c, L] of tInk) { const gId = grpOf.get(c); agg.set(gId, (agg.get(gId) || 0) + L); } tInk.clear(); for (const [k, v] of agg) tInk.set(k, v); }
    const closeTo = new Map();   // índice de cor da folha → grupo de cor do exemplo (ou -1)
    function colOf(c) {
      let r = closeTo.get(c);
      if (r != null) return r;
      r = grpOf.has(c) ? grpOf.get(c) : -1;
      if (r < 0 && g.colors) { const a = rgbOf(g.colors[c]); for (const [tc, b] of tKeys) if (near3(a, b)) { r = grpOf.get(tc); break; } }
      closeTo.set(c, r);
      return r;
    }
    function colorOk(m, tx, ty) {
      if (!segC || !tInkAll) return true;
      const ex = hw + 2 * tol, ey = hh + 2 * tol, cs = G.cs, seen = new Set(), ink = new Map();
      const R = Math.abs(m[0]) * ex + Math.abs(m[2]) * ey, Rv = Math.abs(m[1]) * ex + Math.abs(m[3]) * ey;
      const inF = (x, y) => { const dx = x - tx, dy = y - ty; return Math.abs(m[0] * dx + m[1] * dy) <= ex && Math.abs(m[2] * dx + m[3] * dy) <= ey; };
      for (let gx = Math.floor((tx - R) / cs); gx <= Math.floor((tx + R) / cs); gx++) for (let gy = Math.floor((ty - Rv) / cs); gy <= Math.floor((ty + Rv) / cs); gy++) {
        const a = G.fine.get(gx * 65536 + gy);
        if (a) for (const s of a) if (!seen.has(s)) {
          seen.add(s);
          const tc = colOf(segC[s]);
          if (tc < 0) continue;
          const x1 = segs[4 * s], y1 = segs[4 * s + 1], x2 = segs[4 * s + 2], y2 = segs[4 * s + 3];
          if (!inF(x1, y1) && !inF(x2, y2)) continue;
          ink.set(tc, (ink.get(tc) || 0) + Math.hypot(x2 - x1, y2 - y1));
        }
      }
      for (const [c, L] of tInk) if (L >= tInkAll * 0.15 && (ink.get(c) || 0) < L * 0.25) return false;
      return true;
    }
    // O desenho tem de estar em cima de traço da cor dele: pelo menos 70% dos pontos do exemplo perto de traço de uma cor do exemplo.
    // (Sem isto, num girado, o contorno de uma tomada "desenhado" por eletrodutos azuis passava se a hachura vermelha de uma caixa
    // vizinha entrasse no quadro.)
    function nearColored(px, py) {
      for (const [grid, cs] of [[G.fine, G.cs], [G.coarse, G.cs2]]) {
        if (!grid.size) continue;
        const ax = Math.floor((px - tol) / cs), bx = Math.floor((px + tol) / cs), ay = Math.floor((py - tol) / cs), by = Math.floor((py + tol) / cs);
        for (let gx = ax; gx <= bx; gx++) for (let gy = ay; gy <= by; gy++) {
          const a = grid.get(gx * 65536 + gy);
          if (a) for (const s of a) if (colOf(segC[s]) >= 0 && distSeg(px, py, segs, s) <= tol) return true;
        }
      }
      return false;
    }
    function colorFwdOk(m, tx, ty, rotated) {
      if (!segC || !tInkAll) return true;
      const P = rotated ? oPts : tPts, n = P.length / 2, every = Math.max(1, Math.floor(n / 300));
      let tot = 0, hit = 0;
      for (let k = 0; k < n; k += every) {
        const x = P[2 * k], y = P[2 * k + 1];
        tot++;
        if (nearColored(m[0] * x + m[2] * y + tx, m[1] * x + m[3] * y + ty)) hit++;
      }
      return !tot || hit >= tot * 0.7;
    }
    const extraOk = (m, tx, ty, rotated) => colorOk(m, tx, ty) && colorFwdOk(m, tx, ty, rotated) && fillOk(m, tx, ty) && partsOk(m, tx, ty, rotated) && aroundOk(m, tx, ty, rotated);

    // achados sem repetir: o mesmo desenho aparece em mais de um jeito (simétrico) ou por mais de uma peça; fica o de melhor nota
    const found = [], dCell = diag * 0.3, near = new Map();
    const addFound = (h) => {
      if (!textOk(h)) return;
      const gx = Math.floor(h.x / dCell), gy = Math.floor(h.y / dCell);
      for (let ax = gx - 1; ax <= gx + 1; ax++) for (let ay = gy - 1; ay <= gy + 1; ay++) {
        const a = near.get(ax * 65536 + ay);
        if (a) for (const k of a) {
          const o = found[k];
          if (Math.hypot(o.x - h.x, o.y - h.y) < dCell) { if (h.score > o.score) found[k] = h; return; }
        }
      }
      const kk = gx * 65536 + gy, a = near.get(kk);
      if (a) a.push(found.length); else near.set(kk, [found.length]);
      found.push(h);
    };

    // as etapas, em pedaços pequenos (cada `yield` é um ponto onde a procura pode parar); o valor é o andamento (0..1)
    function* work() {
      // 1) grade da folha e mapa de ocupação (até 20% do andamento)
      const pb = [Infinity, Infinity, -Infinity, -Infinity];
      for (let s = 0; s < 4 * n; s += 2) { const x = segs[s], y = segs[s + 1]; if (x < pb[0]) pb[0] = x; if (x > pb[2]) pb[2] = x; if (y < pb[1]) pb[1] = y; if (y > pb[3]) pb[3] = y; }
      occNew(G, pb, tol);
      for (let s = 0; s < n; s++) { gridAdd(G, segs, s); occAdd(G, segs, s); if ((s & 2047) === 2047) yield 0.2 * s / n; }
      G.occ = G.occW;   // só vale depois de pronto
      // 2) lugares possíveis: onde há uma peça do tamanho da peça-chave, em algum dos 8 jeitos (até 25%)
      const cand = [], tried = new Set();
      for (let k = 0; k < nUnits; k++) {
        const u = unitOf(k);
        const uw = u[2] - u[0], uh = u[3] - u[1], ucx = (u[0] + u[2]) / 2, ucy = (u[1] + u[3]) / 2;
        for (const o of ORIENT) {
          const m = o.m, swap = m[0] === 0;
          if (Math.abs(uw - (swap ? key.h : key.w)) > tol || Math.abs(uh - (swap ? key.w : key.h)) > tol) continue;
          const tx = ucx - (m[0] * key.cx + m[2] * key.cy), ty = ucy - (m[1] * key.cx + m[3] * key.cy);
          const tk = Math.round(tx / tol) + ":" + Math.round(ty / tol) + ":" + o.rot + (o.mir ? "m" : "");
          if (tried.has(tk)) continue;
          tried.add(tk);
          cand.push({ o, tx, ty });
        }
        if ((k & 4095) === 4095) yield 0.2 + 0.05 * k / nUnits;
      }
      // 2b) ângulos escolhidos: cada ponta de segmento da folha pode ser o canto (âncora) do desenho girado
      if (angles.length && oPts.length) {
        const rots = [];
        for (const a of angles) for (let q = 0; q < 4; q++) for (const mir of [false, true]) {
          const th = (a + 90 * q) * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
          rots.push({ m: mir ? [-c, -sn, -sn, c] : [c, sn, -sn, c], rot: Math.round(a + 90 * q) % 360, mir });
        }
        const ax0 = oPts[2 * anc], ay0 = oPts[2 * anc + 1];
        const seenE = new Set();
        for (let s2 = 0; s2 < n; s2++) {
          for (const e of [0, 2]) {
            const ex = segs[4 * s2 + e], ey = segs[4 * s2 + e + 1];
            const ek = Math.round(ex / tol) * 1e6 + Math.round(ey / tol);
            if (seenE.has(ek)) continue;
            seenE.add(ek);
            for (const o of rots) {
              const m = o.m, tx = ex - (m[0] * ax0 + m[2] * ay0), ty = ey - (m[1] * ax0 + m[3] * ay0);
              const f = forwardO(m, tx, ty);
              if (f < 0) continue;
              const ehw = Math.abs(m[0]) * hw + Math.abs(m[2]) * hh, ehh = Math.abs(m[1]) * hw + Math.abs(m[3]) * hh;
              const b = backwardO(m, tx, ty, [tx - ehw - tol, ty - ehh - tol, tx + ehw + tol, ty + ehh + tol]);
              if (b >= (opt.back || 0.95) && extraOk(m, tx, ty, true)) addFound({ x: tx, y: ty, rect: [tx - ehw, ty - ehh, tx + ehw, ty + ehh], quad: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [m[0] * x + m[2] * y + tx, m[1] * x + m[3] * y + ty]), rot: o.rot, mirror: o.mir, score: Math.round((f + b) * 50) / 100 });
            }
          }
          if ((s2 & 255) === 255) yield 0.25 + 0.5 * s2 / n;
        }
      }
      // 3) conferir cada lugar (até 100%)
      for (let c = 0; c < cand.length && found.length <= 5000; c++) {
        const { o, tx, ty } = cand[c], m = o.m;
        const f = forward(m, tx, ty);
        if (f >= 0) {
          const ehw = Math.abs(m[0]) * hw + Math.abs(m[2]) * hh, ehh = Math.abs(m[1]) * hw + Math.abs(m[3]) * hh;
          const b = backward(m, tx, ty, [tx - ehw - tol, ty - ehh - tol, tx + ehw + tol, ty + ehh + tol]);
          if (b >= (opt.back || 0.95) && extraOk(m, tx, ty)) addFound({ x: tx, y: ty, rect: [tx - ehw, ty - ehh, tx + ehw, ty + ehh], rot: o.rot, mirror: o.mir, score: Math.round((f + b) * 50) / 100 });
        }
        if ((c & 7) === 7) yield (angles.length ? 0.75 + 0.25 * c / cand.length : 0.25 + 0.75 * c / cand.length);
      }
    }
    simJobs.clear();   // uma procura por vez
    const job = ++simSeq;
    simJobs.set(job, { gen: work(), done: false, progress: 0, found, diag, tb });
    return { job };
  }

  // ------------------------------------------------------------------ interface

  return {
    version: ENGINE_VERSION,
    open, unlock, close, info, undo, redo, journal: journalState,
    renderRegion, renderObject,
    words, lines, searchPages, textInAreas, findSimilar, segsNear, similarBegin, similarStep, similarEnd, pageAngles,
    aquaNames, objects, addObject, addPens, annotIds, deleteNewer, updateObject, deleteObjects, duplicateObject, countOurs, countPlaced,
    erase, replaceText, replaceAll, shiftContent,
    pageOp, merge, extract, exportDoc,
    shrinkInfo, shrinkStart, shrinkStep, shrinkTake, shrinkCancel,
    isOpen: () => !!pdf,
  };
}

if (typeof module !== "undefined" && module.exports) module.exports = { createEngine };
