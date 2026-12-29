/*
 * Levantamento sobre a planta (ferramenta "Medir", tecla M).
 *   - Ler áreas:  clique no ambiente; o editor acha a área escrita (ex.: "40,57 m²"), o nome e o pé-direito.
 *   - Área:       clique nos cantos; dá área e perímetro. "Recorte" desconta (pilar, vazio). Com pé-direito, dá o volume.
 *   - Distância:  dois cliques (régua).
 *   - Trajeto:    vários cliques; soma os trechos (tubo, eletroduto, cabo), por sistema, com acréscimo em %.
 *                 Pode desenhar a linha na folha, na cor do sistema, com o comprimento escrito.
 *   - Contar:     clique em cada símbolo (ponto de água, ralo, tomada…); ou conte um texto (ex.: "TUG") nas folhas;
 *                 ou "Achar iguais": um retângulo em volta de um desenho de exemplo acha os iguais na folha.
 * A escala é lida da folha ("ESC.: 1/50"), escolhida na lista ou calibrada numa cota.
 * A lista fica por aba e não altera o arquivo, a não ser que se insira algo na folha.
 */

const Areas = {
  byDoc: new Map(),             // id da aba → estado (veja areasState)
  seq: 1,
  mode: prefs.get("areasMode", "read"),
  draft: null,                  // em andamento: { page, pts: [[x,y]], cur: [x,y] }
  cal: null,                    // calibração em andamento: { page, a, b }
  placing: null,                // próximo clique insere algo na folha: "table" | "legend"
  sub: false,                   // próxima área é recorte
  sys: prefs.get("surveySys", "af"),
  drawPath: prefs.get("surveyDraw", true),
  pathLabel: prefs.get("surveyPathLabel", true),
  cat: prefs.get("surveyCat", "pa"),
  simRot: prefs.get("simRot", false),          // Achar iguais: também nos ângulos abaixo
  simAngles: prefs.get("simAngles", "45"),
  simTextMode: "",              // Achar iguais: "" | "with" | "without" (texto junto do símbolo, ex.: 20A)
  simText: prefs.get("simText", ""),
  simSeen: null,                // ângulos das paredes da folha aberta (sugestão)
  similar: null,                // Contar › Achar iguais: { step: "box" } | { step: "review", page, hits, on: [bool] }
};
const PT_MM = 25.4 / 72;
/**
 * Texto proporcional à escala. Em 1:50 (e nas escalas menores: 1:75, 1:100…) o texto tem o tamanho normal de um desenho no
 * papel; numa folha mais ampliada (1:25, 1:20, 1:10…) cresce na mesma proporção do desenho, para continuar legível ao lado
 * dos textos da planta. `scaleK` é esse fator (1 em 1:50; 2 em 1:25; no máximo 12).
 */
const MPP50 = PT_MM * 50 / 1000;
function scaleK(mpp) { return mpp > 0 ? clamp(MPP50 / mpp, 1, 12) : 1; }
function pageTextK(i) { let mpp = null; try { mpp = areaMpp(i); } catch (e) { /* sem escala */ } return scaleK(mpp); }
/**
 * Tamanho (em pontos da folha) dos textos de tela das medidas: presos à folha — aproximando a vista eles crescem junto com a
 * planta, como os textos do desenho — com `pt` pontos em 1:50 e nunca menores que `px` pixels na tela (vista afastada).
 */
function sheetFs(i, pt, px, maxPx) {
  const S = View.S(), fs = Math.max((px || 11) / S, (pt || 7) * pageTextK(i));
  return maxPx ? Math.min(fs, maxPx / S) : fs;
}
const SCALES = [20, 25, 50, 75, 100, 125, 200, 250, 500, 1000];

/** Sistemas de rede: cor da linha e camada onde ela entra. */
const SYSTEMS = [
  { v: "af", label: "Água fria", short: "AF", c: [0.1, 0.4, 0.86], layer: "Hidráulica" },
  { v: "aq", label: "Água quente", short: "AQ", c: [0.84, 0.1, 0.12], layer: "Hidráulica" },
  { v: "es", label: "Esgoto", short: "ES", c: [0.5, 0.3, 0.12], layer: "Esgoto e pluvial" },
  { v: "ap", label: "Água pluvial", short: "AP", c: [0.07, 0.53, 0.26], layer: "Esgoto e pluvial" },
  { v: "gas", label: "Gás", short: "GÁS", c: [0.88, 0.58, 0], layer: "Gás" },
  { v: "ele", label: "Elétrica", short: "ELE", c: [0.55, 0.2, 0.7], layer: "Elétrica" },
  { v: "pis", label: "Piscina", short: "PIS", c: [0, 0.6, 0.72], layer: "Piscina" },
  { v: "out", label: "Outro", short: "", c: [0.3, 0.3, 0.3], layer: "Geral" },
];
const sysOf = (v) => SYSTEMS.find((s) => s.v === v) || SYSTEMS[SYSTEMS.length - 1];

const COUNT_CATS_DEFAULT = [
  { id: "pa", name: "Ponto de água", c: [0.1, 0.4, 0.86] },
  { id: "ralo", name: "Ralo", c: [0.5, 0.3, 0.12] },
  { id: "tom", name: "Tomada", c: [0.55, 0.2, 0.7] },
  { id: "int", name: "Interruptor", c: [0.07, 0.53, 0.26] },
  { id: "lum", name: "Luminária", c: [0.88, 0.58, 0] },
];
const CAT_COLORS = [[0.84, 0.1, 0.12], [0, 0.6, 0.72], [0.3, 0.3, 0.3], [0.93, 0.35, 0.6], [0.45, 0.55, 0.1]];
function countCats() { return COUNT_CATS_DEFAULT.concat(prefs.get("countCats", [])); }
const catOf = (id) => countCats().find((c) => c.id === id) || { id, name: "?", c: [0.3, 0.3, 0.3] };

const MODES = [
  { v: "read", label: "Ler áreas", icon: "search", title: "Clicar nas áreas escritas na planta" },
  { v: "area", label: "Área", icon: "area", title: "Clicar nos cantos do ambiente" },
  { v: "dist", label: "Distância", icon: "ruler", title: "Dois cliques: régua" },
  { v: "path", label: "Trajeto", icon: "pen", title: "Tubo, eletroduto, cabo: soma os trechos" },
  { v: "count", label: "Contar", icon: "plus", title: "Pontos, ralos, tomadas…" },
  { v: "offset", label: "Offset", icon: "offset", title: "Linha paralela a outra, na distância escolhida (como o OFFSET do AutoCAD)" },
  { v: "arc", label: "Arco", icon: "arc", title: "Arco com o raio do Offset: centro, começo e fim" },
];
if (Areas.mode === "measure") Areas.mode = "area";
if (!MODES.some((m) => m.v === Areas.mode)) Areas.mode = "read";

function areasState() {
  let s = Areas.byDoc.get(Tabs.active);
  if (!s) { s = { items: [], scale: null, measures: 0, n: {}, extra: prefs.get("surveyExtra", 0), pd: null }; Areas.byDoc.set(Tabs.active, s); }
  return s;
}
const fmt2 = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtArea = fmt2, fmtLen = fmt2;
const rgbHex = (c) => "#" + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("");

// ------------------------------------------------------------------ ler as áreas escritas na planta

/** "1.234,56" / "40,57" / "40.57" → número (ou NaN). */
function parseBR(t) {
  t = String(t).trim();
  if (!/^\d[\d.,]*$/.test(t)) return NaN;
  if (t.includes(",")) return parseFloat(t.replace(/\./g, "").replace(",", "."));
  const dots = (t.match(/\./g) || []).length;
  if (dots === 1 && /\.\d{1,2}$/.test(t)) return parseFloat(t);     // 40.57 → decimal
  return parseFloat(t.replace(/\./g, ""));
}
const UNIT_RE = /^(m²|m2|m\^2|m㎡|㎡)$/i;

/** Rótulos de área da página: [{ value, quad, rect, name, nameRect, pd }]. Guardado junto das palavras. */
function areaLabels(i) {
  const c = Words.get(i);
  if (!c) return null;
  if (c.areaLabels) return c.areaLabels;
  const W = c.words, out = [], used = new Set();
  const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  for (let n = 0; n < W.length; n++) {
    let t = W[n].t.replace(/^.*[=:]/, "");            // "A=40,57m²", "Área:40,57"
    let m = /^(\d[\d.,]*)(m²|m2|m\^2|㎡)$/i.exec(t), num = null, last = n;
    if (m) num = m[1];
    else if (/^\d[\d.,]*$/.test(t)) {
      const nx = W[n + 1], nx2 = W[n + 2];
      if (nx && nx.l === W[n].l && UNIT_RE.test(nx.t)) { num = t; last = n + 1; }
      else if (nx && nx.l === W[n].l && /^m$/i.test(nx.t) && nx2 && nx2.t === "2") { num = t; last = n + 2; }
      else if (nx && nx.l !== W[n].l && UNIT_RE.test(nx.t) && Math.abs(nx.q[1] - W[n].q[1]) < (W[n].q[5] - W[n].q[1]) * 0.8) { num = t; last = n + 1; }
    }
    if (num == null) continue;
    const value = parseBR(num.replace(/[.,]$/, ""));
    if (!isFinite(value) || value <= 0 || value > 1e6) continue;
    let rect = quadRect(W[n].q);
    for (let k = n + 1; k <= last; k++) rect = join(rect, quadRect(W[k].q));
    for (let k = n; k <= last; k++) used.add(k);
    out.push({ value, rect, quad: rectQuad(rect), n, name: "", nameRect: null, pd: null });
  }
  for (const lb of out) {
    const h = lb.rect[3] - lb.rect[1], cx = (lb.rect[0] + lb.rect[2]) / 2, half = Math.max(lb.rect[2] - lb.rect[0], h * 6);
    // nome do ambiente: as linhas de texto logo acima do número (até duas), na mesma coluna
    const lines = new Map();
    W.forEach((w, k) => {
      if (used.has(k)) return;
      const r = quadRect(w.q), wcx = (r[0] + r[2]) / 2;
      if (r[3] > lb.rect[1] + h * 0.3 || lb.rect[1] - r[3] > h * 4.2) return;     // acima e perto
      if (Math.abs(wcx - cx) > half) return;
      if (/^(PD|P\.D\.|H|HT)=?/i.test(w.t) || /\d+[.,]\d+m$/i.test(w.t)) return;    // "PD= 2,60m", cotas
      const key = w.l;
      if (!lines.has(key)) lines.set(key, []);
      lines.get(key).push({ w, r });
    });
    const sorted = [...lines.values()].map((ws) => {
      ws.sort((a, b) => a.r[0] - b.r[0]);
      let r = ws[0].r; for (const x of ws) r = join(r, x.r);
      return { text: ws.map((x) => x.w.t).join(" "), r };
    }).sort((a, b) => b.r[3] - a.r[3]);                                             // de baixo para cima
    const pick = [];
    let bottom = lb.rect[1];
    for (const ln of sorted) {
      const lh = ln.r[3] - ln.r[1];
      if (bottom - ln.r[3] > Math.max(lh, h) * 1.9) break;                            // espaço grande: outro bloco
      if (/^\d[\d.,]*\s*(m²|m2)?$/i.test(ln.text)) continue;
      pick.unshift(ln); bottom = ln.r[1];
      if (pick.length === 2) break;
    }
    if (pick.length) {
      lb.name = pick.map((x) => x.text).join(" ").replace(/\s+/g, " ").trim();
      lb.nameRect = pick.reduce((a, x) => (a ? join(a, x.r) : x.r), null);
    }
    // pé-direito: "PD= 2,60m" logo abaixo
    for (let k = 0; k < W.length; k++) {
      const w = W[k];
      if (!/^P\.?D\.?/i.test(w.t)) continue;
      const r = quadRect(w.q);
      if (r[1] < lb.rect[1] || r[1] - lb.rect[3] > h * 3.5 || Math.abs((r[0] + r[2]) / 2 - cx) > half) continue;
      let txt = w.t;
      for (let j = k + 1; j < Math.min(W.length, k + 3) && W[j].l === w.l; j++) txt += " " + W[j].t;
      const mm = /(\d+[.,]\d+)/.exec(txt);
      if (mm) { const v = parseBR(mm[1]); if (v > 0.5 && v < 30) { lb.pd = v; break; } }
    }
  }
  c.areaLabels = out;
  return out;
}

