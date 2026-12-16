/*
 * Inserir: texto, nota, nuvem de revisão, seta, retângulo e marca-texto.
 */

const STYLE_DEFAULTS = {
  text: { font: "sans", size: 11, bold: false, italic: false, color: [0, 0, 0] },
  note: { size: 10 },
  shape: { color: [0.84, 0.1, 0.12], width: 1.5 },
  cloud: { color: [0.84, 0.1, 0.12], width: 1.5 },
  arrow: { color: [0.84, 0.1, 0.12], width: 1.8 },
  hl: { color: [1, 0.9, 0.2] },
  ink: { color: [0.1, 0.4, 0.86], width: 2, soft: false, brush: "pen", smooth: true, arrow: "none", label: "", lrep: false, lsize: 8, fade: 4, recent: [] },
};
const Style = (() => {
  const saved = prefs.get("style", null) || {};
  const out = {};
  for (const k of Object.keys(STYLE_DEFAULTS)) out[k] = Object.assign({}, STYLE_DEFAULTS[k], saved[k] || {});
  // (3.20) o antigo "traço translúcido" virou o pincel Marcador
  if (saved.ink && saved.ink.soft && !saved.ink.brush) out.ink.brush = "marker";
  return out;
})();
function saveStyle() { prefs.set("style", Style); }

const WIDTHS = [{ v: 0.75, label: "Fino" }, { v: 1.5, label: "Médio" }, { v: 3, label: "Grosso" }];

// ------------------------------------------------------------------ texto e nota

function placeTextAt(i, x, y, kind) {
  const isNote = kind === "note";
  const style = isNote ? { size: Style.note.size, font: "sans", bold: false, italic: false, color: [0, 0, 0] } : Object.assign({}, Style.text);
  const pg = Doc.pages[i];
  const y0 = clamp(y - style.size * 0.65, 0, Math.max(0, pg.h - style.size));
  const x0 = clamp(x - (isNote ? 0 : style.size * 0.12), 0, Math.max(0, pg.w - 20));
  const ed = openEditor({
    page: i, kind: isNote ? "note" : "text", x: x0, y: y0, wrap: isNote ? 170 : 0, text: "",
    size: style.size, font: style.font, bold: style.bold, italic: style.italic, color: style.color,
    onCommit: (t) => {
      if (!isNote) { Object.assign(Style.text, style); saveStyle(); }
      else { Style.note.size = style.size; saveStyle(); }
      if (!t.trim()) return;
      const spec = isNote ? { kind: "note", text: t, px: x0, py: y0, size: style.size, wrap: 170 }
        : { kind: "text", text: t, px: x0, py: y0, font: style.font, size: style.size, bold: style.bold, italic: style.italic, color: style.color };
      objAdd(i, spec, isNote ? "nota" : "texto");
    },
  });
  if (ed) fbForEditor(ed, style, isNote);
}

function textToolDown(kind) {
  return function (e, at) {
    if (!at.inside) return null;
    const o = objectAt(at.page, at.x, at.y);
    if (o && o.ours && (o.kind === "text" || o.kind === "note")) {
      return { up: (ev, moved) => { if (!moved) editTextObject(at.page, o); } };
    }
    return { up: (ev, moved) => { if (!moved) placeTextAt(at.page, at.x, at.y, kind); } };
  };
}
function textToolHover(e, at) {
  if (!e || !at || !at.inside) { setCursor(""); return; }
  const o = objectAt(at.page, at.x, at.y);
  setCursor(o && o.ours && (o.kind === "text" || o.kind === "note") ? "pointer" : "text");
}

