/*
 * Selecionar texto do PDF para copiar (Ctrl+C).
 * - Ferramenta "Copiar texto": arrastar segue o texto (como num leitor de PDF) ou, no modo
 *   Retângulo, pega tudo o que estiver dentro da caixa (bom para plantas e tabelas: cada linha
 *   da folha vira uma linha e as colunas são separadas por tabulação, prontas para o Excel).
 * - Na ferramenta Selecionar, arrastar a partir de uma palavra também seleciona o texto.
 */

const TL = {
  cache: new Map(), // página -> { rev, chars } | { rev, loading }
  get(i) {
    const c = this.cache.get(i);
    if (c && c.rev === Doc.rev[i] && c.chars) return c;
    if (!c || c.rev !== Doc.rev[i]) this.load(i);
    return null;
  },
  async load(i) {
    const rev = Doc.rev[i], ep = Doc.epoch, entry = { rev, loading: true };
    this.cache.set(i, entry);
    try {
      const lines = await Engine.call("lines", i);
      if (ep !== Doc.epoch || rev !== Doc.rev[i] || this.cache.get(i) !== entry) return null;
      // tudo num vetor só: caractere, quad, linha; e a caixa de cada linha
      const chars = [], boxes = [];
      lines.forEach((l, li) => {
        const start = chars.length;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let k = 0; k < l.t.length; k++) {
          const q = Array.prototype.slice.call(l.q, k * 8, k * 8 + 8);
          chars.push({ ch: l.t[k], q, l: li, cx: (q[0] + q[2] + q[4] + q[6]) / 4, cy: (q[1] + q[3] + q[5] + q[7]) / 4 });
          const r = quadRect(q);
          x0 = Math.min(x0, r[0]); y0 = Math.min(y0, r[1]); x1 = Math.max(x1, r[2]); y1 = Math.max(y1, r[3]);
        }
        boxes.push({ start, end: chars.length, r: [x0, y0, x1, y1] });
      });
      entry.chars = chars; entry.boxes = boxes; entry.loading = false;
      while (this.cache.size > 6) this.cache.delete(this.cache.keys().next().value);
      return entry;
    } catch (e) { this.cache.delete(i); return null; }
  },
  clear() { this.cache.clear(); },
};

/** Seleção atual: página e marca de cada caractere escolhido. */
const TSel = { page: -1, mask: null, rect: null, mode: prefs.get("tselMode", "flow") };

function tselHas() { return TSel.page >= 0 && TSel.mask && TSel.mask.some((v) => v); }

function tselClear() {
  const had = TSel.page >= 0;
  if (had && PV[TSel.page] && PV[TSel.page].near) ovSet(TSel.page, "tsel", "");
  TSel.page = -1; TSel.mask = null; TSel.rect = null;
  if (FB.mode === "text") fbHide();
  if (Tool === Tools.textsel) renderPanel();
  return had;
}

/** Há texto sob o ponto? (usa as palavras, que a página já carrega) */
function tselOnText(at) {
  TL.get(at.page);
  return Words.at(at.page, at.x, at.y, 1.5) >= 0;
}

/** Posição de cursor (entre caracteres) mais perto do ponto: 0..n. */
function tselCaret(c, x, y) {
  // linha: a que contém o ponto; senão a mais próxima
  let best = -1, bd = Infinity;
  c.boxes.forEach((b, n) => {
    if (b.end === b.start) return;
    const r = b.r, dx = x < r[0] ? r[0] - x : x > r[2] ? x - r[2] : 0, dy = y < r[1] ? r[1] - y : y > r[3] ? y - r[3] : 0;
    const d = dy * 3 + dx; // vale mais estar na altura certa
    if (d < bd) { bd = d; best = n; }
  });
  if (best < 0) return 0;
  const b = c.boxes[best];
  let k = b.start, kd = Infinity;
  for (let n = b.start; n < b.end; n++) {
    const ch = c.chars[n], d = Math.hypot(ch.cx - x, ch.cy - y);
    if (d < kd) { kd = d; k = n; }
  }
  // antes ou depois do caractere, pela direção da escrita
  const q = c.chars[k].q, ux = q[2] - q[0], uy = q[3] - q[1];
  return (x - c.chars[k].cx) * ux + (y - c.chars[k].cy) * uy > 0 ? k + 1 : k;
}

function tselSetRange(i, c, a, b) {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  TSel.page = i; TSel.rect = null;
  TSel.mask = new Uint8Array(c.chars.length);
  for (let n = lo; n < hi; n++) TSel.mask[n] = 1;
  tselDraw(i);
}