/** Rótulo de área mais perto do ponto (dentro de uma distância razoável). */
function areaLabelAt(i, x, y) {
  const L = areaLabels(i);
  if (!L || !L.length) return null;
  const pg = Doc.pages[i], lim = Math.min(pg.w, pg.h) * 0.18;
  let best = null, bd = Infinity;
  for (const lb of L) {
    const r = lb.nameRect ? [Math.min(lb.rect[0], lb.nameRect[0]), lb.nameRect[1], Math.max(lb.rect[2], lb.nameRect[2]), lb.rect[3]] : lb.rect;
    const dx = Math.max(r[0] - x, 0, x - r[2]), dy = Math.max(r[1] - y, 0, y - r[3]);
    const d = Math.hypot(dx, dy);
    if (d < bd) { bd = d; best = lb; }
  }
  return bd <= lim ? best : null;
}

// ------------------------------------------------------------------ escala

/** Procura a escala escrita na folha ("ESC.: 1/50", "ESCALA 1:100"). */
const ScaleSeen = new Map();       // "aba:folha" → escala lida (as palavras são recarregadas a cada alteração da folha)
function areaScaleFromPage(i) {
  const key = Tabs.active + ":" + i, c = Words.get(i);
  if (!c) return ScaleSeen.has(key) ? ScaleSeen.get(key) : null;
  if (c.scaleRead !== undefined) return c.scaleRead;
  c.scaleRead = areaScaleRead(c);
  ScaleSeen.set(key, c.scaleRead);
  return c.scaleRead;
}
/**
 * Rótulo de escala: "ESC", "ESC.", "ESC.:", "Escala", "Escala:", "ESCALAS" (e a palavra nos outros idiomas do programa).
 * Palavras que só começam igual ("Escada", "Escritório", "Escoamento") não são rótulo.
 */
const SCALE_LABEL = /^(?:esc(?:ala)?s?|scale|[ée]chelle|scala|ma(?:ß|ss)stab)[.:=]*$/i;
const scaleLabelWord = (t) => SCALE_LABEL.test(String(t).replace(/^[^A-Za-zÀ-ÿ]+/, ""));
/** Outros rótulos de carimbo, donos de números parecidos com escala ("Prancha: 1/5", "Folha 1/3"): palavra terminada em ":" ou destas. */
const OTHER_LABEL = /^(?:folhas?|fls?|pranchas?|p[áa]g(?:ina)?s?|rev(?:is[ãa]o)?|data|des(?:enho)?|n[ºo°]?|sheet|page)[.:]*$|:$/i;
/**
 * Lê a escala escrita na folha. Acha os valores ("1:50", "1/50", também escritos com espaços: "1 : 50") e fica com os que têm
 * um rótulo de escala: colado ("ESC.:1/50"), na mesma linha ("ESCALA 1:100"), logo em seguida, ou perto na folha — é o caso
 * do carimbo, em que "Escala:" fica em cima, pequeno, e o valor embaixo, na mesma casa. No carimbo, cada valor é do rótulo mais
 * perto que vem antes dele (em cima ou à esquerda, no sentido do texto): assim o "1/5" de "Prancha:" não vira escala.
 * Sem rótulo junto, vale o valor único escrito com dois-pontos se a folha tiver a palavra "escala".
 * Com mais de um valor diferente, fica o que aparece mais (empatou, o primeiro) e `c.scaleAll` guarda todos.
 */
function areaScaleRead(c) {
  const W = c.words, cands = [], labels = [], others = [];
  const boxOf = (a, b) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = a; k <= b; k++) { const q = W[k].q; if (!q) continue; for (let j = 0; j < 8; j += 2) { x0 = Math.min(x0, q[j]); x1 = Math.max(x1, q[j]); y0 = Math.min(y0, q[j + 1]); y1 = Math.max(y1, q[j + 1]); } }
    return x0 === Infinity ? null : [x0, y0, x1, y1]; };
  const gap = (A, B) => (A && B ? Math.hypot(Math.max(0, A[0] - B[2], B[0] - A[2]), Math.max(0, A[1] - B[3], B[1] - A[3])) : Infinity);
  // o valor vem depois do rótulo, no sentido em que o rótulo está escrito (vale para folha deitada e texto na vertical)
  const after = (w, box) => { const q = w.q; if (!q || !box) return false;
    const ex = q[2] - q[0], ey = q[3] - q[1], L = Math.hypot(ex, ey) || 1, dx = q[4] - q[0], dy = q[5] - q[1], H = Math.hypot(dx, dy) || 1;
    const cx = (box[0] + box[2]) / 2 - q[0], cy = (box[1] + box[3]) / 2 - q[1];
    return (cx * dx + cy * dy) / H > -0.6 * H && (cx * ex + cy * ey) / L > -2 * H; };
  for (let n = 0; n < W.length; n++) {
    if (scaleLabelWord(W[n].t)) labels.push(n); else if (OTHER_LABEL.test(W[n].t) && /[A-Za-zÀ-ÿ]/.test(W[n].t)) others.push(n);
    // o valor pode vir numa palavra só ou em até três seguidas na mesma linha ("1", ":", "50")
    let t = "";
    for (let k = n; k < Math.min(W.length, n + 3) && W[k].l === W[n].l; k++) {
      t += W[k].t;
      const m = /^(.*?)1([:/])(\d{1,4})[).,;]*$/.exec(t);
      if (!m || !+m[3]) continue;
      if (m[1] && !(k === n && scaleLabelWord(m[1]))) continue;                 // algo antes do 1: só vale o rótulo colado ("ESC.:1/50")
      if (!m[1] && n > 0 && W[n - 1].l === W[n].l && /\d$/.test(W[n - 1].t) && gap(boxOf(n - 1, n - 1), boxOf(n, n)) < (W[n].s || 6) * 0.2) continue;   // pedaço de um número maior
      cands.push({ d: +m[3], n, last: k, box: boxOf(n, k), colon: m[2] === ":", own: m[1] ? "scale" : null });
      n = k; break;
    }
  }
  c.scaleAll = [];
  if (!cands.length) return null;
  for (const x of cands) {
    if (x.own) continue;
    // rótulo de escala na mesma linha, antes do valor, ou a palavra imediatamente anterior
    if (labels.some((L) => L < x.n && (W[L].l === W[x.n].l || L === x.n - 1))) { x.own = "scale"; continue; }
    if (others.some((L) => L < x.n && W[L].l === W[x.n].l)) { x.own = "other"; continue; }
    // carimbo: o rótulo mais perto que vem antes do valor
    let bd = Infinity;
    for (const [list, kind] of [[labels, "scale"], [others, "other"]]) for (const L of list) {
      const g = gap(boxOf(L, L), x.box);
      if (g <= Math.max(12, (W[L].s || 6) * 6) && g < bd && after(W[L], x.box)) { bd = g; x.own = kind; }
    }
  }
  let use = cands.filter((x) => x.own === "scale");
  if (!use.length && labels.length) { const livre = cands.filter((x) => x.colon && !x.own); if (new Set(livre.map((x) => x.d)).size === 1) use = livre; }
  if (!use.length) return null;
  const cnt = new Map(); for (const x of use) cnt.set(x.d, (cnt.get(x.d) || 0) + 1);
  c.scaleAll = [...cnt.keys()];
  let d = use[0].d; for (const [k, v] of cnt) if (v > cnt.get(d)) d = k;
  return d;
}
/** As escalas diferentes escritas na folha `i` (quase sempre uma só). */
function areaScalesOnPage(i) { const c = Words.get(i); areaScaleFromPage(i); return (c && c.scaleAll) || []; }
/** Metros reais por ponto do PDF na página `i` (ou null, se não houver escala). */
function areaMpp(i) {
  const s = areasState().scale;
  if (s && s.kind === "cal") {
    // calibrou numa folha com escala escrita: as outras folhas recebem a mesma correção, proporcional à escala delas
    const d = s.ratio ? areaScaleFromPage(i) : null;
    return d ? PT_MM * d / 1000 * s.ratio : s.mpp;
  }
  const denom = s && s.kind === "scale" ? s.denom : areaScaleFromPage(i);
  return denom ? PT_MM * denom / 1000 : null;
}
function areaScaleLabel(i) {
  const s = areasState().scale;
  if (s && s.kind === "cal") return "calibrada (" + s.label + ")";
  if (s && s.kind === "scale") return "1:" + s.denom;
  const d = areaScaleFromPage(i);
  return d ? "1:" + d + " (lida da folha)" : null;
}

function polyArea(pts) {
  let a = 0;
  for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) a += (pts[j][0] + pts[k][0]) * (pts[j][1] - pts[k][1]);
  return Math.abs(a / 2);
}
function polyLen(pts, closed) {
  let L = 0;
  for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  if (closed && pts.length > 2) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  return L;
}
function polyCentroid(pts) {
  let x = 0, y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length, y / pts.length];
}

/** Recalcula os valores medidos com a escala atual (depois de escolher ou calibrar). */
function areasRescale() {
  for (const it of areasState().items) {
    const mpp = areaMpp(it.page);
    if (!mpp) continue;
    if (it.kind === "area") { it.value = polyArea(it.pts) * mpp * mpp; it.perim = polyLen(it.pts, true) * mpp; it.mpp = mpp; }
    else if (it.kind === "dist" || it.kind === "path") { it.value = polyLen(it.pts) * mpp; it.mpp = mpp; }
  }
}

// ------------------------------------------------------------------ lista

function nextName(st, key, base) { st.n[key] = (st.n[key] || 0) + 1; return base + " " + st.n[key]; }

function areasToggleLabel(i, lb) {
  const st = areasState();
  const k = st.items.findIndex((it) => it.kind === "read" && it.page === i && Math.abs(it.rect[0] - lb.rect[0]) < 0.5 && Math.abs(it.rect[1] - lb.rect[1]) < 0.5);
  if (k >= 0) st.items.splice(k, 1);
  else st.items.push({ id: Areas.seq++, kind: "read", page: i, name: lb.name || "Ambiente", value: lb.value, rect: lb.rect, nameRect: lb.nameRect, pd: lb.pd });
  areasChanged();
}
function needScale(i) {
  if (areaMpp(i)) return true;
  toast("Escolha a escala da folha (ou calibre numa cota) no painel antes de medir.", { kind: "warn", ms: 6000 });
  areasPanelOpen();
  return false;
}
function areasAddArea(i, pts) {
  if (!needScale(i)) return;
  const mpp = areaMpp(i), st = areasState(), sub = Areas.sub;
  st.items.push({ id: Areas.seq++, kind: "area", page: i, name: nextName(st, sub ? "sub" : "area", sub ? "Recorte" : "Medição"), sub, pts, mpp, value: polyArea(pts) * mpp * mpp, perim: polyLen(pts, true) * mpp, pd: null });
  areasChanged();
}
function areasAddDist(i, pts) {
  if (!needScale(i)) return;
  const mpp = areaMpp(i), st = areasState();
  st.items.push({ id: Areas.seq++, kind: "dist", page: i, name: nextName(st, "dist", "Distância"), pts, mpp, value: polyLen(pts) * mpp });
  areasChanged();
}
async function areasAddPath(i, pts) {
  if (!needScale(i)) return;
  const mpp = areaMpp(i), st = areasState(), sys = sysOf(Areas.sys);
  const it = { id: Areas.seq++, kind: "path", page: i, sys: sys.v, name: nextName(st, "path-" + sys.v, sys.label), pts, mpp, value: polyLen(pts) * mpp, objs: [] };
  st.items.push(it);
  areasChanged();
  if (Areas.drawPath) await areasDrawPathOnSheet(it);
}