Tools.text = {
  id: "text", label: "Texto", icon: "text", key: "T", cursor: "text", title: "Inserir texto",
  panel() {
    const s = Style.text, set = (k, v) => { s[k] = v; saveStyle(); renderPanel(); };
    return [
      P_.sec(null, [P_.hint("Clique onde o texto deve começar e digite. <kbd>Enter</kbd> quebra a linha; <kbd>Ctrl</kbd>+<kbd>Enter</kbd> ou clicar fora termina."),
        P_.hint("Para trocar um texto que já está no PDF, use <b>Substituir</b>.")]),
      P_.sec("Letra", [
        P_.seg([{ v: "sans", label: "Sem serifa" }, { v: "serif", label: "Com serifa" }, { v: "mono", label: "Fixa" }], s.font, (v) => set("font", v)),
        el("div", { class: "row" }, [
          P_.num(s.size, { min: 4, max: 200, step: 0.5, unit: "pt", label: "Tamanho", onChange: (v) => set("size", v) }),
          el("span", { class: "grow" }),
          el("button", { class: "btn sq" + (s.bold ? " on" : ""), title: "Negrito", onclick: () => set("bold", !s.bold) }, [ic("bold", 18)]),
          el("button", { class: "btn sq" + (s.italic ? " on" : ""), title: "Itálico", onclick: () => set("italic", !s.italic) }, [ic("italic", 18)]),
        ]),
      ]),
      P_.sec("Cor", [P_.swatches(PALETTE, s.color, (c) => set("color", c))]),
    ];
  },
  hover: textToolHover,
  down: textToolDown("text"),
};

Tools.note = {
  id: "note", label: "Nota", icon: "note", key: "N", cursor: "text", title: "Nota de revisão",
  panel() {
    return [
      P_.sec(null, [P_.hint("Clique na folha e escreva. A nota fica num bloco amarelo, como um lembrete colado na prancha. Arraste as laterais para mudar a largura.")]),
      P_.sec("Tamanho da letra", [P_.num(Style.note.size, { min: 5, max: 60, step: 0.5, unit: "pt", label: "Tamanho", onChange: (v) => { Style.note.size = v; saveStyle(); } })]),
    ];
  },
  hover: textToolHover,
  down: textToolDown("note"),
};

// ------------------------------------------------------------------ nuvem e retângulo

function boxTool(kind) {
  const key = kind === "cloud" ? "cloud" : "shape";
  return {
    hover(e, at) { setCursor(at && at.inside ? "cross" : ""); },
    down(e, at) {
      if (!at.inside) return null;
      const i = at.page;
      return areaDrag(i, at, "m-draw", (r, start) => {
        const st = Style[key];
        if (!r) {
          // clique sem arrastar: um tamanho padrão a partir do ponto
          const pg = Doc.pages[i], w = 110, h = 64;
          r = [clamp(start[0] - w / 2, 0, pg.w - w), clamp(start[1] - h / 2, 0, pg.h - h), 0, 0];
          r[2] = r[0] + w; r[3] = r[1] + h;
        }
        objAdd(i, { kind, rect: r, color: st.color, width: st.width }, kind === "cloud" ? "nuvem de revisão" : "retângulo").then((id) => { if (id && Tool === Tools[kind]) { /* continua na ferramenta */ } });
      });
    },
  };
}

function strokePanel(key, hint) {
  const s = Style[key], set = (k, v) => { s[k] = v; saveStyle(); renderPanel(); };
  return [
    P_.sec(null, [P_.hint(hint)]),
    P_.sec("Cor", [P_.swatches(PALETTE, s.color, (c) => set("color", c))]),
    P_.sec("Traço", [P_.seg(WIDTHS, WIDTHS.reduce((a, w) => Math.abs(w.v - s.width) < Math.abs(a - s.width) ? w.v : a, WIDTHS[0].v), (v) => set("width", v))]),
    P_.sec(null, [P_.hint("Depois de inserir, use <b>Selecionar</b> para mover, mudar o tamanho ou a cor.")]),
  ];
}

// a nuvem de revisão (com número de revisão) fica em 59_equip_rev.js