function tselSetRect(i, c, r) {
  TSel.page = i; TSel.rect = r;
  TSel.mask = new Uint8Array(c.chars.length);
  c.chars.forEach((ch, n) => { if (ch.cx >= r[0] && ch.cx <= r[2] && ch.cy >= r[1] && ch.cy <= r[3]) TSel.mask[n] = 1; });
  tselDraw(i);
}

/** Desenha a seleção: um polígono por trecho contínuo de cada linha. */
function tselDraw(i) {
  if (TSel.page !== i || !PV[i] || !PV[i].near) return;
  const c = TL.get(i);
  if (!c) return;
  let svg = "";
  if (TSel.rect) { const r = TSel.rect; svg += `<rect class="m-tsel-box" x="${r[0]}" y="${r[1]}" width="${r[2] - r[0]}" height="${r[3] - r[1]}"/>`; }
  for (const b of c.boxes) {
    let n = b.start;
    while (n < b.end) {
      if (!TSel.mask[n]) { n++; continue; }
      let m = n;
      while (m + 1 < b.end && TSel.mask[m + 1]) m++;
      const f = c.chars[n].q, l = c.chars[m].q;
      svg += `<polygon class="m-tsel" points="${f[0]},${f[1]} ${l[2]},${l[3]} ${l[6]},${l[7]} ${f[4]},${f[5]}"/>`;
      n = m + 1;
    }
  }
  ovSet(i, "tsel", svg);
}
bus.on("page:show", (i) => { if (TSel.page === i) tselDraw(i); });
bus.on("doc:pages", (pages) => { for (const i of pages) TL.cache.delete(i); if (pages.includes(TSel.page)) tselClear(); });
bus.on("doc:struct", () => { TL.clear(); tselClear(); });
bus.on("doc:open", () => { TL.clear(); tselClear(); });
bus.on("doc:close", () => { TL.clear(); tselClear(); });

/** Texto da seleção. Seguindo o texto: linhas na ordem de leitura. Retângulo: linhas da folha, colunas com tabulação. */
function tselText() {
  const c = TL.get(TSel.page);
  if (!c || !TSel.mask) return "";
  const parts = [];
  for (const b of c.boxes) {
    let s = "", x = null;
    for (let n = b.start; n < b.end; n++) if (TSel.mask[n]) { s += c.chars[n].ch; if (x === null) x = c.chars[n]; }
    s = s.replace(/[  \t]+$/g, "").replace(/^[  \t]+/g, "");
    if (s) parts.push({ s, first: x, h: Math.max(1, b.r[3] - b.r[1]), y: (b.r[1] + b.r[3]) / 2, x: b.r[0] });
  }
  if (!TSel.rect) return parts.map((p) => p.s).join("\n");
  // agrupa em linhas da folha pela altura, e ordena da esquerda para a direita
  parts.sort((a, b) => a.y - b.y);
  const rows = [];
  for (const p of parts) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(p.y - row.y) < Math.min(p.h, row.h) * 0.6) row.items.push(p);
    else rows.push({ y: p.y, h: p.h, items: [p] });
  }
  return rows.map((r) => r.items.sort((a, b) => a.x - b.x).map((p) => p.s).join("\t")).join("\n");
}

async function clipWrite(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* tenta o jeito antigo */ }
  const ta = el("textarea", { style: { position: "fixed", left: "-9999px", top: "0" } });
  ta.value = text; document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}

async function tselCopy() {
  const t = tselText();
  if (!t) { toast("Nada selecionado: arraste sobre o texto da folha."); return; }
  if (await clipWrite(t)) toast(`Texto copiado (${t.length} ${t.length === 1 ? "caractere" : "caracteres"}). Cole com Ctrl+V.`);
  else toast("Não foi possível copiar. Tente de novo.", { kind: "warn" });
}

async function tselCopyPage(i) {
  const lines = await run(() => Engine.call("lines", i));
  if (!lines) return;
  const t = lines.map((l) => l.t.trim()).filter(Boolean).join("\n");
  if (!t) { toast("Esta folha não tem texto para copiar (pode ser uma imagem escaneada)."); return; }
  if (await clipWrite(t)) toast(`Texto da folha ${i + 1} copiado. Cole com Ctrl+V.`);
  else toast("Não foi possível copiar. Tente de novo.", { kind: "warn" });
}

/** Barrinha "Copiar" junto da seleção. */
function tselBar() {
  if (!tselHas()) { if (FB.mode === "text") fbHide(); return; }
  const i = TSel.page;
  fbShow("text", [fbBtn({ icon: "copy", label: "Copiar", title: "Copiar (Ctrl+C)", onClick: () => tselCopy() })], () => {
    const c = TL.get(i);
    if (!c || !PV[i] || !PV[i].near) return null;
    let y0 = Infinity, x0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    c.chars.forEach((ch, n) => { if (TSel.mask[n]) { const r = quadRect(ch.q); x0 = Math.min(x0, r[0]); y0 = Math.min(y0, r[1]); x1 = Math.max(x1, r[2]); y1 = Math.max(y1, r[3]); } });
    if (TSel.rect) { x0 = TSel.rect[0]; y0 = TSel.rect[1]; x1 = TSel.rect[2]; y1 = TSel.rect[3]; }
    const pr = PV[i].el.getBoundingClientRect(), S = View.S();
    return { left: pr.left + x0 * S, right: pr.left + x1 * S, top: pr.top + y0 * S, bottom: pr.top + y1 * S };
  });
}