function pathLabelText(it) { const sys = sysOf(it.sys); return (sys.short ? sys.short + " " : "") + fmtLen(it.value) + " m"; }

/** Desenha o trajeto na folha, na cor do sistema, e escreve o comprimento perto do maior trecho. */
async function areasDrawPathOnSheet(it) {
  const sys = sysOf(it.sys), pg = Doc.pages[it.page];
  const w = clamp(Math.min(pg.w, pg.h) / 450, 1, 3);
  const r = await run(() => Engine.call("addObject", it.page, { kind: "ink", strokes: [it.pts], color: sys.c, width: w, layer: sys.layer }));
  if (r) it.objs.push({ page: it.page, id: r.id });
  if (Areas.pathLabel) {
    let best = 1, bl = -1;
    for (let k = 1; k < it.pts.length; k++) { const L = Math.hypot(it.pts[k][0] - it.pts[k - 1][0], it.pts[k][1] - it.pts[k - 1][1]); if (L > bl) { bl = L; best = k; } }
    const a = it.pts[best - 1], b = it.pts[best];
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
    const size = Math.round(Math.max(clamp(Math.min(pg.w, pg.h) / 90, 5, 12), 7 * pageTextK(it.page)) * 2) / 2;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const off = size * 0.4, nx = Math.sin(ang * Math.PI / 180) * off, ny = -Math.cos(ang * Math.PI / 180) * off;
    const txt = pathLabelText(it);
    const t = await run(() => Engine.call("addObject", it.page, { kind: "text", text: txt, px: mx + nx, py: my + ny, size, color: sys.c, bold: true, anchor: "bl", angle: -ang, layer: sys.layer }));
    if (t) { it.objs.push({ page: it.page, id: t.id }); it.label = { page: it.page, id: t.id, text: txt }; }
  }
  await pagesChanged([it.page]);
  logAction(`Trajeto ${sys.label} desenhado na folha ${it.page + 1}`);
}

function areasCountClick(i, p) {
  const st = areasState(), tol = 7 / View.S();
  const k = st.items.findIndex((it) => it.kind === "pt" && it.page === i && it.cat === Areas.cat && Math.hypot(it.p[0] - p[0], it.p[1] - p[1]) < tol);
  if (k >= 0) st.items.splice(k, 1);
  else st.items.push({ id: Areas.seq++, kind: "pt", page: i, cat: Areas.cat, p });
  areasChanged();
}

/** Botão direito em Contar: em cima de uma marca, tira essa; fora, tira a última marcada. */
function areasCountRemove(i, p) {
  const st = areasState(), tol = 10 / View.S();
  let k = -1, best = tol;
  st.items.forEach((it, j) => {
    if (it.kind !== "pt" || it.page !== i) return;
    const d = Math.hypot(it.p[0] - p[0], it.p[1] - p[1]) - (it.cat === Areas.cat ? 0.5 / View.S() : 0);   // empate: prefere o item escolhido
    if (d < best) { best = d; k = j; }
  });
  let where = "";
  if (k < 0) {
    for (let j = st.items.length - 1; j >= 0; j--) if (st.items[j].kind === "pt" && st.items[j].cat === Areas.cat) { k = j; break; }
    if (k < 0) { toast(`Não há marcas de “${catOf(Areas.cat).name}” para tirar.`); return; }
    const it = st.items[k];
    if (it.page !== View.page) where = ` (estava na folha ${it.page + 1})`;
  }
  const it = st.items.splice(k, 1)[0];
  areasChanged();
  const n = st.items.filter((x) => x.kind === "pt" && x.cat === it.cat).length;
  toast(`Marca tirada${where}. “${catOf(it.cat).name}”: ${n}.`, { action: { label: "Pôr de volta", fn: () => { st.items.splice(Math.min(k, st.items.length), 0, it); areasChanged(); } } });
}
/** Arrastar com Shift em Contar: tira todas as marcas do item escolhido dentro do retângulo. */
function areasCountRemoveBox(i, r) {
  const st = areasState(), inside = (it) => it.kind === "pt" && it.page === i && it.cat === Areas.cat && it.p[0] >= r[0] && it.p[0] <= r[2] && it.p[1] >= r[1] && it.p[1] <= r[3];
  const gone = st.items.filter(inside);
  if (!gone.length) { toast(`Nenhuma marca de “${catOf(Areas.cat).name}” dentro do retângulo.`); return; }
  const before = st.items.slice();
  st.items = st.items.filter((it) => !inside(it));
  areasChanged();
  toast(`${gone.length} ${gone.length === 1 ? "marca tirada" : "marcas tiradas"} de “${catOf(Areas.cat).name}”.`, { action: { label: "Pôr de volta", fn: () => { areasState().items = before; areasChanged(); } } });
}

async function areasCountText(q, whole) {
  q = String(q || "").trim();
  if (!q) return;
  const r = await run(() => Engine.call("searchPages", { query: q, from: 0, to: Doc.pages.length, wholeWord: whole }));
  if (!r) return;
  const st = areasState();
  st.items = st.items.filter((it) => !(it.kind === "tcount" && it.text.toLowerCase() === q.toLowerCase()));
  st.items.push({ id: Areas.seq++, kind: "tcount", text: q, whole, hits: r.hits, value: r.hits.length, pages: [...new Set(r.hits.map((h) => h.page + 1))] });
  areasChanged();
  toast(r.hits.length ? `“${q}” aparece ${r.hits.length} ${r.hits.length === 1 ? "vez" : "vezes"}.` : `“${q}” não aparece no texto deste PDF.`);
}

// ------------------------------------------------------------------ Contar › Achar iguais

// depois de cada minuto procurando, pergunta se continua (os números só mudam nos testes)
const similarAskMs = () => window.__eqpAskMs || 60000;
const similarStepMs = () => window.__eqpStepMs || 1500;

function similarStart() {
  Areas.draft = null; Areas.cal = null; Areas.placing = null;
  Areas.similar = { step: "box" };
  ovClear("tool"); areasDrawAll(); renderPanel(); setCursor("cross");
  toast("Arraste um retângulo em volta de um desenho de exemplo.");
  similarSuggestAngles(View.page);
}
/** Ângulos dos desenhos girados: texto como "45" ou "30, 60" → [45] ou [30, 60] (só entre 1 e 89). */
function parseAngles(t) {
  const out = [];
  for (const p of String(t || "").split(/[^0-9.,]+/)) {
    const v = parseFloat(p.replace(",", "."));
    if (isFinite(v)) { const a = ((v % 90) + 90) % 90; if (a >= 1 && a <= 89 && !out.some((b) => Math.abs(b - a) < 0.5)) out.push(Math.round(a * 10) / 10); }
  }
  return out;
}
/** Olha as paredes da folha e, se houver alas giradas, sugere os ângulos (sem mudar o que a pessoa já escreveu). */
async function similarSuggestAngles(i) {
  try {
    const a = await Engine.call("pageAngles", i);
    if (!Areas.similar || Areas.similar.step !== "box") return;
    Areas.simSeen = a;
    if (a.length && !prefs.get("simAnglesTyped", false)) { Areas.simAngles = a.join(", "); Areas.simRot = true; }
    if (Tool === Tools.areas) renderPanel();
  } catch (e) { /* sem sugestão */ }
}
function similarCancel() {
  if (!Areas.similar) return false;
  Areas.similar = null; ovClear("tool"); areasDrawAll(); if (Tool === Tools.areas) renderPanel();
  return true;
}
const fmtMin = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? "menos de 1 minuto" : m === 1 ? "cerca de 1 minuto" : `cerca de ${m} minutos`; };

/** Pergunta, depois de cada minuto, se a procura continua. → { go, noAsk } */
async function similarAskContinue(elapsed, left, pct, count) {
  let noAsk = false;
  const cb = el("input", { type: "checkbox" });
  cb.addEventListener("change", () => { noAsk = cb.checked; });
  const body = el("div", null, [
    el("p", { text: `${(() => { const m = Math.max(1, Math.round(elapsed / 60000)); return `Faz ${m} ${m === 1 ? "minuto" : "minutos"} que estou procurando.`; })()} Conferi ${pct}% da folha e achei ${count} ${count === 1 ? "desenho igual" : "desenhos iguais"} até agora. Faltam ${fmtMin(left)}.` }),
    el("p", { text: "Se interromper, você confere e conta os que já foram achados." }),
    el("label", { class: "check" }, [cb, el("span", { text: "Não perguntar de novo nesta procura" })]),
  ]);
  const v = await dialog({
    title: "A procura está demorando",
    body,
    actions: [{ label: "Interromper", value: "stop" }, { label: "Continuar procurando", value: "go", kind: "primary" }],
  });
  return { go: v === "go", noAsk };
}