Tools.rect = Object.assign({
  id: "rect", label: "Retângulo", icon: "rect", key: "Q", cursor: "cross",
  undoBar: { many: "retângulos", one: "retângulo", match: (o) => o.kind === "rect" },
  panel() { return strokePanel("shape", "Arraste para desenhar um retângulo de destaque."); },
}, boxTool("rect"));

// ------------------------------------------------------------------ seta

Tools.arrow = {
  id: "arrow", label: "Seta", icon: "arrow", key: "A", cursor: "cross",
  undoBar: { many: "setas", one: "seta", match: (o) => o.kind === "arrow" },
  panel() { return strokePanel("arrow", "Arraste do começo até a ponta da seta."); },
  hover(e, at) { setCursor(at && at.inside ? "cross" : ""); },
  down(e, at) {
    if (!at.inside) return null;
    const i = at.page, a = [at.x, at.y];
    let b = a;
    return {
      move(ev) {
        b = ptOn(i, ev);
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 9 / View.S() * 1.4;
        const h1 = [b[0] - L * Math.cos(ang - 0.42), b[1] - L * Math.sin(ang - 0.42)], h2 = [b[0] - L * Math.cos(ang + 0.42), b[1] - L * Math.sin(ang + 0.42)];
        ovSet(i, "tool", `<line class="m-draw" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><polyline class="m-draw" points="${h1[0]},${h1[1]} ${b[0]},${b[1]} ${h2[0]},${h2[1]}"/>`);
      },
      up(ev, moved) {
        ovSet(i, "tool", "");
        if (!moved || Math.hypot(b[0] - a[0], b[1] - a[1]) < 4) { if (!moved) toast("Arraste para desenhar a seta."); return; }
        objAdd(i, { kind: "arrow", a, b, color: Style.arrow.color, width: Style.arrow.width }, "seta");
      },
      cancel() { ovSet(i, "tool", ""); },
    };
  },
};

// ------------------------------------------------------------------ desenho à mão livre

const INK_WIDTHS = [{ v: 1, label: "Fino" }, { v: 2, label: "Médio" }, { v: 4, label: "Grosso" }, { v: 8, label: "Extra" }];
const INK_BRUSHES = [
  { v: "pen", label: "Caneta", sub: "Traço firme, sempre da mesma espessura", svg: '<svg viewBox="0 0 44 20"><path d="%W" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>' },
  { v: "brush", label: "Pincel", sub: "Engrossa e afina com a força da caneta (mesa digitalizadora) ou com a velocidade da mão", svg: '<svg viewBox="0 0 44 20"><path d="M2 14 C 8 3, 14 3, 20 10 S 32 20, 42 6 C 32 16, 22 9, 20 12 S 9 6, 2 14 Z" fill="currentColor"/></svg>' },
  { v: "marker", label: "Marcador", sub: "Largo e translúcido, para destacar", svg: '<svg viewBox="0 0 44 20"><path d="%W" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="6"/></svg>' },
  { v: "sketch", label: "Esboço", sub: "Traço duplo com a ponta passando, com cara de croqui feito à mão", svg: '<svg viewBox="0 0 44 20"><path d="M0 15 C 8 4, 14 4, 20 11 S 32 18, 44 5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M1 13 C 8 5, 15 3, 21 10 S 33 19, 43 7" fill="none" stroke="currentColor" stroke-opacity=".6" stroke-width="1.1"/></svg>' },
  { v: "dash", label: "Tracejado", sub: "Para o que está escondido, embaixo ou a demolir", svg: '<svg viewBox="0 0 44 20"><path d="%W" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 3"/></svg>' },
  { v: "dot", label: "Pontilhado", svg: '<svg viewBox="0 0 44 20"><path d="%W" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="0 4.5"/></svg>' },
  { v: "axis", label: "Traço e ponto", sub: "Para eixos e linhas de centro", svg: '<svg viewBox="0 0 44 20"><path d="%W" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="9 3 0 3"/></svg>' },
  { v: "laser", label: "Some sozinho", sub: "Aponta e desaparece em alguns segundos; não fica no PDF", svg: '<svg viewBox="0 0 44 20"><path d="%W" fill="none" stroke="#e5262d" stroke-width="2.4" stroke-linecap="round" style="filter:drop-shadow(0 0 2px #ff5a5f)"/></svg>' },
].map((b) => Object.assign(b, { svg: b.svg.replace("%W", "M2 14 C 8 4, 14 4, 20 11 S 32 18, 42 6") }));
const DRAW_PALETTE = [
  { name: "Preto", c: [0, 0, 0] }, { name: "Cinza escuro", c: [0.33, 0.33, 0.35] }, { name: "Cinza", c: [0.6, 0.6, 0.62] },
  { name: "Vermelho", c: [0.84, 0.1, 0.12] }, { name: "Vinho", c: [0.55, 0.08, 0.2] }, { name: "Laranja", c: [0.93, 0.47, 0.05] },
  { name: "Amarelo", c: [0.96, 0.78, 0.05] }, { name: "Verde-limão", c: [0.45, 0.75, 0.15] }, { name: "Verde", c: [0.07, 0.53, 0.26] },
  { name: "Verde-água", c: [0.05, 0.6, 0.58] }, { name: "Azul-claro", c: [0.2, 0.65, 0.95] }, { name: "Azul", c: [0.1, 0.4, 0.86] },
  { name: "Azul-marinho", c: [0.08, 0.17, 0.45] }, { name: "Roxo", c: [0.45, 0.2, 0.75] }, { name: "Rosa", c: [0.9, 0.3, 0.6] },
  { name: "Marrom", c: [0.5, 0.3, 0.13] },
];