/** Arrastar para selecionar. */
function tselDrag(at, mode) {
  const i = at.page, x0 = at.x, y0 = at.y;
  tselClear();
  let a = null;
  const apply = (x, y) => {
    const c = TL.get(i);
    if (!c) return;
    if (mode === "rect") tselSetRect(i, c, normR([x0, y0, x, y]));
    else { if (a === null) a = tselCaret(c, x0, y0); tselSetRange(i, c, a, tselCaret(c, x, y)); }
  };
  return {
    move(ev) { const p = ptOn(i, ev); apply(p[0], p[1]); },
    up(ev, moved) {
      if (!moved) { tselClear(); return; }
      const p = ptOn(i, ev); apply(p[0], p[1]);
      tselBar();
      if (Tool === Tools.textsel) renderPanel();
    },
    cancel() { tselClear(); },
  };
}

/** Duplo clique: a palavra inteira. */
function tselWord(at) {
  const c = TL.get(at.page);
  if (!c) return;
  const k = tselCaret(c, at.x, at.y), n0 = Math.min(Math.max(0, k), c.chars.length - 1);
  const isW = (n) => n >= 0 && n < c.chars.length && !/\s/.test(c.chars[n].ch) && c.chars[n].l === c.chars[n0].l;
  let n = isW(n0) ? n0 : isW(n0 - 1) ? n0 - 1 : -1;
  if (n < 0) return;
  let a = n, b = n;
  while (isW(a - 1)) a--;
  while (isW(b + 1)) b++;
  tselSetRange(at.page, c, a, b + 1);
  tselBar();
  if (Tool === Tools.textsel) renderPanel();
}

/** Ctrl+C e Ctrl+A. */
function tselKey(e) {
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (ctrl && k === "c" && tselHas()) { tselCopy(); return true; }
  if (ctrl && k === "a" && Tool === Tools.textsel) {
    const i = View.page, c = TL.get(i);
    if (c) { tselSetRange(i, c, 0, c.chars.length); tselBar(); renderPanel(); }
    return true;
  }
  return false;
}

Tools.textsel = {
  id: "textsel", label: "Copiar texto", short: "Copiar", icon: "textsel", key: "X", cursor: "text", title: "Selecionar texto para copiar",
  enter() { TL.get(View.page); },
  leave() { /* a seleção continua valendo na ferramenta Selecionar */ },
  panel() {
    const n = tselHas() ? tselText().length : 0;
    return [
      P_.sec("Como selecionar", [P_.seg([{ v: "flow", label: "Seguir o texto" }, { v: "rect", label: "Retângulo" }], TSel.mode, (v) => { TSel.mode = v; prefs.set("tselMode", v); renderPanel(); }),
        P_.hint(TSel.mode === "flow"
          ? "Arraste do começo ao fim do trecho, como num leitor de PDF. Duplo clique pega uma palavra."
          : "Arraste uma caixa em volta do que quer. Bom para plantas e tabelas: cada linha da folha vira uma linha, e as colunas vão separadas para colar no Excel.")]),
      P_.sec("Copiar", [
        P_.btn(n ? `Copiar ${n} ${n === 1 ? "caractere" : "caracteres"}` : "Copiar", "copy", () => tselCopy(), "primary", { disabled: !n }),
        P_.btn("Copiar todo o texto desta folha", "textsel", () => tselCopyPage(View.page)),
        P_.hint("<kbd>Ctrl</kbd>+<kbd>C</kbd> copia · <kbd>Ctrl</kbd>+<kbd>A</kbd> seleciona a folha toda · <kbd>Esc</kbd> limpa. Folhas escaneadas (imagem) não têm texto para copiar."),
      ]),
    ];
  },
  hover(e, at) {
    if (!e || !at || !at.inside) { setCursor(""); return; }
    TL.get(at.page);
    setCursor(TSel.mode === "rect" ? "cross" : "text");
  },
  down(e, at) {
    if (!at || !at.inside) { tselClear(); return startPan(e); }
    return tselDrag(at, TSel.mode);
  },
  dblclick(e, at) { if (at && at.inside && TSel.mode === "flow") tselWord(at); },
  keydown(e) { return tselKey(e); },
  escape() { return tselClear(); },
};