async function similarFind(i, rect) {
  if (Math.abs(rect[2] - rect[0]) < 2 || Math.abs(rect[3] - rect[1]) < 2) { toast("Arraste um retângulo em volta do desenho (não basta clicar)."); return; }
  // Interromper (botão ou Esc) vale em qualquer momento da procura; ela para no fim do pedaço que está andando (até 1,5 s)
  let stop = false;
  const onStop = () => { stop = true; busy("Interrompendo a procura…", null); };
  busy("Lendo a folha…", null, onStop);
  const angles = Areas.simRot ? parseAngles(Areas.simAngles) : [];
  const text = Areas.simTextMode && Areas.simText.trim() ? { t: Areas.simText.trim(), mode: Areas.simTextMode } : null;
  const b = await run(() => Engine.call("similarBegin", i, rect, { angles, text }));
  if (!b) { busyDone(); return; }
  if (stop && b.job) { await run(() => Engine.call("similarEnd", b.job)); busyDone(); toast("Procura interrompida."); Areas.similar = { step: "box" }; renderPanel(); return; }
  if (b.error) {
    busyDone();
    const msg = {
      empty: "Não achei linhas dentro do retângulo. Se a planta for escaneada (uma imagem), esta procura não funciona; conte clicando.",
      small: "O desenho dentro do retângulo é pequeno demais. Dê mais zoom e arraste em volta do símbolo inteiro.",
      big: "O retângulo pegou desenho demais. Arraste só em volta de um símbolo.",
      heavy: "Esta folha tem linhas demais para procurar. Conte clicando.",
    }[b.error] || "Não deu para procurar.";
    toast(msg, { kind: "warn", ms: 7000 });
    return;
  }
  const t0 = Date.now();
  let ask = true, nextAsk = t0 + similarAskMs(), s = null;
  for (;;) {
    s = await run(() => Engine.call("similarStep", b.job, similarStepMs()));
    if (!s) { busyDone(); return; }
    const pct = Math.floor(s.progress * 100);
    if (s.done || stop) break;
    busy(`Procurando desenhos iguais… ${pct}% · ${s.count} ${s.count === 1 ? "achado" : "achados"}`, s.progress, onStop);
    if (ask && Date.now() >= nextAsk) {
      const elapsed = Date.now() - t0, left = s.progress > 0 ? elapsed / s.progress * (1 - s.progress) : elapsed * 10;
      busyDone();
      const r = await similarAskContinue(elapsed, left, pct, s.count);
      if (!r.go) break;
      if (r.noAsk) ask = false;
      nextAsk = Date.now() + similarAskMs();
      busy(`Procurando desenhos iguais… ${pct}% · ${s.count} ${s.count === 1 ? "achado" : "achados"}`, s.progress, onStop);
    }
  }
  const r = await run(() => Engine.call("similarEnd", b.job));
  busyDone();
  if (!r) return;
  const partial = r.partial ? Math.floor(s.progress * 100) : null;
  // tira os que já estão contados neste item
  const st = areasState(), d = Math.hypot(rect[2] - rect[0], rect[3] - rect[1]) / 2;
  const already = (h) => st.items.some((it) => it.kind === "pt" && it.page === i && it.cat === Areas.cat && Math.hypot(it.p[0] - h.x, it.p[1] - h.y) < d);
  const hits = r.hits.filter((h) => !already(h));
  const skipped = r.hits.length - hits.length;
  if (!hits.length) {
    toast(partial != null ? `Procura interrompida em ${partial}% da folha, sem desenhos iguais novos até ali.`
      : skipped ? "Os desenhos iguais desta folha já estão contados neste item." : "Não achei desenhos iguais.", { ms: 6000 });
    Areas.similar = { step: "box" }; renderPanel();
    return;
  }
  Areas.similar = { step: "review", page: i, hits, on: hits.map(() => true), skipped, partial };
  areasDrawAll(); renderPanel();
}
function similarToggle(i, x, y) {
  const S = Areas.similar;
  if (!S || S.step !== "review" || S.page !== i) return false;
  const pad = 3 / View.S();
  const k = S.hits.findIndex((h) => x >= h.rect[0] - pad && x <= h.rect[2] + pad && y >= h.rect[1] - pad && y <= h.rect[3] + pad);
  if (k < 0) return false;
  S.on[k] = !S.on[k];
  areasDrawAll(); renderPanel();
  return true;
}
function similarConfirm() {
  const S = Areas.similar;
  if (!S || S.step !== "review") return;
  const st = areasState();
  let n = 0;
  const added = [];
  S.hits.forEach((h, k) => { if (S.on[k]) { const it = { id: Areas.seq++, kind: "pt", page: S.page, cat: Areas.cat, p: [h.x, h.y] }; st.items.push(it); added.push(it); n++; } });
  Areas.similar = null;
  areasChanged();
  toast(`${n} ${n === 1 ? "desenho contado" : "desenhos contados"} como “${catOf(Areas.cat).name}”. Errou algum? Botão direito em cima da marca tira.`,
    { action: { label: "Desfazer tudo", fn: () => { const st2 = areasState(); st2.items = st2.items.filter((x) => !added.includes(x)); areasChanged(); } } });
  logAction(`Contar: ${n} desenhos iguais na folha ${S.page + 1}`);
}
function similarDraw(i) {
  const S = Areas.similar;
  if (!S || S.step !== "review" || S.page !== i) return "";
  return S.hits.map((h, k) => svgRect(h.rect, "m-sim" + (S.on[k] ? "" : " off"))).join("");
}
function similarPanel() {
  const S = Areas.similar;
  if (!S) return [
    el("div", { class: "sec-title", style: { marginTop: "12px" } }, ["Achar desenhos iguais nesta folha"]),
    el("div", { class: "row" }, [P_.btn("Achar iguais", "search", similarStart, "grow", { title: "Arraste em volta de um desenho de exemplo e o editor acha os iguais na folha" })]),
  ];
  if (S.step === "box") return [
    el("div", { class: "sec-title", style: { marginTop: "12px" } }, ["Achar desenhos iguais nesta folha"]),
    P_.hint("Arraste um retângulo em volta de <b>um</b> desenho de exemplo, bem justo, sem pegar texto ao lado. O editor acha os iguais nesta folha, também em pé, de cabeça para baixo e espelhados."),
    P_.check("Também desenhos girados em outro ângulo", Areas.simRot, (v) => { Areas.simRot = v; prefs.set("simRot", v); renderPanel(); },
      "Para plantas com alas inclinadas. A procura fica mais demorada."),
    Areas.simRot ? el("div", { class: "row" }, [
      el("span", { text: "Ângulos:" }),
      (() => {
        const f = el("input", { class: "field", type: "text", placeholder: "Ex.: 45 ou 30, 60", "aria-label": "Ângulos dos desenhos girados" });
        f.value = Areas.simAngles;
        f.addEventListener("change", () => { Areas.simAngles = f.value; prefs.set("simAngles", f.value); prefs.set("simAnglesTyped", true); renderPanel(); });
        return f;
      })(),
      el("span", { class: "unit", text: "graus" }),
    ]) : null,
    Areas.simRot ? P_.hint(parseAngles(Areas.simAngles).length
      ? "Procura em " + parseAngles(Areas.simAngles).map((a) => a + "°").join(", ") + " (e nas voltas de 90° de cada um)."
      : "Escreva pelo menos um ângulo entre 1 e 89 graus.") : null,
    Areas.simSeen && Areas.simSeen.length ? P_.hint("Nesta folha há paredes em " + Areas.simSeen.map((a) => a + "°").join(", ") + ".") : null,
    el("div", { class: "sec-title", style: { marginTop: "10px" } }, ["Texto junto do símbolo"]),
    P_.seg([{ v: "", label: "Não olhar" }, { v: "with", label: "Só com", title: "Só os que têm este texto ao lado (ex.: 20A)" }, { v: "without", label: "Só sem", title: "Tira os que têm este texto ao lado" }],
      Areas.simTextMode, (v) => { Areas.simTextMode = v; renderPanel(); }),
    Areas.simTextMode ? el("div", { class: "row" }, [(() => {
      const f = el("input", { class: "field", type: "text", placeholder: "Ex.: 20A", "aria-label": "Texto junto do símbolo" });
      f.value = Areas.simText;
      f.addEventListener("change", () => { Areas.simText = f.value; prefs.set("simText", f.value); });
      return f;
    })()]) : null,
    Areas.simTextMode ? P_.hint("Para símbolos com o mesmo desenho que mudam só pelo texto ao lado, como a tomada 20A.") : null,
    el("div", { class: "row" }, [P_.btn("Cancelar", "", similarCancel, "grow")]),
  ];
  const n = S.on.filter(Boolean).length;
  return [
    el("div", { class: "sec-title", style: { marginTop: "12px" } }, ["Achar desenhos iguais nesta folha"]),
    S.partial != null ? P_.hint(`<b>Procura interrompida</b> em ${S.partial}% da folha: pode haver mais iguais que não foram conferidos.`) : null,
    P_.hint(`Achei <b>${S.hits.length}</b> ${S.hits.length === 1 ? "desenho igual" : "desenhos iguais"}` + (S.skipped ? ` que ainda não estavam contados neste item (outros ${S.skipped} já estavam).` : " (contando o exemplo).") + " Confira na folha: clique num quadro para tirar ou pôr de volta. Escolha acima em qual item contar."),
    el("div", { class: "row" }, [P_.btn(`Contar ${n} como “${catOf(Areas.cat).name}”`, "check", similarConfirm, "primary grow", { disabled: !n })]),
    el("div", { class: "row" }, [P_.btn("Cancelar", "", similarCancel, "grow")]),
  ];
}

// ------------------------------------------------------------------ Voltar · Limpar tudo (do modo escolhido)

const MODE_KINDS = { read: ["read"], area: ["area"], dist: ["dist"], path: ["path"], count: ["pt"] };
const MODE_WORDS = { read: ["área lida", "áreas lidas"], area: ["área medida", "áreas medidas"], dist: ["distância", "distâncias"], path: ["trajeto", "trajetos"] };
function areasModeMatch(it) {
  if (!(MODE_KINDS[Areas.mode] || []).includes(it.kind)) return false;
  return Areas.mode !== "count" || it.cat === Areas.cat;
}
function areasModeWords(n) {
  if (Areas.mode === "count") return (n === 1 ? "marca" : "marcas") + ` de “${catOf(Areas.cat).name}”`;
  const w = MODE_WORDS[Areas.mode] || ["item", "itens"];
  return n === 1 ? w[0] : w[1];
}
/** Tira itens do levantamento; os trajetos levam junto as linhas que desenharam na folha. Devolve como pôr de volta. */
async function areasTake(gone) {
  const st = areasState(), pos = new Map(gone.map((it) => [it, st.items.indexOf(it)]));
  st.items = st.items.filter((x) => !gone.includes(x));
  const byPage = new Map();
  for (const it of gone) for (const o of it.objs || []) { if (!byPage.has(o.page)) byPage.set(o.page, []); byPage.get(o.page).push(o.id); }
  let steps = 0;
  for (const [pg, ids] of byPage) { if (await run(() => Engine.call("deleteObjects", pg, ids))) { steps++; await pagesChanged([pg]); } }
  areasChanged();
  return async () => {
    for (let k = 0; k < steps; k++) await historyStep("undo");
    // põe de volta só o que saiu, no mesmo lugar da lista (sem desfazer o que foi feito depois)
    const items = areasState().items;
    for (const it of [...gone].sort((x, y) => pos.get(x) - pos.get(y))) if (!items.includes(it)) items.splice(Math.min(pos.get(it), items.length), 0, it);
    areasChanged();
  };
}
async function areasBack() {
  if (Areas.mode === "offset" || Areas.mode === "arc") {
    if (ofsCancel()) { toast("Arco em andamento cancelado."); return; }
    if (!Doc.open || !Doc.journal.canUndo) { toast("Não há nada para voltar."); return; }
    historyStep("undo");
    return;
  }
  const st = areasState();
  if (Areas.draft) { Areas.draft = null; ovClear("tool"); areasDrawAll(); toast("Desenho em andamento cancelado."); return; }
  let it = null;
  for (let j = st.items.length - 1; j >= 0; j--) if (areasModeMatch(st.items[j])) { it = st.items[j]; break; }
  if (!it) { toast(`Não há ${areasModeWords(2)} para voltar.`); return; }
  const undo = await areasTake([it]);
  const where = it.page != null && it.page !== View.page ? ` (estava na folha ${it.page + 1})` : "";
  toast(`Voltou: ${it.name ? "“" + it.name + "”" : areasModeWords(1)}${where}.`, { action: { label: "Pôr de volta", fn: undo } });
}
async function areasClearPage() {
  if (Areas.mode === "offset" || Areas.mode === "arc") {
    ofsCancel();
    return toolClearPage({ many: "linhas de offset e arcos", one: "linha de offset ou arco", match: (o) => layerOf(o) === OFS_LAYER });
  }
  const st = areasState(), i = View.page;
  const gone = st.items.filter((it) => areasModeMatch(it) && it.page === i);
  if (!gone.length) { toast(`Não há ${areasModeWords(2)} na folha ${i + 1}.`); return; }
  const n = gone.length;
  if (!(await confirmDialog(`Apagar ${n} ${areasModeWords(n)} da folha ${i + 1}?`,
    "Sai só o que foi feito neste modo nesta folha. As outras medidas, contagens e folhas ficam como estão, e dá para pôr de volta logo depois.", "Apagar", true))) return;
  const undo = await areasTake(gone);
  toast(`Folha ${i + 1}: ${n} ${areasModeWords(n)} ${n === 1 ? "apagada" : "apagadas"}.`, { action: { label: "Pôr de volta", fn: undo } });
}

async function areasRemove(it) {
  const st = areasState();
  st.items.splice(st.items.indexOf(it), 1);
  if (it.objs && it.objs.length) {
    const page = it.objs[0].page;
    await run(() => Engine.call("deleteObjects", page, it.objs.map((o) => o.id)));
    await pagesChanged([page]);
  }
  areasChanged();
}