/** Tira pontos quase em linha reta (Ramer–Douglas–Peucker), para o traço ficar leve e liso. */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, dmax = tol;
    for (let k = a + 1; k < b; k++) { const d = distToSeg(pts[k][0], pts[k][1], pts[a], pts[b]); if (d > dmax) { dmax = d; best = k; } }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, k) => keep[k]);
}
const r2 = (v) => Math.round(v * 100) / 100;

Tools.draw = {
  id: "draw", label: "Desenhar", icon: "pen", key: "D", cursor: "pen", title: "Desenhar à mão livre",
  undoBar: { many: "traços à mão", one: "traço à mão", match: (o) => o.kind === "pen" || o.kind === "ink" },
  panel() {
    const s = Style.ink, set = (k, v) => { s[k] = v; saveStyle(); renderPanel(); };
    const laser = s.brush === "laser";
    const label = el("input", { class: "field", type: "text", maxlength: 80, placeholder: "Ex.: AF 25 mm, gás, dreno", "aria-label": "Nome no traço" });
    label.value = s.label || "";
    label.addEventListener("input", () => { s.label = label.value; saveStyle(); });
    label.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); label.blur(); } });
    const custom = el("input", { type: "color", class: "sw-custom", title: "Outra cor", "aria-label": "Outra cor" });
    custom.value = "#" + s.color.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
    custom.addEventListener("change", () => { const h = custom.value; set("color", [1, 3, 5].map((k) => Math.round(parseInt(h.slice(k, k + 2), 16) / 255 * 1000) / 1000)); });
    const recent = (s.recent || []).filter((c) => !DRAW_PALETTE.some((p) => sameColor(p.c, c)));
    return [
      P_.sec(null, [P_.hint(laser
        ? "Desenhe para apontar algo na tela: o traço <b>some sozinho</b> depois de alguns segundos e não entra no PDF. Bom para reuniões e para mostrar algo na tela."
        : "Segure o botão e desenhe na folha. O traço sai com a <b>mesma espessura</b> que você vê ao desenhar. Cada traço vira um objeto: com <b>Selecionar</b> dá para mover, mudar o tamanho, a cor ou o nome.")]),
      P_.sec("Pincel", [el("div", { class: "brush-grid" }, INK_BRUSHES.map((b) => el("button", {
        class: "brush" + (s.brush === b.v ? " on" : ""), title: b.sub || b.label, "aria-label": b.label, "aria-pressed": String(s.brush === b.v),
        onclick: () => set("brush", b.v),
      }, [el("span", { class: "brush-ico", html: b.svg }), el("span", { text: b.label })])))]),
      P_.sec("Cor", [
        el("div", { class: "swatches" }, [
          ...DRAW_PALETTE.map((p) => { const b = el("button", { class: "sw" + (sameColor(p.c, s.color) ? " on" : ""), title: p.name, "aria-label": p.name, onclick: () => set("color", p.c) }); b.style.setProperty("--c", rgbCss(p.c)); return b; }),
          ...recent.map((c) => { const b = el("button", { class: "sw" + (sameColor(c, s.color) ? " on" : ""), title: "Usada há pouco", "aria-label": "Cor usada há pouco", onclick: () => set("color", c) }); b.style.setProperty("--c", rgbCss(c)); return b; }),
          el("label", { class: "sw sw-pick", title: "Escolher outra cor" }, [custom]),
        ]),
      ]),
      P_.sec("Espessura do traço", [
        P_.seg(INK_WIDTHS, INK_WIDTHS.reduce((a, w) => Math.abs(w.v - s.width) < Math.abs(a - s.width) ? w.v : a, INK_WIDTHS[0].v), (v) => set("width", v)),
        el("div", { class: "row" }, [P_.num(s.width, { min: 0.25, max: 40, step: 0.25, unit: "pt", label: "Espessura", onChange: (v) => set("width", v) }),
          el("span", { class: "unit", text: "= " + fmtNum(s.width * 25.4 / 72) + " mm no papel" })]),
      ]),
      laser ? P_.sec("Some depois de", [P_.seg([{ v: 2, label: "2 s" }, { v: 4, label: "4 s" }, { v: 8, label: "8 s" }, { v: 15, label: "15 s" }], s.fade, (v) => set("fade", v))]) : null,
      laser ? null : P_.sec("Ponta de seta", [P_.seg([{ v: "none", label: "Nenhuma" }, { v: "end", label: "No fim" }, { v: "both", label: "Nas duas" }], s.arrow || "none", (v) => set("arrow", v))]),
      laser ? null : P_.sec("Nome no traço", [
        label,
        P_.seg([{ v: false, label: "No meio" }, { v: true, label: "Repetido" }], !!s.lrep, (v) => set("lrep", v)),
        P_.seg([{ v: 6, label: "Letra P" }, { v: 8, label: "M" }, { v: 11, label: "G" }], s.lsize, (v) => set("lsize", v)),
        P_.hint("O nome entra no meio da linha, como nos desenhos técnicos (\u2014 AF \u2014). Deixe em branco para não pôr nome."),
      ]),
      laser ? null : P_.sec(null, [P_.check("Suavizar o traço", s.smooth, (v) => set("smooth", v), "Deixa as curvas lisas, sem os tremidos da mão.")]),
      P_.sec(null, [P_.hint("<kbd>Shift</kbd> faz uma linha reta. <b>Botão direito</b> em cima de um traço apaga o traço (<kbd>Ctrl+Z</kbd> traz de volta).")]),
    ];
  },
  hover(e, at) { setCursor(at && at.inside ? "pen" : ""); },
  rightclick(e, at) {
    if (!at || !at.inside) return false;
    const o = objectAt(at.page, at.x, at.y);
    if (!o || !o.ours || (o.kind !== "pen" && o.kind !== "ink")) return false;
    objDelete(at.page, [o.id]).then(() => toast("Traço apagado. Ctrl+Z traz de volta."));
    return true;
  },
  down(e, at) {
    if (!at.inside) return null;
    const i = at.page, st = Style.ink, brush = st.brush;
    const pts = [[at.x, at.y]], meta = [{ t: e.timeStamp, p: e.pointerType === "pen" ? e.pressure : 0, x: e.clientX, y: e.clientY }];
    const svgLine = (list) => inkPreview(list, st);
    let straight = false;
    ovSet(i, "tool", svgLine(pts));
    return {
      move(ev) {
        const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
        for (const ce of (evs.length ? evs : [ev])) { pts.push(ptOn(i, ce)); meta.push({ t: ce.timeStamp, p: ce.pointerType === "pen" ? ce.pressure : 0, x: ce.clientX, y: ce.clientY }); }
        straight = ev.shiftKey;
        ovSet(i, "tool", svgLine(straight ? [pts[0], pts[pts.length - 1]] : pts));
      },
      up(ev, moved) {
        if (brush === "laser") { ovSet(i, "tool", ""); inkFade(i, svgLine(straight ? [pts[0], pts[pts.length - 1]] : pts), st.fade || 4); return; }
        const tol = Math.max(0.15, 0.5 / View.S());
        let idx = straight ? [0, pts.length - 1] : simplifyIdx(pts, tol);
        if (idx.length === 1) idx = [0];
        if (brush === "brush" && !straight) {
          // o pincel guarda pontos a cada 3 pt, para a largura variar ao longo do traço
          const keep = new Set(idx); let last = 0;
          for (let k = 1; k < pts.length - 1; k++) if (Math.hypot(pts[k][0] - pts[last][0], pts[k][1] - pts[last][1]) >= 3) { keep.add(k); last = k; }
          idx = [...keep].sort((a, b) => a - b);
        }
        const list = idx.map((k) => [r2(pts[k][0]), r2(pts[k][1])]);
        const spec = { kind: "pen", brush, pts: list, color: st.color, width: st.width, smooth: st.smooth !== false, arrow: st.arrow, label: st.label, lsize: st.lsize, lrep: st.lrep };
        if (brush === "brush") { const w = inkWidths(meta); spec.ws = straight ? [1, 1] : idx.map((k) => w[k]); }
        rememberColor(st.color);
        objAdd(i, spec, "desenho").then(() => ovSet(i, "tool", ""));
      },
      cancel() { ovSet(i, "tool", ""); },
    };
  },
};