/** Resumo do levantamento, usado na lista, no copiar, no Excel, no relatório e no quadro da folha. */
function surveySummary() {
  const st = areasState(), items = st.items, multi = new Set(items.filter((x) => x.page != null).map((x) => x.page)).size > 1;
  const fol = (it) => (multi && it.page != null ? "F" + (it.page + 1) : "");
  const pdOf = (it) => it.pd || st.pd || null;
  const areas = items.filter((x) => x.kind === "read" || x.kind === "area");
  const areaTotal = areas.reduce((a, x) => a + (x.sub ? -x.value : x.value), 0);
  const volRows = areas.filter((x) => pdOf(x));
  const volTotal = volRows.reduce((a, x) => a + (x.sub ? -1 : 1) * x.value * pdOf(x), 0);
  const dists = items.filter((x) => x.kind === "dist");
  const paths = items.filter((x) => x.kind === "path");
  const bySys = SYSTEMS.map((s) => {
    const list = paths.filter((p) => p.sys === s.v), len = list.reduce((a, p) => a + p.value, 0);
    return { sys: s, list, len, withExtra: len * (1 + (st.extra || 0) / 100) };
  }).filter((g) => g.list.length);
  const pts = items.filter((x) => x.kind === "pt");
  const byCat = countCats().map((c) => ({ cat: c, n: pts.filter((p) => p.cat === c.id).length, pages: [...new Set(pts.filter((p) => p.cat === c.id).map((p) => p.page + 1))] })).filter((g) => g.n);
  const texts = items.filter((x) => x.kind === "tcount");
  return { st, multi, fol, pdOf, areas, areaTotal, volRows, volTotal, dists, bySys, byCat, texts, empty: !items.length };
}

/** Tabelas do levantamento: [{ title, head, rows: [[...]], total }]. Números ficam como número (para o Excel). */
function surveyTables() {
  const S = surveySummary(), T = [];
  if (S.areas.length) {
    const anyPerim = S.areas.some((x) => x.perim), anyVol = S.volRows.length > 0;
    const head = ["Ambiente", "Área (m²)"].concat(anyPerim ? ["Perímetro (m)"] : [], anyVol ? ["Pé-direito (m)", "Volume (m³)"] : []);
    const rows = S.areas.map((x) => {
      const sg = x.sub ? -1 : 1, pd = S.pdOf(x);
      return [x.name + (S.fol(x) ? " (" + S.fol(x) + ")" : ""), sg * x.value].concat(anyPerim ? [x.perim || ""] : [], anyVol ? [pd || "", pd ? sg * x.value * pd : ""] : []);
    });
    const total = ["TOTAL", S.areaTotal].concat(anyPerim ? [""] : [], anyVol ? ["", S.volTotal] : []);
    T.push({ title: "Áreas", head, rows, total });
  }
  if (S.dists.length) T.push({ title: "Distâncias", head: ["Medida", "Comprimento (m)"], rows: S.dists.map((x) => [x.name + (S.fol(x) ? " (" + S.fol(x) + ")" : ""), x.value]) });
  if (S.bySys.length) {
    const ex = S.st.extra || 0;
    T.push({
      title: "Redes (trajetos)", head: ["Sistema", "Trechos", "Comprimento (m)"].concat(ex ? [`Com +${ex}% (m)`] : []),
      rows: S.bySys.map((g) => [tr(g.sys.label), g.list.length, g.len].concat(ex ? [g.withExtra] : [])),
    });
  }
  if (S.byCat.length) T.push({ title: "Contagem", head: ["Item", "Quantidade"].concat(S.multi ? ["Folhas"] : []), rows: S.byCat.map((g) => [tr(g.cat.name), g.n].concat(S.multi ? [g.pages.join(", ")] : [])) });
  if (S.texts.length) T.push({ title: "Textos contados", head: ["Texto", "Vezes", "Folhas"], rows: S.texts.map((x) => [x.text, x.value, x.pages.join(", ")]) });
  // idiomas: títulos e cabeçalhos no idioma do programa (valem para Copiar, Excel, relatório e quadro na folha)
  for (const t of T) { t.title = tr(t.title); t.head = t.head.map((h) => tr(h)); if (t.total) t.total = t.total.map((v) => (typeof v === "string" ? tr(v) : v)); }
  return T;
}
const cellTxt = (v) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : fmt2(v)) : String(v));

function areasText() {
  return surveyTables().map((t) => [t.title.toUpperCase(), t.head.join("\t"), ...t.rows.map((r) => r.map(cellTxt).join("\t")), t.total ? t.total.map(cellTxt).join("\t") : null].filter(Boolean).join("\n")).join("\n\n");
}
function areasTotal() { return surveySummary().areaTotal; }

function areasDraw(i) {
  if (!PV[i] || !PV[i].near) return;
  if (Tool !== Tools.areas) { ovSet(i, "pick", ""); return; }
  // S: unidade das alças (fixa na tela); U: unidade dos textos e das bolinhas de contagem (acompanha a folha e a escala)
  const S = 1 / View.S(), fs = sheetFs(i), U = fs / 11;
  let html = "";
  const label = (x, y, t, cls, color) => `<text class="m-area-t${cls ? " " + cls : ""}" x="${x}" y="${y}" font-size="${fs}" text-anchor="middle"${color ? ` style="fill:${color}"` : ""}>${escapeHtml(t)}</text>`;
  const catN = {};
  for (const it of areasState().items) {
    if (it.kind === "tcount") { for (const h of it.hits) if (h.page === i) html += svgRect(h.rect, "m-hit"); continue; }
    if (it.page !== i) continue;
    if (it.kind === "read") {
      html += svgRect(it.rect, "m-area");
      if (it.nameRect) html += svgRect(it.nameRect, "m-area soft");
    } else if (it.kind === "area") {
      html += `<polygon class="m-area poly${it.sub ? " sub" : ""}" points="${it.pts.map((p) => p.join(",")).join(" ")}"/>`;
      const c = polyCentroid(it.pts);
      html += label(c[0], c[1], (it.sub ? "− " : "") + fmtArea(it.value) + " m²", it.sub ? "sub" : "");
    } else if (it.kind === "dist") {
      const [a, b] = it.pts;
      html += `<line class="m-dist" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>` + [a, b].map((p) => `<circle class="m-vtx" cx="${p[0]}" cy="${p[1]}" r="${3 * S}"/>`).join("");
      html += label((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 4 * U, fmtLen(it.value) + " m", "seg");
    } else if (it.kind === "path") {
      const col = rgbHex(sysOf(it.sys).c), last = it.pts[it.pts.length - 1];
      html += `<polyline class="m-path" style="stroke:${col}" points="${it.pts.map((p) => p.join(",")).join(" ")}"/>`;
      html += label(last[0] + 6 * U, last[1] - 6 * U, fmtLen(it.value) + " m", "", col);
    } else if (it.kind === "pt") {
      catN[it.cat] = (catN[it.cat] || 0) + 1;
      const col = rgbHex(catOf(it.cat).c);
      html += `<circle class="m-pt" style="fill:${col}" cx="${it.p[0]}" cy="${it.p[1]}" r="${7 * U}"/><text class="m-pt-t" x="${it.p[0]}" y="${it.p[1] + 3.4 * U}" font-size="${9.5 * U}" text-anchor="middle">${catN[it.cat]}</text>`;
    }
  }
  html += similarDraw(i);
  ovSet(i, "pick", html);
}
function areasDrawAll() { for (let i = 0; i < PV.length; i++) if (PV[i] && PV[i].near) areasDraw(i); }
function areasChanged() { areasDrawAll(); if (Tool === Tools.areas) renderPanel(); }

async function areasCopy() {
  if (await clipWrite(areasText())) toast("Levantamento copiado. Cole no Excel, no e-mail ou no WhatsApp.");
  else toast("Não foi possível copiar.", { kind: "warn" });
}
async function areasRename(it) {
  const t = await promptText({ title: "Nome", label: "Nome", value: it.name, okLabel: "Salvar" });
  if (t == null || !t.trim()) return;
  it.name = t.trim();
  renderPanel();
}
async function areasSetPd(it) {
  const t = await promptText({ title: it ? "Pé-direito de " + it.name : "Pé-direito padrão", label: "Pé-direito (m), para o volume", value: it ? (it.pd ? fmt2(it.pd) : "") : (areasState().pd ? fmt2(areasState().pd) : ""), okLabel: "Aplicar", text: "Ex.: 2,60. Deixe vazio para tirar." });
  if (t == null) return;
  const v = parseBR(String(t).replace(/\s*m$/i, ""));
  if (it) it.pd = v > 0 ? v : null; else areasState().pd = v > 0 ? v : null;
  renderPanel();
}

/** Quadro de texto na folha com o resumo. */
function surveyBoardText() {
  const S = surveySummary(), rows = [];
  for (const it of S.areas) rows.push(`${it.name}: ${it.sub ? "− " : ""}${fmtArea(it.value)} m²${S.pdOf(it) ? ` (V = ${fmt2(it.value * S.pdOf(it))} m³)` : ""}`);
  if (S.areas.length) rows.push(S.volRows.length ? T("ÁREA TOTAL: {0} m² · VOLUME: {1} m³", fmtArea(S.areaTotal), fmt2(S.volTotal)) : T("ÁREA TOTAL: {0} m²", fmtArea(S.areaTotal)));
  for (const it of S.dists) rows.push(`${it.name}: ${fmtLen(it.value)} m`);
  for (const g of S.bySys) rows.push(`${tr(g.sys.label)}: ${fmtLen(g.len)} m` + (S.st.extra ? ` (+${S.st.extra}% = ${fmtLen(g.withExtra)} m)` : ""));
  for (const g of S.byCat) rows.push(`${tr(g.cat.name)}: ${g.n}`);
  for (const t of S.texts) rows.push(`“${t.text}”: ${t.value}`);
  return rows.join("\n");
}
async function areasPlace(i, x, y) {
  Areas.placing = null;
  const pg = Doc.pages[i], size = Math.round(Math.max(clamp(Math.min(pg.w, pg.h) / 70, 7, 14), 8 * pageTextK(i)) * 2) / 2;
  const text = surveyBoardText(), st = areasState();
  const id = await objAdd(i, { kind: "text", text, px: x, py: y, font: "sans", size, bold: false, italic: false, color: [0, 0, 0] }, "quadro do levantamento");
  if (id) (st.boards = st.boards || []).push({ page: i, id, text });
  if (id) { setTool("select"); select(i, id); toast("Quadro inserido. Arraste para posicionar; duplo clique para editar."); }
}

function legendText(g, S) { return tr(g.sys.label) + (g.sys.short ? " (" + g.sys.short + ")" : "") + " — " + fmtLen(S.st.extra ? g.withExtra : g.len) + " m"; }

/** Legenda das redes: um traço na cor de cada sistema e o nome com o comprimento. */
async function areasPlaceLegend(i, x, y) {
  Areas.placing = null;
  const S = surveySummary();
  if (!S.bySys.length) return;
  const pg = Doc.pages[i], size = Math.round(Math.max(clamp(Math.min(pg.w, pg.h) / 75, 6, 12), 7.5 * pageTextK(i)) * 2) / 2, gap = size * 1.7, L = size * 3.2;
  const w = clamp(Math.min(pg.w, pg.h) / 450, 1, 3);
  busy("Inserindo a legenda…", null);
  const lg = { page: i, rows: [] };
  (S.st.legends = S.st.legends || []).push(lg);
  try {
    await Engine.call("addObject", i, { kind: "text", text: T("LEGENDA"), px: x, py: y, size, bold: true, color: [0, 0, 0], layer: "Geral" });
    let yy = y + gap * 1.1;
    for (const g of S.bySys) {
      await Engine.call("addObject", i, { kind: "ink", strokes: [[[x, yy + size * 0.55], [x + L, yy + size * 0.55]]], color: g.sys.c, width: w * 1.5, layer: g.sys.layer });
      const txt = legendText(g, S);
      const r = await Engine.call("addObject", i, { kind: "text", text: txt, px: x + L + size * 0.6, py: yy, size, color: [0, 0, 0], layer: g.sys.layer });
      lg.rows.push({ page: i, id: r.id, sys: g.sys.v, text: txt });
      yy += gap;
    }
  } catch (e) { toast("Não foi possível inserir a legenda: " + e.message, { kind: "warn" }); }
  finally { busyDone(); }
  await pagesChanged([i]);
  logAction("Legenda das redes inserida na folha " + (i + 1));
  toast("Legenda inserida.");
}

// ------------------------------------------------------------------ calibrar

async function areasCalibrate() {
  Areas.cal = { page: -1, a: null, b: null };
  Areas.draft = null;
  setCursor("cross");
  toast("Clique no começo e no fim de uma medida conhecida (ex.: uma cota).", { ms: 6000 });
  renderPanel();
}
/**
 * Pergunta o comprimento real da medida clicada (`d`, em pontos da folha). O campo já vem com o que essa medida dá na escala
 * atual: se estiver certo, basta Enter (a escala fica como está); se não, corrige-se o número e a escala é calibrada.
 * Devolve o comprimento em metros, ou null quando não há o que mudar.
 */
async function calAsk(i, d) {
  const mpp = areaMpp(i), lab = areaScaleLabel(i), cur = mpp && lab ? d * mpp : 0;
  const shown = cur ? cur.toFixed(cur < 1 ? 3 : 2).replace(".", ",") : "";
  const t = await promptText({
    title: "Calibrar a escala", label: "Comprimento real dessa medida (em metros)", value: shown, okLabel: cur ? "Confirmar" : "Calibrar",
    text: cur ? `Pela escala atual, ${lab}, essa medida dá ${shown} m. Se estiver certo, é só dar Enter. Se não, digite a medida real.` : "Ex.: 3,50",
  });
  if (t == null) return null;
  const txt = String(t).trim().replace(/\s*m$/i, ""), L = parseBR(txt);
  if (!(L > 0)) return null;
  if (cur && txt === shown) { toast(`Escala conferida: ${lab} está certa.`); return null; }
  return L;
}
async function areasCalDone(i, a, b) {
  Areas.cal = null;
  ovSet(i, "tool", "");
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (d < 2) { renderPanel(); return; }
  const L = await calAsk(i, d);
  if (!(L > 0)) { renderPanel(); return; }
  const mpp = L / d, denom = Math.round(mpp * 1000 / PT_MM), written = areaScaleFromPage(i);
  const before = surveySnapshot();
  areasState().scale = { kind: "cal", mpp, label: "≈ 1:" + denom, page: i, ratio: written ? mpp / (PT_MM * written / 1000) : null };
  await areasScaleChanged(before, `Escala calibrada: ≈ 1:${denom}.`);
}

/** Estado da escala antes de mudar (para saber o que estava na folha). */
/** Marca da escala guardada no croqui e no circuito de água quente: de onde veio e, se foi calibrada, a calibração (para valer ao reabrir o PDF). */
function docScaleMark(pg) {
  const sc = areasState().scale;
  return { src: areaScaleLabel(pg) || "", cal: sc && sc.kind === "cal" ? sc : null };
}
/**
 * A escala é uma só para o PDF, seja qual for a ferramenta em que foi calibrada. Ao reabrir um PDF, a calibração guardada no
 * croqui ou no circuito de água quente da folha volta a valer para todas (Medir, Offset, carimbos de equipamento, croqui, água quente).
 * Só quando o documento ainda não tem escala escolhida nem medidas feitas.
 */
function docScaleAdopt(i, list) {
  const st = areasState();
  if (st.scale || st.items.length || !Array.isArray(list)) return false;
  for (const o of list) {
    const m = o && o.props && o.props.m, c = m && m.scale && m.scale.cal;
    if (!c || (o.kind !== "aq" && o.kind !== "plan") || !(m.mpp > 0)) continue;
    st.scale = { kind: "cal", mpp: c.mpp || m.mpp, label: c.label || "≈ 1:" + Math.round(m.mpp * 1000 / PT_MM), page: c.page != null ? c.page : i, ratio: c.ratio || null };
    return true;
  }
  return false;
}
async function docScaleAdoptPage(i) {
  try { return docScaleAdopt(i, await Engine.call("objects", i)); } catch (e) { return false; }
}
function surveySnapshot() { const m = []; for (let i = 0; i < Doc.count; i++) m.push(areaMpp(i)); return m; }

/**
 * Depois de calibrar ou trocar a escala: recalcula a lista e ajusta o que já está na folha —
 * o comprimento escrito nos trajetos, a legenda, o quadro e os equipamentos colocados em escala.
 * Textos que a pessoa editou à mão e equipamentos que ela redimensionou ficam como estão.
 */
async function areasScaleChanged(before, msg) {
  const st = areasState();
  areasRescale();
  areasChanged();
  const n = { items: st.items.filter((x) => x.kind === "area" || x.kind === "dist" || x.kind === "path").length, texts: 0, equip: 0, kept: 0 };
  const changed = new Set();
  busy("Ajustando o que está na folha…", null);
  try {
    const objsOf = new Map();
    const getObjs = async (pg) => { if (!objsOf.has(pg)) objsOf.set(pg, await Engine.call("objects", pg)); return objsOf.get(pg); };
    const fixText = async (ref, text) => {
      if (!ref || ref.text === text) return;
      const o = (await getObjs(ref.page)).find((x) => x.id === ref.id);
      if (!o) return;
      if (!o.props || o.props.text !== ref.text) { n.kept++; return; }
      const r = await Engine.call("updateObject", ref.page, ref.id, { text });
      ref.id = r.id; ref.text = text; n.texts++; changed.add(ref.page);
    };
    for (const it of st.items) if (it.kind === "path" && it.label) await fixText(it.label, pathLabelText(it));
    const S = surveySummary();
    for (const b of st.boards || []) await fixText(b, surveyBoardText());
    for (const lg of st.legends || []) for (const r of lg.rows) { const g = S.bySys.find((x) => x.sys.v === r.sys); if (g) await fixText(r, legendText(g, S)); }
    // equipamentos colocados em escala, o croqui (cotas, áreas e paredes) e o circuito de água quente (aquecedor e boilers em tamanho real)
    for (let pg = 0; pg < Doc.count; pg++) {
      const list = await getObjs(pg);
      for (const o of list) {
        const p = o.props || {};
        if (o.kind === "plan" && p.m) {
          // o croqui fica no mesmo lugar na folha; mudam as medidas (cotas, áreas) e a espessura das paredes
          const now = areaMpp(pg);
          if (!now || (p.m.mpp && Math.abs(now / p.m.mpp - 1) < 1e-6)) continue;
          const m = JSON.parse(JSON.stringify(p.m));
          m.mpp = now; m.scale = docScaleMark(pg);
          await Engine.call("updateObject", pg, o.id, { m });
          n.plan = (n.plan || 0) + 1; changed.add(pg);
          continue;
        }
        if (o.kind === "aq" && p.m) {
          const now = areaMpp(pg);
          if (!now || Math.abs(now / (p.m.mpp || now) - 1) < 1e-6 && p.m.mpp) continue;
          const m = JSON.parse(JSON.stringify(p.m));
          m.mpp = now; m.scale = { src: areaScaleLabel(pg) || "", cal: areasState().scale && areasState().scale.kind === "cal" ? areasState().scale : null };
          await Engine.call("updateObject", pg, o.id, { m });
          n.aq = (n.aq || 0) + 1; changed.add(pg);
          continue;
        }
        if (o.kind !== "image" || !p.eq || p.mpp < 0) continue;
        const def = equipOf(p.eq), now = areaMpp(pg), was = p.mpp || null;
        if (!def || (now || 0) === (was || 0)) continue;
        const r = o.rect || o.bounds, w = r[2] - r[0], h = r[3] - r[1];
        const [w0] = equipSizeFor(def, was, p.tag !== false);
        if (Math.abs(w - w0) / w0 > 0.04) { n.kept++; continue; }               // a pessoa mudou o tamanho: não mexe
        const [w1] = equipSizeFor(def, now, p.tag !== false), h1 = h * w1 / w;
        const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
        await Engine.call("updateObject", pg, o.id, { rect: [cx - w1 / 2, cy - h1 / 2, cx + w1 / 2, cy + h1 / 2], meta: { mpp: now || 0 } });
        n.equip++; changed.add(pg);
      }
    }
  } catch (e) { console.error(e); toast("Parte do que está na folha não pôde ser ajustada: " + e.message, { kind: "warn" }); }
  finally { busyDone(); }
  if (changed.size) await pagesChanged([...changed]);
  const parts = [];
  if (n.items) parts.push(`${n.items} ${n.items === 1 ? "medida recalculada" : "medidas recalculadas"}`);
  if (n.texts) parts.push(`${n.texts} ${n.texts === 1 ? "texto da folha atualizado" : "textos da folha atualizados"}`);
  if (n.equip) parts.push(`${n.equip} ${n.equip === 1 ? "equipamento redimensionado" : "equipamentos redimensionados"}`);
  if (n.plan) parts.push(`croqui refeito na escala nova (${n.plan === 1 ? "1 folha" : n.plan + " folhas"})`);
  if (n.aq) parts.push(`água quente refeita na escala nova (${n.aq === 1 ? "1 folha" : n.aq + " folhas"})`);
  toast(msg + (parts.length ? " " + parts.join(", ") + "." : "") + (n.kept ? ` ${n.kept} ${n.kept === 1 ? "item editado à mão ficou" : "itens editados à mão ficaram"} como estava${n.kept === 1 ? "" : "m"}.` : ""), { ms: 8000 });
  if (changed.size || n.items) logAction(msg + (parts.length ? " " + parts.join(", ") : ""));
  areasChanged();
}

// ------------------------------------------------------------------ ferramenta

/** Garante o painel da direita aberto (a ferramenta depende dele). */
function areasPanelOpen() { if (document.body.classList.contains("side-off") && $("sideOpen")) $("sideOpen").click(); }

function areasSetMode(v) {
  if (v === "measure") v = "area";
  Areas.mode = v; prefs.set("areasMode", v); Areas.draft = null; Areas.similar = null; OFS.arc = null; ovClear("tool"); areasDrawAll();
  areasPanelOpen(); renderPanel();
  if (v === "area") toast(areaMpp(View.page) ? "Clique nos cantos do ambiente." : "Confira a escala no painel da direita e clique nos cantos do ambiente.");
}

/** Linha de item na lista. */
function mkRow(it, opts) {
  const tag = it.page != null ? el("span", { class: "mk-p", text: "F" + (it.page + 1) }) : null;
  return el("div", { class: "mk" + (opts.sub ? " sub" : "") }, [
    opts.dot ? el("span", { class: "mk-dot", style: { background: opts.dot } }) : tag,
    el("button", { class: "mk-t", title: opts.rename === false ? "" : "Clique para mudar o nome", text: opts.name || it.name, onclick: opts.rename === false ? null : () => areasRename(it) }),
    opts.extra || null,
    el("span", { class: "mk-v", text: opts.value }),
    el("button", { class: "mk-x", title: opts.delTitle || "Tirar da lista", onclick: opts.onDel || (() => areasRemove(it)) }, [ic("x", 16)]),
  ]);
}

function surveyPanelList() {
  const S = surveySummary(), out = [];
  if (S.areas.length) {
    const rows = S.areas.map((it) => {
      const pd = S.pdOf(it);
      const chip = el("button", { class: "mk-chip" + (it.pd ? " on" : ""), title: "Pé-direito para o volume", text: pd ? "PD " + fmt2(pd) : "PD", onclick: () => areasSetPd(it) });
      return mkRow(it, { value: (it.sub ? "− " : "") + fmtArea(it.value), extra: chip, sub: it.sub });
    });
    const perim = S.areas.filter((x) => x.perim && !x.sub).reduce((a, x) => a + x.perim, 0);
    out.push(P_.sec("Áreas", [el("div", { class: "mklist" }, rows),
      el("div", { class: "mk-sum" }, [el("span", { text: "Total" }), el("b", { text: fmtArea(S.areaTotal) + " m²" })]),
      perim ? el("div", { class: "mk-sum soft" }, [el("span", { text: "Perímetro (medidos)" }), el("b", { text: fmtLen(perim) + " m" })]) : null,
      S.volRows.length ? el("div", { class: "mk-sum soft" }, [el("span", { text: "Volume" }), el("b", { text: fmt2(S.volTotal) + " m³" })]) : null,
      el("button", { class: "link", text: S.st.pd ? `Pé-direito padrão: ${fmt2(S.st.pd)} m` : "Pé-direito padrão para o volume…", onclick: () => areasSetPd(null) }),
    ], S.areas.length));
  }
  if (S.dists.length) out.push(P_.sec("Distâncias", [el("div", { class: "mklist" }, S.dists.map((it) => mkRow(it, { value: fmtLen(it.value) + " m" })))], S.dists.length));
  if (S.bySys.length) {
    const kids = [];
    for (const g of S.bySys) {
      kids.push(el("div", { class: "mk-sum sys" }, [el("span", { class: "mk-dot", style: { background: rgbHex(g.sys.c) } }), el("span", { text: g.sys.label }), el("b", { text: fmtLen(g.len) + " m" + (S.st.extra ? ` → ${fmtLen(g.withExtra)} m` : "") })]));
      kids.push(el("div", { class: "mklist" }, g.list.map((it) => mkRow(it, { value: fmtLen(it.value) + " m", delTitle: it.objs && it.objs.length ? "Tirar da lista e apagar a linha da folha" : "Tirar da lista" }))));
    }
    const ex = P_.num(S.st.extra || 0, { min: 0, max: 100, step: 1, unit: "% de acréscimo (perdas, subidas e descidas)", label: "Acréscimo", onChange: (v) => { S.st.extra = v; prefs.set("surveyExtra", v); renderPanel(); } });
    kids.push(ex);
    kids.push(el("div", { class: "row" }, [P_.btn("Inserir legenda na folha", "text", () => { Areas.placing = "legend"; toast("Clique na folha onde a legenda deve ficar."); setCursor("copy"); }, "grow")]));
    out.push(P_.sec("Redes", kids, S.bySys.reduce((a, g) => a + g.list.length, 0)));
  }
  if (S.byCat.length) out.push(P_.sec("Contagem", [el("div", { class: "mklist" }, S.byCat.map((g) => mkRow({ name: g.cat.name }, {
    dot: rgbHex(g.cat.c), value: String(g.n), rename: false, delTitle: "Zerar esta contagem",
    onDel: () => { const st = areasState(); st.items = st.items.filter((x) => !(x.kind === "pt" && x.cat === g.cat.id)); areasChanged(); },
  })))], S.byCat.reduce((a, g) => a + g.n, 0)));
  if (S.texts.length) out.push(P_.sec("Textos contados", [el("div", { class: "mklist" }, S.texts.map((it) => mkRow(it, { name: "“" + it.text + "”" + (it.pages.length ? " · F" + it.pages.join(", F") : ""), rename: false, value: String(it.value) })))]));
  return out;
}

function surveyModePanel(i) {
  const st = areasState(), mode = Areas.mode;
  if (mode === "read") {
    const L = areaLabels(i);
    return [
      P_.hint("Clique em cada ambiente: o editor acha a área escrita nele (ex.: <b>40,57 m²</b>), o nome e o pé-direito, e vai somando. Clique de novo para tirar."),
      L && !L.length ? el("p", { class: "hint warn", html: "Não encontrei áreas escritas nesta folha. Em PDFs exportados do CAD, as letras às vezes viram desenho e não dá para ler." }) : null,
      L && !L.length ? el("div", { class: "row" }, [P_.btn("Medir na planta", "area", () => areasSetMode("area"), "primary grow")]) : null,
    ];
  }
  if (mode === "area") return [
    P_.seg([{ v: false, label: "Somar" }, { v: true, label: "Recorte (descontar)" }], Areas.sub, (v) => { Areas.sub = v; renderPanel(); }),
    P_.hint("Clique nos cantos do ambiente. Para fechar, clique no primeiro ponto, clique com o <b>botão direito</b>, dê duplo clique ou aperte <kbd>Enter</kbd>. <kbd>Shift</kbd> deixa o lado reto; <kbd>Backspace</kbd> volta um ponto. O <b>recorte</b> desconta da soma (pilar, shaft, vazio)."),
  ];
  if (mode === "offset" || mode === "arc") return ofsPanel(i);
  if (mode === "dist") return [P_.hint("Clique no começo e no fim (ou arraste). A medida aparece enquanto você move o mouse. <kbd>Shift</kbd> deixa reto.")];
  if (mode === "path") {
    const sel = el("select", { class: "field", "aria-label": "Sistema" }, SYSTEMS.map((s) => el("option", { value: s.v, text: s.label })));
    sel.value = Areas.sys;
    sel.addEventListener("change", () => { Areas.sys = sel.value; prefs.set("surveySys", sel.value); renderPanel(); });
    const sw = el("span", { class: "mk-dot big", style: { background: rgbHex(sysOf(Areas.sys).c) } });
    return [
      el("div", { class: "row" }, [sw, sel]),
      P_.check("Desenhar a linha na folha", Areas.drawPath, (v) => { Areas.drawPath = v; prefs.set("surveyDraw", v); renderPanel(); }, `Na cor do sistema, na camada “${sysOf(Areas.sys).layer}”.`),
      Areas.drawPath ? P_.check("Escrever o comprimento junto da linha", Areas.pathLabel, (v) => { Areas.pathLabel = v; prefs.set("surveyPathLabel", v); }) : null,
      P_.hint("Clique ao longo do caminho do tubo, eletroduto ou cabo. Termine com o <b>botão direito</b>, duplo clique ou <kbd>Enter</kbd>. <kbd>Shift</kbd> deixa o trecho reto; <kbd>Backspace</kbd> volta um ponto."),
    ];
  }
  // contar
  const cats = countCats();
  const grid = el("div", { class: "cat-grid" }, cats.map((c) => {
    const n = st.items.filter((x) => x.kind === "pt" && x.cat === c.id).length;
    return el("button", { class: "cat" + (c.id === Areas.cat ? " on" : ""), onclick: () => { Areas.cat = c.id; prefs.set("surveyCat", c.id); renderPanel(); } }, [
      el("span", { class: "mk-dot", style: { background: rgbHex(c.c) } }), el("span", { text: c.name }), n ? el("b", { text: String(n) }) : null]);
  }).concat([el("button", { class: "cat add", onclick: areasNewCat }, [ic("plus", 14), el("span", { text: "Outro item" })])]));
  const q = el("input", { class: "field", type: "text", placeholder: "Ex.: TUG, RG, AF 25", "aria-label": "Texto para contar" });
  let whole = prefs.get("surveyWhole", true);
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); areasCountText(q.value, whole); } });
  if (Areas.similar) return [grid, ...similarPanel()];
  return [
    grid,
    P_.hint("Escolha o item e clique em cada símbolo na planta.<br><b>Tirar marcas:</b> botão direito em cima de uma marca tira essa; botão direito fora das marcas tira a última. Para tirar várias de uma vez, segure <b>Shift</b> e arraste um retângulo em volta delas."),
    el("div", { class: "sec-title", style: { marginTop: "12px" } }, ["Contar um texto em todas as folhas"]),
    el("div", { class: "row" }, [q, P_.btn("Contar", "search", () => areasCountText(q.value, whole))]),
    P_.check("Só a palavra inteira", whole, (v) => { whole = v; prefs.set("surveyWhole", v); }, "Assim “RG” não conta dentro de “RGB”."),
    ...similarPanel(),
  ];
}