/** Prévia do traço na tela, na mesma espessura do papel (a camada de cima é desenhada em pontos da folha). */
function inkPreview(list, st) {
  const w = st.width, color = rgbCss(st.color), b = st.brush;
  const op = b === "marker" ? 0.45 : 1;
  const dash = b === "dash" ? `${Math.max(4, w * 4)} ${Math.max(3, w * 2.5)}` : b === "dot" ? `0 ${Math.max(2.5, w * 2.4)}` : b === "axis" ? `${Math.max(9, w * 9)} ${Math.max(2.5, w * 2.2)} 0 ${Math.max(2.5, w * 2.2)}` : "";
  const glow = b === "laser" ? ` filter="drop-shadow(0 0 ${Math.max(2, w)}px ${color})"` : "";
  return `<polyline points="${list.map((p) => p[0] + "," + p[1]).join(" ")}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${w}" stroke-linecap="${b === "marker" ? "butt" : "round"}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""} style="vector-effect:none"${glow}/>`;
}
/** Traço que some sozinho depois de alguns segundos (não vai para o PDF). */
function inkFade(i, html, secs) {
  const st = PV[i];
  if (!st || !st.near || !st.ov) return;
  let g = st.ov.querySelector(".ink-fade");
  if (!g) { g = svgEl("g", { class: "ink-fade" }); st.ov.append(g); }
  const t = svgEl("g");
  t.innerHTML = html;
  g.append(t);
  setTimeout(() => { t.style.transition = "opacity .8s"; t.style.opacity = "0"; setTimeout(() => t.remove(), 900); }, secs * 1000);
}
/** Largura relativa de cada ponto do pincel: pela pressão da caneta (mesa digitalizadora) ou pela velocidade da mão. */
function inkWidths(meta) {
  const hasP = meta.some((m) => m.p > 0);
  let ws = meta.map((m, k) => {
    if (hasP) return 0.25 + 1.35 * (m.p || 0.5);
    if (!k) return 1;
    const a = meta[k - 1], dt = Math.max(1, m.t - a.t), v = Math.hypot(m.x - a.x, m.y - a.y) / dt;
    return clamp(1.35 - 0.3 * v, 0.35, 1.35);
  });
  if (!hasP) { let e = ws[0]; ws = ws.map((v) => (e = e * 0.7 + v * 0.3)); }
  const n = ws.length, tp = Math.min(5, Math.floor(n / 3));
  for (let k = 0; k < tp; k++) { ws[k] *= (k + 1) / (tp + 1); ws[n - 1 - k] *= (k + 1) / (tp + 1); }
  return ws.map((v) => Math.round(v * 100) / 100);
}
/** Como simplify, mas devolve os índices dos pontos que ficam. */
function simplifyIdx(pts, tol) {
  if (pts.length < 3) return pts.map((_, k) => k);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, dmax = tol;
    for (let k = a + 1; k < b; k++) { const d = distToSeg(pts[k][0], pts[k][1], pts[a], pts[b]); if (d > dmax) { dmax = d; best = k; } }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  const out = [];
  for (let k = 0; k < pts.length; k++) if (keep[k]) out.push(k);
  return out;
}
function rememberColor(c) {
  if (DRAW_PALETTE.some((p) => sameColor(p.c, c))) return;
  const s = Style.ink;
  s.recent = [c, ...(s.recent || []).filter((x) => !sameColor(x, c))].slice(0, 6);
  saveStyle();
}