async function areasNewCat() {
  const t = await promptText({ title: "Novo item para contar", label: "Nome", value: "", okLabel: "Adicionar", text: "Ex.: Ponto de gás, Luminária de piscina" });
  if (!t || !t.trim()) return;
  const list = prefs.get("countCats", []);
  const id = "u" + Date.now().toString(36);
  list.push({ id, name: t.trim(), c: CAT_COLORS[list.length % CAT_COLORS.length] });
  prefs.set("countCats", list);
  Areas.cat = id; prefs.set("surveyCat", id);
  renderPanel();
}

Tools.areas = {
  id: "areas", label: "Medir e contar", short: "Medir", icon: "area", key: "M", cursor: "pointer", title: "Medir e contar na planta",
  undoBar() {
    if (Areas.mode === "offset" || Areas.mode === "arc")
      return undoBarEl(areasBack, areasClearPage, "Desfaz a última linha de offset ou arco, uma por clique (Ctrl+Z)",
        "Apaga desta folha as linhas de offset e os arcos (camada Construção)");
    return undoBarEl(areasBack, areasClearPage, "Tira a última medida ou marca deste modo, uma por clique",
      "Apaga desta folha o que foi feito neste modo (no Contar: só as marcas do item escolhido)");
  },
  enter() {
    Areas.draft = null; Areas.cal = null; areasPanelOpen(); areasDrawAll();
    // a calibração feita no croqui ou na água quente (guardada neles) vale aqui também
    if (Doc.open) docScaleAdoptPage(View.page).then((got) => { if (got && Tool === Tools.areas) areasChanged(); });
  },
  leave() { Areas.draft = null; Areas.cal = null; Areas.placing = null; Areas.similar = null; OFS.arc = null; ovClear("tool"); for (let i = 0; i < PV.length; i++) if (PV[i] && PV[i].near) ovSet(i, "pick", ""); },
  panel() {
    const st = areasState(), i = View.page, S = surveySummary();
    const modes = el("div", { class: "mode-grid" }, MODES.map((m) => el("button", { class: m.v === Areas.mode ? "on" : "", title: m.title, onclick: () => areasSetMode(m.v) }, [ic(m.icon, 18), el("span", { text: m.label })])));
    const usesScale = Areas.mode !== "read" && Areas.mode !== "count";
    const sc = areaScaleLabel(i);
    const scaleSel = el("select", { class: "field", "aria-label": "Escala" }, [
      el("option", { value: "", text: areaScaleFromPage(i) ? "Lida da folha (1:" + areaScaleFromPage(i) + ")" : "Escolha…" }),
      ...SCALES.map((d) => el("option", { value: String(d), text: "1:" + d })),
      ...(st.scale && st.scale.kind === "cal" ? [el("option", { value: "cal", text: "Calibrada " + st.scale.label })] : []),
    ]);
    scaleSel.value = st.scale ? (st.scale.kind === "cal" ? "cal" : String(st.scale.denom)) : "";
    scaleSel.addEventListener("change", () => {
      const v = scaleSel.value;
      if (v === "cal") return;
      const before = surveySnapshot();
      st.scale = v ? { kind: "scale", denom: +v } : null;
      areasScaleChanged(before, v ? `Escala 1:${v}.` : "Escala lida da folha.");
    });
    return [
      P_.sec(null, [modes, ...surveyModePanel(i)]),
      usesScale ? P_.sec("Escala", [
        scaleSel,
        el("div", { class: "row" }, [P_.btn(Areas.cal ? "Clique nos 2 pontos…" : "Calibrar com uma medida", "ruler", areasCalibrate, "grow")]),
        P_.hint(sc ? "Usando " + sc + "." : "Sem escala: escolha acima ou calibre numa cota."),
        !st.scale && areaScalesOnPage(i).length > 1 ? el("p", { class: "hint warn", text: T("Há mais de uma escala escrita nesta folha ({0}). Troque acima se for medir um desenho em outra escala.", areaScalesOnPage(i).map((d) => "1:" + d).join(", ")) }) : null,
      ]) : null,
      ...surveyPanelList(),
      S.empty ? P_.sec(null, [P_.hint("Nada medido ainda.")]) : null,
      el("div", { class: "sticky-apply area-total" }, [
        el("div", { class: "at-row" }, [el("span", { text: "Área total" }), el("b", { text: fmtArea(S.areaTotal) + " m²" })]),
        el("div", { class: "row" }, [
          P_.btn("Copiar", "copy", areasCopy, "grow", { disabled: S.empty, title: "Copiar o levantamento (cola no Excel)" }),
          P_.btn("Excel", "save", surveyXlsx, "grow", { disabled: S.empty, title: "Salvar uma planilha do Excel (.xlsx)" }),
        ]),
        el("div", { class: "row" }, [
          P_.btn("Relatório PDF", "pages", surveyReport, "grow", { disabled: S.empty, title: "Relatório no padrão " + BRAND.short + ", com as folhas marcadas, para anexar ao orçamento" }),
          P_.btn("Inserir na folha", "text", () => { Areas.placing = "table"; toast("Clique na folha onde o quadro deve ficar."); setCursor("copy"); }, "grow", { disabled: S.empty }),
        ]),
        !S.empty ? el("button", { class: "link", text: "Limpar a lista", onclick: async () => { if (await confirmDialog("Limpar o levantamento?", "A lista desta aba fica vazia. As linhas já desenhadas na folha continuam lá.", "Limpar")) { st.items = []; st.n = {}; areasChanged(); } } }) : null,
        S.multi ? P_.hint("O levantamento inclui mais de uma folha.") : null,
      ]),
    ];
  },
  hover(e, at) {
    ovSet(at ? at.page : View.page, "hover", "");
    if (!e || !at || !at.inside) { ovClear("hover"); return; }
    const i = at.page;
    if (Areas.placing) { setCursor("copy"); return; }
    if (Areas.cal) {
      setCursor("cross");
      if (Areas.cal.a && Areas.cal.page === i) ovSet(i, "tool", `<line class="m-draw" x1="${Areas.cal.a[0]}" y1="${Areas.cal.a[1]}" x2="${at.x}" y2="${at.y}"/>`);
      return;
    }
    if (Areas.mode === "offset" || Areas.mode === "arc") { ofsHover(i, [at.x, at.y], e.shiftKey); return; }
    if (Areas.mode === "area" || Areas.mode === "dist" || Areas.mode === "path") {
      setCursor("cross");
      const d = Areas.draft;
      if (d && d.page === i) { d.cur = areasSnap(d, [at.x, at.y], e.shiftKey); areasDrawDraft(); }
      return;
    }
    if (Areas.mode === "count") { setCursor("cross"); return; }
    ovClear("hover");
    const lb = areaLabelAt(i, at.x, at.y);
    if (lb) {
      ovSet(i, "hover", svgRect(lb.rect, "m-hover blue") + (lb.nameRect ? svgRect(lb.nameRect, "m-hover blue") : ""));
      setCursor("pointer");
    } else setCursor("");
  },
  down(e, at) {
    if (!at.inside) return null;
    const i = at.page, x0 = at.x, y0 = at.y;
    if (Areas.mode === "count" && Areas.similar && Areas.similar.step === "box") {
      let r = null;
      return {
        move(ev) {
          const p = ptOn(i, ev);
          r = [Math.min(x0, p[0]), Math.min(y0, p[1]), Math.max(x0, p[0]), Math.max(y0, p[1])];
          ovSet(i, "tool", svgRect(r, "m-pick"));
        },
        up: () => { ovClear("tool"); similarFind(i, r || [x0, y0, x0, y0]); },
      };
    }
    if (Areas.mode === "count" && Areas.similar && Areas.similar.step === "review") {
      return { move() {}, up: (ev, moved) => { if (!moved && !similarToggle(i, x0, y0)) toast("Clique dentro de um quadro para tirar ou pôr de volta. Para terminar, use os botões do painel."); } };
    }
    if (Areas.mode === "count" && e.shiftKey && !Areas.placing && !Areas.cal) {
      let r = null;
      return {
        move(ev) {
          const p = ptOn(i, ev);
          r = [Math.min(x0, p[0]), Math.min(y0, p[1]), Math.max(x0, p[0]), Math.max(y0, p[1])];
          ovSet(i, "tool", svgRect(r, "m-pick"));
        },
        up: (ev, moved) => { ovClear("tool"); if (moved && r) areasCountRemoveBox(i, r); else areasCountClick(i, [x0, y0]); },
        cancel() { ovClear("tool"); },
      };
    }
    return {
      move(ev) {
        // distância também pode ser arrastada
        if (Areas.mode !== "dist" || Areas.placing || Areas.cal) return;
        const p = ptOn(i, ev);
        Areas.draft = { page: i, pts: [[x0, y0]], cur: areasSnap({ pts: [[x0, y0]] }, p, ev.shiftKey), drag: true };
        areasDrawDraft();
      },
      up: (ev, moved) => {
        if (moved && Areas.mode === "dist" && Areas.draft && Areas.draft.drag) {
          const d = Areas.draft; Areas.draft = null; ovClear("tool");
          if (Math.hypot(d.cur[0] - x0, d.cur[1] - y0) > 2) areasAddDist(i, [[x0, y0], d.cur]);
          return;
        }
        if (moved) return;
        if (Areas.placing === "table") { areasPlace(i, at.x, at.y); return; }
        if (Areas.placing === "legend") { areasPlaceLegend(i, at.x, at.y); return; }
        if (Areas.cal) {
          if (!Areas.cal.a || Areas.cal.page !== i) { Areas.cal = { page: i, a: [at.x, at.y], b: null }; return; }
          areasCalDone(i, Areas.cal.a, [at.x, at.y]);
          return;
        }
        if (Areas.mode === "area" || Areas.mode === "dist" || Areas.mode === "path") { areasClick(i, [at.x, at.y], ev.shiftKey); return; }
        if (Areas.mode === "count") { areasCountClick(i, [at.x, at.y]); return; }
        if (Areas.mode === "offset" || Areas.mode === "arc") { ofsClick(i, [at.x, at.y]); return; }
        const lb = areaLabelAt(i, at.x, at.y);
        if (lb) areasToggleLabel(i, lb);
        else if (areaLabels(i) && !areaLabels(i).length) toast("Não há áreas escritas nesta folha para ler. Dá para medir clicando nos cantos do ambiente.", { kind: "warn", action: { label: "Medir agora", fn: () => areasSetMode("area") } });
        else toast("Não achei uma área escrita perto desse ponto. Clique em cima do número da área, ou meça clicando nos cantos.", { action: { label: "Medir agora", fn: () => areasSetMode("area") } });
      },
    };
  },
  dblclick() { if (Areas.draft && (Areas.mode === "area" || Areas.mode === "path")) areasFinish(); },
  /** Botão direito com um traço começado: termina o traço (em vez de abrir o menu). */
  rightclick(e, at) {
    if (Areas.mode === "count" && !Areas.draft && !Areas.placing && !Areas.cal) {
      if (Areas.similar && Areas.similar.step === "review") { if (at && at.inside) similarToggle(at.page, at.x, at.y); return true; }
      if (Areas.similar) return true;
      if (at && at.inside) areasCountRemove(at.page, [at.x, at.y]);
      return true;
    }
    if (!Areas.draft || Areas.draft.drag) return false;
    if (Areas.mode === "area" || Areas.mode === "path") { areasFinish(); return true; }
    if (Areas.mode === "dist") { Areas.draft = null; ovClear("tool"); return true; }
    return false;
  },
  keydown(e) {
    if (!Areas.draft) return false;
    if (e.key === "Enter") { areasFinish(); return true; }
    if (e.key === "Backspace") { Areas.draft.pts.pop(); if (!Areas.draft.pts.length) Areas.draft = null; areasDrawDraft(); return true; }
    return false;
  },
  escape() {
    if (ofsCancel()) return true;
    if (similarCancel()) return true;
    if (Areas.draft || Areas.cal || Areas.placing) { Areas.draft = null; Areas.cal = null; Areas.placing = null; ovClear("tool"); renderPanel(); return true; }
    return false;
  },
};