// ------------------------------------------------------------------ marca-texto

/** Junta as palavras de cada linha num retângulo só. */
function lineQuads(c, idxs) {
  const out = [];
  let run = null;
  for (const n of [...idxs].sort((a, b) => a - b)) {
    const w = c.words[n];
    if (run && run.l === w.l && n === run.last + 1) { run.q[2] = w.q[2]; run.q[3] = w.q[3]; run.q[6] = w.q[6]; run.q[7] = w.q[7]; run.last = n; }
    else { if (run) out.push(run.q); run = { l: w.l, last: n, q: w.q.slice() }; }
  }
  if (run) out.push(run.q);
  return out;
}

Tools.highlight = {
  id: "highlight", label: "Marca-texto", icon: "highlight", key: "H", cursor: "text",
  undoBar: { many: "marcas de texto", one: "marca de texto", match: (o) => o.kind === "highlight" },
  panel() {
    const s = Style.hl;
    return [
      P_.sec(null, [P_.hint("Arraste por cima das palavras. Fora do texto, arraste um retângulo para destacar uma área do desenho.")]),
      P_.sec("Cor", [P_.swatches(HL_PALETTE, s.color, (c) => { s.color = c; saveStyle(); renderPanel(); })]),
    ];
  },
  hover(e, at) {
    if (!e || !at || !at.inside) { ovClear("hover"); return; }
    const n = Words.at(at.page, at.x, at.y, 1.5);
    setCursor(n >= 0 ? "text" : "cross");
  },
  down(e, at) {
    if (!at.inside) return null;
    const i = at.page;
    return wordSweep(i, at, {
      cls: "m-hit",
      done: (sel, rect, moved) => {
        const c = Words.get(i);
        let quads = null;
        if (sel.length && c) quads = lineQuads(c, sel);
        else if (rect && rect[2] - rect[0] > 2 && rect[3] - rect[1] > 2) quads = [rectQuad(rect)];
        if (!quads) return;
        objAdd(i, { kind: "highlight", quads, color: Style.hl.color }, "marca-texto");
      },
    });
  },
};