/** Shift: trecho reto (horizontal ou vertical) a partir do último ponto. */
function areasSnap(d, p, shift) {
  const last = d.pts[d.pts.length - 1];
  if (!shift || !last) return p;
  return Math.abs(p[0] - last[0]) > Math.abs(p[1] - last[1]) ? [p[0], last[1]] : [last[0], p[1]];
}
function areasClick(i, p, shift) {
  let d = Areas.draft;
  if (!d || d.page !== i || d.drag) { d = Areas.draft = { page: i, pts: [], cur: p }; }
  p = areasSnap(d, p, shift);
  if (Areas.mode === "area" && d.pts.length >= 3 && Math.hypot(p[0] - d.pts[0][0], p[1] - d.pts[0][1]) < 8 / View.S()) { areasFinish(); return; }
  const last = d.pts[d.pts.length - 1];
  if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.5) return;          // clique repetido (duplo clique)
  d.pts.push(p); d.cur = p;
  if (Areas.mode === "dist" && d.pts.length === 2) { areasFinish(); return; }
  areasDrawDraft();
}
function areasFinish() {
  const d = Areas.draft;
  Areas.draft = null;
  ovClear("tool");
  if (!d) return;
  if (Areas.mode === "area") { if (d.pts.length < 3) { toast("Marque pelo menos 3 cantos."); return; } areasAddArea(d.page, d.pts); }
  else if (Areas.mode === "dist") { if (d.pts.length === 2) areasAddDist(d.page, d.pts); }
  else if (Areas.mode === "path") { if (d.pts.length < 2) { toast("Marque pelo menos 2 pontos."); return; } areasAddPath(d.page, d.pts); }
}
function areasDrawDraft() {
  const d = Areas.draft;
  ovClear("tool");
  if (!d) return;
  const pts = d.pts.concat(d.cur ? [d.cur] : []);
  const isArea = Areas.mode === "area", S = 1 / View.S();
  const col = Areas.mode === "path" ? rgbHex(sysOf(Areas.sys).c) : null;
  let html = isArea ? `<polygon class="m-draw fill${Areas.sub ? " sub" : ""}" points="${pts.map((p) => p.join(",")).join(" ")}"/>`
    : `<polyline class="m-draw" ${col ? `style="stroke:${col};stroke-dasharray:none"` : ""} points="${pts.map((p) => p.join(",")).join(" ")}"/>`;
  for (const p of d.pts) html += `<circle class="m-vtx" cx="${p[0]}" cy="${p[1]}" r="${4 * S}"/>`;
  const mpp = areaMpp(d.page);
  if (mpp && pts.length >= 2) {
    const fs = sheetFs(d.page), U = fs / 11, last = d.pts[d.pts.length - 1];
    const seg = last && d.cur ? Math.hypot(d.cur[0] - last[0], d.cur[1] - last[1]) * mpp : 0;
    let t = fmtLen(seg) + " m";
    if (Areas.mode === "path" && pts.length > 2) t = fmtLen(seg) + " m · total " + fmtLen(polyLen(pts) * mpp) + " m";
    if (d.cur) html += `<text class="m-area-t seg" x="${d.cur[0] + 8 * U}" y="${d.cur[1] - 8 * U}" font-size="${fs}">${t}</text>`;
    if (isArea && pts.length >= 3) {
      const c = polyCentroid(pts);
      html += `<text class="m-area-t" x="${c[0]}" y="${c[1]}" font-size="${fs}" text-anchor="middle">${fmtArea(polyArea(pts) * mpp * mpp)} m²</text>`;
    }
  }
  ovSet(d.page, "tool", html);
}

bus.on("page:show", (i) => { if (Tool === Tools.areas) areasDraw(i); });
bus.on("words:loaded", (i) => { if (Tool === Tools.areas) { areasDraw(i); if (i === View.page) renderPanel(); } });
bus.on("view:page", () => { if (Tool === Tools.areas) renderPanel(); });
bus.on("view:zoom", () => { if (Tool === Tools.areas) { areasDrawAll(); areasDrawDraft(); } });
bus.on("doc:open", () => { Areas.draft = null; Areas.cal = null; Areas.placing = null; if (Tool === Tools.areas) { areasDrawAll(); renderPanel(); } });
bus.on("doc:struct", () => { const s = Areas.byDoc.get(Tabs.active); if (s) { s.items = []; s.n = {}; } for (const k of [...ScaleSeen.keys()]) if (k.startsWith(Tabs.active + ":")) ScaleSeen.delete(k); });
bus.on("doc:close", () => { for (const id of [...Areas.byDoc.keys()]) if (!Tabs.list.some((t) => t.id === id)) Areas.byDoc.delete(id); });
