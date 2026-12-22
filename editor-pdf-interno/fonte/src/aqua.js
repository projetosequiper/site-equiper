/*
 * Editor de PDF · Equiper — água quente: circuito (tubos, equipamentos, pontos de uso) e simulação
 *
 * Usado pelo motor (desenho no PDF), pela tela (prévia, painel, apresentação) e pelos testes.
 * Não acessa o PDF nem a tela: recebe o modelo e devolve desenho, rede e resultados.
 *
 * Modelo (pontos da folha, origem no canto superior esquerdo, y para baixo):
 *   { v: 1, mpp: metros por ponto (a escala),
 *     pipes: [{ id, role: "ida"|"ret", mat: "cpvc"|"ppr20"|"ppr25", d: bitola nominal (mm), ins: isolado, pts: [[x, y], ...] }],
 *     eq:    [{ id, type, p: [x, y], rot: graus (horário na tela), ...dados do equipamento }],
 *     par:   { pRef, floors, mcaFloor, pPress, tAmb, tHot, hours },
 *     st:    { labels, size } }
 *
 * Equipamentos: aquecedor { t, delay } · boilerV/boilerH { vol, t } · bomba { tOn } · ducha/lavatorio/pia/banheira { q }.
 */
var AQUA = (function () {
  "use strict";

  const MM = 72 / 25.4;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function fmt(v, dec) {
    const d = dec == null ? 2 : dec, k = Math.pow(10, d);
    return (Math.round(v * k) / k).toFixed(d).replace(".", ",");
  }
  function fmtTime(s) {
    if (s == null || !isFinite(s)) return "mais de 10 min";
    if (s < 1) return "menos de 1 s";
    if (s < 60) return Math.round(s) + " s";
    const m = Math.floor(s / 60), r = Math.round(s - m * 60);
    return r ? m + " min " + String(r).padStart(2, "0") + " s" : m + " min";
  }
  let idSeq = 0;
  const newId = () => "a" + Date.now().toString(36) + (++idSeq).toString(36);

  // ------------------------------------------------------------------ tubos

  /** Diâmetro externo e parede (mm). CPVC: Tigre Aquatherm. PPR: PN 20 (SDR 7,4) e PN 25 (SDR 6). */
  const MATS = {
    cpvc: { name: "CPVC", long: "CPVC (Aquatherm)", k: 0.14, rho: 1550, c: 1000,
      sizes: [[15, 15.9, 1.8], [22, 22.2, 2.1], [28, 28.6, 2.6], [35, 34.9, 3.2], [42, 41.3, 3.8], [54, 54.0, 4.9]] },
    ppr20: { name: "PPR PN 20", long: "PPR PN 20", k: 0.24, rho: 900, c: 1900,
      sizes: [[20, 20, 2.8], [25, 25, 3.5], [32, 32, 4.4], [40, 40, 5.5], [50, 50, 6.9], [63, 63, 8.6]] },
    ppr25: { name: "PPR PN 25", long: "PPR PN 25", k: 0.24, rho: 900, c: 1900,
      sizes: [[20, 20, 3.4], [25, 25, 4.2], [32, 32, 5.4], [40, 40, 6.7], [50, 50, 8.3], [63, 63, 10.5]] },
  };
  /** Medidas da bitola (mm): { d, de, e, di }. */
  function dims(mat, d) {
    const M = MATS[mat] || MATS.cpvc;
    const s = M.sizes.find((x) => x[0] === +d) || M.sizes[2];
    return { d: s[0], de: s[1], e: s[2], di: Math.round((s[1] - 2 * s[2]) * 100) / 100 };
  }
  /** Bitola do outro material com o diâmetro interno mais parecido (28 CPVC → 32 PPR). */
  function equiv(toMat, d, fromMat) {
    const di = dims(fromMat, d).di, M = MATS[toMat] || MATS.cpvc;
    let best = M.sizes[0], bd = Infinity;
    for (const s of M.sizes) { const e = Math.abs(s[1] - 2 * s[2] - di); if (e < bd - 1e-9) { bd = e; best = s; } }
    return best[0];
  }
  const pipeW = (p) => 0.55 + dims(p.mat, p.d).de * 0.045;

  // ------------------------------------------------------------------ equipamentos

  const RED = [0.84, 0.1, 0.12], ORANGE = [0.93, 0.52, 0.1], BLUE = [0.12, 0.4, 0.84], BLACK = [0, 0, 0], WHITE = [1, 1, 1], GRAY = [0.55, 0.58, 0.62], GREEN = [0.02, 0.5, 0.4];
  const drops = (pts) => pts.map(([x, y]) => ["circle", x, y, 5, { fill: "C" }]);

  /** Boilers da linha Solis: volume (L), diâmetro, comprimento tubo a tubo e distância entre os suportes (mm). */
  const BOILERS = [[200, 530, 1460, 825], [300, 650, 1420, 670], [400, 650, 1710, 970], [500, 750, 1745, 865], [600, 750, 1855, 885], [800, 840, 2040, 1115], [1000, 840, 2410, 1210]];
  function boilerSize(vol) {
    let b = BOILERS[0];
    for (const x of BOILERS) if (Math.abs(x[0] - vol) < Math.abs(b[0] - vol)) b = x;
    return { vol: b[0], D: b[1], L: b[2], sup: b[3] };
  }
  /** Aquecedores a gás no formato Rinnai, vistos de cima: largura × profundidade (mm). */
  const HEATERS = {
    normal: { name: "Normal", long: "Normal · 35 × 17 cm", w: 350, d: 170 },
    grande: { name: "Grande (40 ou 43 L)", long: "Grande 40/43 L · 47 × 27,6 cm", w: 470, d: 276 },
  };
  const FLAME = "M0 -32 C12 -16 22 -6 16 12 C12 24 4 30 0 30 C-10 30 -18 22 -18 10 C-18 -2 -8 -6 -6 -18 C-2 -10 2 -8 4 -2 C6 -12 4 -22 0 -32 Z";

  /**
   * Símbolos. Os de papel têm caixa em unidades (`u` = milímetros de papel para 100 unidades).
   * Os de tamanho real (`real`) desenham em milímetros na escala da folha; neles a espessura do traço e a letra são em pt.
   * "C" = cor do equipamento.
   */
  const EQ = {
    aquecedor: { name: "Aquecedor a gás", label: "Aquecedor", cat: "src", color: BLACK, def: { t: 50, delay: 4, model: "normal" },
      real: (e) => {
        const H = HEATERS[e.model] || HEATERS.normal, w = H.w, d = H.d, k = d * 0.62 / 62;
        return { box: [w, d], draw: [["rect", -w / 2, -d / 2, w / 2, d / 2, 22, { fill: WHITE, stroke: "C", sw: 0.9 }],
          ["rect", -w / 2 + 18, -d / 2 + 18, w / 2 - 18, d / 2 - 18, 12, { stroke: "C", sw: 0.35 }],
          ["path", FLAME, { fill: RED }, k, 0, 0]] };
      } },
    boilerV: { name: "Boiler vertical", label: "Boiler", cat: "src", color: BLACK, def: { vol: 200, t: 60 },
      real: (e) => {
        const b = boilerSize(e.vol), r = b.D / 2, n = Math.max(40, b.D * 0.1), a1 = 22 * Math.PI / 180;
        const stub = (sg) => { const x0 = r * Math.cos(a1) - 4, y0 = sg * r * Math.sin(a1); return ["path", `M${x0} ${y0} L${x0 + n} ${y0}`, { stroke: "C", sw: 1.4 }]; };
        return { box: [b.D + 2 * n, b.D], draw: [stub(1), stub(-1), ["circle", 0, 0, r, { fill: WHITE, stroke: "C", sw: 0.9 }], ["circle", 0, 0, r * 0.82, { stroke: "C", sw: 0.4 }], ["text", 0, 0, "BL", 0.34, 8]] };
      } },
    boilerH: { name: "Boiler horizontal", label: "Boiler", cat: "src", color: BLACK, def: { vol: 200, t: 60 },
      real: (e) => {
        const b = boilerSize(e.vol), r = b.D / 2, body = b.L - 2 * Math.max(50, b.L * 0.04), hs = b.sup / 2;
        return { box: [b.L, b.D + 80], draw: [
          ["rect", -hs - 30, -r - 40, -hs + 30, r + 40, 0, { stroke: "C", sw: 0.5 }], ["rect", hs - 30, -r - 40, hs + 30, r + 40, 0, { stroke: "C", sw: 0.5 }],
          ["path", `M${-b.L / 2} 0 L${b.L / 2} 0`, { stroke: "C", sw: 1.4 }],
          ["rect", -body / 2, -r, body / 2, r, r * 0.45, { fill: WHITE, stroke: "C", sw: 0.9 }],
          ["text", 0, 0, "BL", 0.34, 8]] };
      } },
    bomba: { name: "Bomba de circulação", label: "Bomba", cat: "pump", u: 6.5, box: [100, 100], color: BLACK, def: { tOn: 40 },
      draw: [["circle", 0, 0, 44, { fill: WHITE, stroke: "C", sw: 6 }], ["path", "M-20 -26 L30 0 L-20 26 Z", { fill: "C" }]] },
    ducha: { name: "Ducha", label: "Ducha", cat: "use", u: 7, box: [100, 100], color: BLUE, def: { q: 12 },
      draw: [["circle", 0, -16, 24, { fill: WHITE, stroke: "C", sw: 7 }], ...drops([[-22, 22], [-8, 30], [8, 30], [22, 22], [0, 16], [0, 42], [-15, 40], [15, 40]])] },
    lavatorio: { name: "Lavatório", label: "Lavatório", cat: "use", u: 7, box: [100, 100], color: BLUE, def: { q: 6 },
      draw: [["path", "M-38 -18 L38 -18 L38 2 C38 24 21 36 0 36 C-21 36 -38 24 -38 2 Z", { fill: WHITE, stroke: "C", sw: 6 }], ["circle", 0, 8, 7, { fill: "C" }],
        ["path", "M0 -18 L0 -38 L18 -38", { stroke: "C", sw: 6 }]] },
    pia: { name: "Pia de cozinha", label: "Pia", cat: "use", u: 7, box: [100, 100], color: BLUE, def: { q: 8 },
      draw: [["rect", -44, -30, 44, 32, 8, { fill: WHITE, stroke: "C", sw: 6 }], ["rect", -32, -18, 32, 20, 6, { stroke: "C", sw: 3.5 }], ["circle", 0, 1, 6, { fill: "C" }]] },
    banheira: { name: "Banheira", label: "Banheira", cat: "use", u: 8, box: [150, 80], color: BLUE, def: { q: 20 },
      draw: [["rect", -71, -36, 71, 36, 14, { fill: WHITE, stroke: "C", sw: 6 }], ["rect", -58, -25, 58, 25, 11, { stroke: "C", sw: 3.5 }], ["circle", 50, 0, 6, { fill: "C" }]] },
  };
  const EQ_ORDER = ["aquecedor", "boilerV", "boilerH", "bomba", "ducha", "lavatorio", "pia", "banheira"];

  const DEF_PAR = { pRef: 10, floors: 4, mcaFloor: 3, pPress: 25, tAmb: 22, tHot: 38, hours: 2, tMin: 33, tMax: 44 };
  const DEF_ST = { labels: true, size: 1 };

  function empty(mpp) { return { v: 1, mpp: mpp || null, pipes: [], eq: [], par: Object.assign({}, DEF_PAR), st: Object.assign({}, DEF_ST) }; }
  function norm(m) {
    const out = Object.assign(empty(m && m.mpp), m || {});
    out.par = Object.assign({}, DEF_PAR, (m && m.par) || {});
    out.st = Object.assign({}, DEF_ST, (m && m.st) || {});
    out.pipes = Array.isArray(out.pipes) ? out.pipes.filter((p) => p && Array.isArray(p.pts) && p.pts.length >= 2) : [];
    out.eq = Array.isArray(out.eq) ? out.eq.filter((e) => e && EQ[e.type] && Array.isArray(e.p)) : [];
    for (const e of out.eq) {
      for (const [k, v] of Object.entries(EQ[e.type].def)) if (e[k] == null) e[k] = v;
      if (e.type === "boilerV" || e.type === "boilerH") e.vol = boilerSize(+e.vol).vol;
      if (e.type === "aquecedor" && !HEATERS[e.model]) e.model = "normal";
    }
    for (const p of out.pipes) { if (!MATS[p.mat]) p.mat = "cpvc"; p.d = dims(p.mat, p.d).d; if (p.role !== "ret" && p.role !== "ban") p.role = "ida"; }
    // trajetos de banheiro (do registro até a ducha): numerados e com as opções da simulação
    const bu = new Set(), btodo = [];
    for (const p of out.pipes) {
      if (p.role !== "ban") continue;
      p.bath = bathCfg(p.bath); p.ins = false;
      const n = Math.round(+p.n);
      if (n > 0 && !bu.has(n)) { p.n = n; bu.add(n); } else btodo.push(p);
    }
    for (const p of btodo) { let n = 1; while (bu.has(n)) n++; p.n = n; bu.add(n); }
    // pontos de uso numerados por tipo (Ducha 1, Ducha 2…): quem não tem número (ou repete) ganha o menor livre
    const used = {}, todo = [];
    for (const e of out.eq) {
      if (EQ[e.type].cat !== "use") continue;
      const u = used[e.type] || (used[e.type] = new Set()), n = Math.round(+e.n);
      if (n > 0 && !u.has(n)) { e.n = n; u.add(n); } else todo.push(e);
    }
    for (const e of todo) { const u = used[e.type] || (used[e.type] = new Set()); let n = 1; while (u.has(n)) n++; e.n = n; u.add(n); }
    return out;
  }
  /** Nome com o número, para os pontos de uso: "Ducha 2". */
  const eqName = (e, long) => (long ? EQ[e.type].name : EQ[e.type].label) + (EQ[e.type].cat === "use" && e.n ? " " + e.n : "");
  /** Próximo número livre para um ponto de uso deste tipo. */
  function nextNum(m, type) {
    const u = new Set(((m && m.eq) || []).filter((e) => e.type === type).map((e) => Math.round(+e.n)));
    let n = 1; while (u.has(n)) n++;
    return n;
  }
  /** Próximo número livre para um trajeto de banheiro. */
  function nextBath(m) {
    const u = new Set(((m && m.pipes) || []).filter((p) => p.role === "ban").map((p) => Math.round(+p.n)));
    let n = 1; while (u.has(n)) n++;
    return n;
  }
  const isEmpty = (m) => !(m && ((m.pipes && m.pipes.length) || (m.eq && m.eq.length)));
  function newEq(type, p, rot, extra) { return Object.assign({ id: newId(), type, p: [p[0], p[1]], rot: rot || 0 }, EQ[type].def, extra || {}); }

  const MPP50 = 25.4 / 72 * 50 / 1000;
  /**
   * Tamanho dos símbolos, da espessura dos tubos e das etiquetas: o ajuste "Símbolos" do painel vezes o fator da escala.
   * Proporcional à escala: 1 em 1:50 e nas escalas menores (1:75, 1:100…); numa folha mais ampliada (1:25, 1:20, 1:10…)
   * cresce na proporção do desenho, como os equipamentos em tamanho real. Mesmo fator do Medir e do Croqui.
   */
  const scaleK = (mpp) => (mpp > 0 ? Math.min(12, Math.max(1, MPP50 / mpp)) : 1);
  const szOf = (m) => ((m.st && m.st.size) || 1) * scaleK(m.mpp);
  /** Desenho do símbolo, caixa e escala (pt da folha por unidade). */
  function shape(m, e) {
    const d = EQ[e.type];
    if (d.real) { const r = d.real(e); return { draw: r.draw, box: r.box, s: 1 / (1000 * (m.mpp || MPP50)), abs: true }; }
    return { draw: d.draw, box: d.box, s: d.u * MM / 100 * szOf(m), abs: false };
  }
  /** Raio do símbolo na folha (pt) — também a distância para "ligar" um tubo nele. */
  function eqRadius(m, e) { const sh = shape(m, e); return Math.max(6, Math.hypot(sh.box[0], sh.box[1]) / 2 * sh.s); }
  function eqHalf(m, e) {
    const sh = shape(m, e), a = ((e.rot || 0) % 180 + 180) % 180;
    const w = sh.box[0] / 2 * sh.s, h = sh.box[1] / 2 * sh.s, c = Math.abs(Math.cos(a * Math.PI / 180)), sn = Math.abs(Math.sin(a * Math.PI / 180));
    return [w * c + h * sn, w * sn + h * c];
  }

  // ---- desenho dos símbolos (pontos na folha)

  function circlePts(cx, cy, r, n) { const out = []; n = n || 36; for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return out; }
  function rrectPts(x0, y0, x1, y1, r) {
    r = Math.min(r || 0, (x1 - x0) / 2, (y1 - y0) / 2);
    if (r <= 0) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const out = [], arc = (cx, cy, a0) => { for (let k = 0; k <= 6; k++) { const t = (a0 + k * 15) * Math.PI / 180; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } };
    arc(x1 - r, y0 + r, -90); arc(x1 - r, y1 - r, 0); arc(x0 + r, y1 - r, 90); arc(x0 + r, y0 + r, 180);
    return out;
  }
  function pathPts(d) {
    const tok = d.match(/[MLCZ]|-?\d*\.?\d+/g) || [], subs = [];
    let cur = null, k = 0, cmd = "", pos = [0, 0];
    const num = () => +tok[k++];
    while (k < tok.length) {
      if (/[MLCZ]/.test(tok[k])) cmd = tok[k++];
      if (cmd === "M") { pos = [num(), num()]; cur = { pts: [pos], closed: false }; subs.push(cur); cmd = "L"; }
      else if (cmd === "L") { pos = [num(), num()]; cur.pts.push(pos); }
      else if (cmd === "C") {
        const c1 = [num(), num()], c2 = [num(), num()], e = [num(), num()], p0 = pos;
        for (let s = 1; s <= 10; s++) {
          const t = s / 10, u = 1 - t;
          cur.pts.push([u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * e[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * e[1]]);
        }
        pos = e;
      } else if (cmd === "Z") { if (cur) cur.closed = true; }
      else k++;
    }
    return subs;
  }
  /** Itens (linhas/polígonos) e textos do símbolo, já na folha. color: substitui a cor (realce). */
  function eqGeom(m, e, out, color) {
    const d = EQ[e.type], sh = shape(m, e), s = sh.s, C = color || d.color, a = (e.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const T = (x, y) => [e.p[0] + (x * ca - y * sa) * s, e.p[1] + (x * sa + y * ca) * s];
    const col = (v) => v === "C" ? C : v;
    for (const pr of sh.draw) {
      const t = pr[0];
      if (t === "text") {
        // papel: tamanho em unidades; real: fração do menor lado, até um máximo em pt (centralizado na altura)
        const size = sh.abs ? Math.min(pr[5] || 8, Math.min(sh.box[0], sh.box[1]) * s * pr[4]) : pr[4] * s;
        const p = T(pr[1], pr[2]);
        out.texts.push({ s: pr[3], p: sh.abs ? [p[0], p[1] + size * 0.36] : p, r: [1, 0], size, bold: true, color: C, align: "c" });
        continue;
      }
      const st = t === "circle" ? pr[4] : t === "rect" ? pr[6] : pr[2];
      let subs;
      if (t === "circle") subs = [{ pts: circlePts(pr[1], pr[2], pr[3]), closed: true }];
      else if (t === "rect") subs = [{ pts: rrectPts(pr[1], pr[2], pr[3], pr[4], pr[5]), closed: true }];
      else { subs = pathPts(pr[1]); if (pr[3]) subs = subs.map((sp) => ({ pts: sp.pts.map((q) => [q[0] * pr[3] + (pr[4] || 0), q[1] * pr[3] + (pr[5] || 0)]), closed: sp.closed })); }
      const w = sh.abs ? (st.sw || 0) : (st.sw || 0) * s;
      for (const sp of subs) out.items.push({ pts: sp.pts.map((q) => T(q[0], q[1])), closed: sp.closed, fill: st.fill ? col(st.fill) : null, stroke: st.stroke ? col(st.stroke) : null, w });
    }
  }

  // ------------------------------------------------------------------ medidas

  const polyLenPt = (pts) => { let L = 0; for (let k = 1; k < pts.length; k++) L += dist(pts[k], pts[k - 1]); return L; };
  const pipeLen = (m, p) => polyLenPt(p.pts) * (m.mpp || 0);

  function dashed(pts, on, off) {
    const out = [];
    let cur = [pts[0]], left = on, draw = true;
    for (let k = 1; k < pts.length; k++) {
      let a = pts[k - 1];
      const b = pts[k];
      let L = dist(a, b);
      while (L > 1e-9) {
        if (L >= left) {
          const p = add(a, mul(sub(b, a), left / L));
          if (draw) { cur.push(p); out.push(cur); }
          draw = !draw; cur = [p]; a = p; L -= left; left = draw ? on : off;
        } else { if (draw) cur.push(b); left -= L; L = 0; }
      }
    }
    if (draw && cur.length > 1) out.push(cur);
    return out;
  }

  // ------------------------------------------------------------------ desenho completo

  /**
   * Linhas, polígonos e textos do circuito.
   * items: { pts, closed, fill: [r,g,b]|null, stroke: [r,g,b]|null, w } (na ordem de desenho)
   * texts: { s, p, r: direção de leitura, size, bold, color, align: "c"|"l" }
   */
  function geom(model, opt) {
    opt = opt || {};
    const m = norm(model), out = { items: [], texts: [] }, sz = szOf(m);
    const lineOf = (pts, w, color) => out.items.push({ pts, closed: false, fill: null, stroke: color, w });
    const mixed = new Set(m.pipes.filter((p) => p.role !== "ban").map((p) => p.mat)).size > 1;
    for (const role of opt.noPipes || opt.noPipeLines ? [] : ["ret", "ida"]) {
      for (const p of m.pipes) {
        if (p.role !== role) continue;
        const w = pipeW(p) * sz, col = opt.color || (role === "ida" ? RED : ORANGE);
        if (role === "ret") for (const seg of dashed(p.pts, 4.2 * sz, 2.6 * sz)) lineOf(seg, w, col);
        else lineOf(p.pts, w, col);
      }
    }
    // trajeto do banheiro: pontilhado verde, do registro (bolinha com o R) até a ducha
    const showBan = !(opt.noPipes || opt.noPipeLines);
    if (showBan) for (const p of m.pipes) {
      if (p.role !== "ban") continue;
      const col = opt.color || GREEN, w = 0.9 * sz, a = banStart(m, p), r = 2.6 * sz;
      for (const seg of dashed(p.pts, 1.6 * sz, 1.5 * sz)) lineOf(seg, w, col);
      out.items.push({ pts: circlePts(a[0], a[1], r, 24), closed: true, fill: WHITE, stroke: col, w: 0.7 * sz });
      out.texts.push({ s: "R", p: [a[0], a[1] + r * 0.42], r: [1, 0], size: r * 1.15, bold: true, color: col, align: "c" });
      const b = a === p.pts[0] ? p.pts[p.pts.length - 1] : p.pts[0];
      out.items.push({ pts: circlePts(b[0], b[1], 0.9 * sz, 12), closed: true, fill: col, stroke: null, w: 0 });
    }
    for (const e of m.eq) eqGeom(m, e, out, opt.color);
    if (m.st.labels !== false && !opt.noLabels) {
      const fs = 5.6 * sz;
      for (const p of opt.noPipes ? [] : m.pipes) {
        if (p.role === "ban" && !showBan) continue;
        let best = -1, bl = 0;
        for (let k = 1; k < p.pts.length; k++) { const l = dist(p.pts[k], p.pts[k - 1]); if (l > bl) { bl = l; best = k; } }
        if (best < 0 || bl < 4) continue;
        const a = p.pts[best - 1], b = p.pts[best];
        let r = mul(sub(b, a), 1 / bl);
        if (r[0] < -1e-6 || (Math.abs(r[0]) <= 1e-6 && r[1] > 0)) r = mul(r, -1);
        const up = [r[1], -r[0]], mid = mul(add(a, b), 0.5), off = pipeW(p) * sz / 2 + 1.6 * sz;
        const txt = p.role === "ban" ? "Banheiro " + p.n + (m.mpp ? " · " + fmt(pipeLen(m, p)) + " m" : "")
          : (p.role === "ida" ? "AQ " : "RET ") + p.d + (mixed ? " " + MATS[p.mat].name : "") + (p.ins ? " isol." : "") + (m.mpp ? " · " + fmt(pipeLen(m, p)) + " m" : "");
        // a etiqueta do banheiro fica do outro lado da linha: o trajeto costuma passar por cima do tubo de ida
        out.texts.push({ s: txt, p: p.role === "ban" ? add(mid, mul(up, -(off + fs * 0.78))) : add(mid, mul(up, off)), r, size: fs, bold: true, color: opt.color || (p.role === "ban" ? GREEN : p.role === "ida" ? RED : ORANGE), align: "c" });
      }
      // nome do equipamento: embaixo, em cima, à direita ou à esquerda — onde não cruzar tubo nem outro símbolo
      const segs = [];
      for (const p of m.pipes) for (let k = 1; k < p.pts.length; k++) segs.push([p.pts[k - 1], p.pts[k], pipeW(p) * sz / 2 + 0.6]);
      const boxes = m.eq.map((e) => { const h = eqHalf(m, e); return { id: e.id, r: [e.p[0] - h[0], e.p[1] - h[1], e.p[0] + h[0], e.p[1] + h[1]] }; });
      const taken = [];
      const free = (r, id) => !segs.some((sg) => segHitsRect(sg[0], sg[1], r, sg[2])) && !boxes.some((b) => b.id !== id && rectsHit(b.r, r, 0.5)) && !taken.some((t) => rectsHit(t, r, 0.5));
      for (const e of m.eq) {
        const d = EQ[e.type], h = eqHalf(m, e);
        let s = eqName(e);
        if (d.cat === "src" && e.type !== "aquecedor") s += " " + boilerSize(e.vol).vol + " L";
        if (e.type === "aquecedor" && e.model === "grande") s += " 40/43 L";
        const w = s.length * fs * 0.56, gap = 1.6 * sz, asc = fs * 0.75, dsc = fs * 0.25;
        const cands = [
          { p: [e.p[0], e.p[1] + h[1] + gap + asc], align: "c", r: [e.p[0] - w / 2, e.p[1] + h[1] + gap, e.p[0] + w / 2, e.p[1] + h[1] + gap + asc + dsc] },
          { p: [e.p[0] + h[0] + gap, e.p[1] + asc / 2], align: "l", r: [e.p[0] + h[0] + gap, e.p[1] - asc / 2, e.p[0] + h[0] + gap + w, e.p[1] + asc / 2 + dsc] },
          { p: [e.p[0], e.p[1] - h[1] - gap - dsc], align: "c", r: [e.p[0] - w / 2, e.p[1] - h[1] - gap - asc - dsc, e.p[0] + w / 2, e.p[1] - h[1] - gap] },
          { p: [e.p[0] - h[0] - gap - w, e.p[1] + asc / 2], align: "l", r: [e.p[0] - h[0] - gap - w, e.p[1] - asc / 2, e.p[0] - h[0] - gap, e.p[1] + asc / 2 + dsc] },
        ];
        const c = cands.find((k) => free(k.r, e.id)) || cands[0];
        taken.push(c.r);
        out.texts.push({ s, p: c.p, r: [1, 0], size: fs, bold: true, color: opt.color || (d.cat === "use" ? BLUE : BLACK), align: c.align });
      }
    }
    return finish(out);
  }
  function rectsHit(a, b, pad) { return a[0] - pad < b[2] && a[2] + pad > b[0] && a[1] - pad < b[3] && a[3] + pad > b[1]; }
  /** O segmento (engrossado em `pad`) toca o retângulo? */
  function segHitsRect(a, b, r, pad) {
    const R = [r[0] - pad, r[1] - pad, r[2] + pad, r[3] + pad];
    const inside = (p) => p[0] >= R[0] && p[0] <= R[2] && p[1] >= R[1] && p[1] <= R[3];
    if (inside(a) || inside(b)) return true;
    const cr = (p, q, u, v) => { const d = (q[0] - p[0]) * (v[1] - u[1]) - (q[1] - p[1]) * (v[0] - u[0]); if (Math.abs(d) < 1e-12) return false; const t = ((u[0] - p[0]) * (v[1] - u[1]) - (u[1] - p[1]) * (v[0] - u[0])) / d, s2 = ((u[0] - p[0]) * (q[1] - p[1]) - (u[1] - p[1]) * (q[0] - p[0])) / d; return t >= 0 && t <= 1 && s2 >= 0 && s2 <= 1; };
    const c = [[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]];
    for (let k = 0; k < 4; k++) if (cr(a, b, c[k], c[(k + 1) % 4])) return true;
    return false;
  }
  function finish(out) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const g = (p, r) => { if (p[0] - r < x0) x0 = p[0] - r; if (p[1] - r < y0) y0 = p[1] - r; if (p[0] + r > x1) x1 = p[0] + r; if (p[1] + r > y1) y1 = p[1] + r; };
    for (const it of out.items) for (const p of it.pts) g(p, (it.w || 0) / 2 + 1);
    for (const t of out.texts) {
      const w = t.s.length * t.size * 0.6 + 2, up = [t.r[1], -t.r[0]];
      const o = t.align === "l" ? t.p : add(t.p, mul(t.r, -w / 2));
      for (const c of [o, add(o, mul(t.r, w)), add(o, mul(up, t.size * 1.1)), add(add(o, mul(t.r, w)), mul(up, t.size * 1.1)), add(o, mul(up, -t.size * 0.35))]) g(c, 1);
    }
    out.rect = isFinite(x0) ? [x0, y0, x1, y1] : null;
    return out;
  }

  const cssRgb = (c) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  /** SVG (pontos da folha) para a prévia na tela. */
  function svg(g, extraCls) {
    const f = (v) => Math.round(v * 100) / 100, parts = [];
    for (const it of g.items) {
      const pts = it.pts.map((p) => f(p[0]) + "," + f(p[1])).join(" ");
      parts.push(`<${it.closed ? "polygon" : "polyline"} points="${pts}" fill="${it.fill ? cssRgb(it.fill) : "none"}" stroke="${it.stroke ? cssRgb(it.stroke) : "none"}" stroke-width="${f(it.w || 0)}" stroke-linejoin="round" stroke-linecap="round" style="vector-effect:none"/>`);
    }
    for (const t of g.texts) {
      const ang = Math.atan2(t.r[1], t.r[0]) * 180 / Math.PI;
      parts.push(`<text x="0" y="0" transform="translate(${f(t.p[0])} ${f(t.p[1])}) rotate(${f(ang)})" font-size="${f(t.size)}" font-family="Arial, Helvetica, sans-serif"${t.bold ? ' font-weight="700"' : ""} text-anchor="${t.align === "l" ? "start" : "middle"}" fill="${cssRgb(t.color || BLACK)}">${esc(t.s)}</text>`);
    }
    return `<g${extraCls ? ` class="${extraCls}"` : ""}>${parts.join("")}</g>`;
  }

  // ------------------------------------------------------------------ edição

  function moveAll(model, dx, dy) {
    const m = norm(JSON.parse(JSON.stringify(model)));
    for (const p of m.pipes) p.pts = p.pts.map((q) => [q[0] + dx, q[1] + dy]);
    for (const e of m.eq) e.p = [e.p[0] + dx, e.p[1] + dy];
    return m;
  }
  function distToSeg(p, a, b) {
    const ab = sub(b, a), L2 = dot(ab, ab);
    if (L2 < 1e-12) return dist(p, a);
    const t = clamp(dot(sub(p, a), ab) / L2, 0, 1);
    return dist(p, add(a, mul(ab, t)));
  }
  function projOnSeg(p, a, b) {
    const ab = sub(b, a), L2 = dot(ab, ab);
    const t = L2 < 1e-12 ? 0 : clamp(dot(sub(p, a), ab) / L2, 0, 1);
    return { t, p: add(a, mul(ab, t)) };
  }
  /** O que está sob o ponto: { kind: "eq", id } | { kind: "pipe", id, vertex?, seg } (equipamentos por cima). */
  function hit(model, p, tol) {
    const m = norm(model);
    for (let k = m.eq.length - 1; k >= 0; k--) { const e = m.eq[k], h = eqHalf(m, e); if (Math.abs(p[0] - e.p[0]) <= h[0] + tol * 0.5 && Math.abs(p[1] - e.p[1]) <= h[1] + tol * 0.5) return { kind: "eq", id: e.id }; }
    let best = null, bd = tol;
    for (const pp of m.pipes) {
      pp.pts.forEach((q, k) => { const d = dist(p, q); if (d < bd) { bd = d; best = { kind: "pipe", id: pp.id, vertex: k }; } });
    }
    if (best) return best;
    bd = tol;
    for (const pp of m.pipes) for (let k = 1; k < pp.pts.length; k++) { const d = distToSeg(p, pp.pts[k - 1], pp.pts[k]); if (d < bd) { bd = d; best = { kind: "pipe", id: pp.id, seg: k }; } }
    return best;
  }
  /** Pontos de encaixe: centros dos equipamentos e pontas/cantos dos tubos. */
  function snapPoints(model) {
    const m = norm(model), out = [];
    for (const e of m.eq) out.push({ p: e.p, kind: EQ[e.type].label.toLowerCase() });
    for (const pp of m.pipes) for (const q of pp.pts) out.push({ p: q, kind: "tubo" });
    return out;
  }
  /** Ponto mais perto sobre um tubo (para começar um ramal no meio do tubo). */
  function nearPipe(model, p, tol) {
    const m = norm(model);
    let best = null, bd = tol;
    for (const pp of m.pipes) for (let k = 1; k < pp.pts.length; k++) {
      const pr = projOnSeg(p, pp.pts[k - 1], pp.pts[k]), d = dist(p, pr.p);
      if (d < bd) { bd = d; best = { p: pr.p, pipe: pp, seg: k }; }
    }
    return best;
  }
  /**
   * Divide um tubo no ponto p (trazido para cima do tubo): viram dois trechos iguais, um até o ponto e outro dali em diante,
   * para poder trocar a bitola de uma parte. Num canto, divide no canto. Devolve [id de antes, id de depois]; null se o ponto
   * cai na ponta do tubo (não há o que dividir) ou se é o trajeto de um banheiro.
   */
  function splitPipe(model, id, p, tol) {
    const k = model.pipes.findIndex((x) => x.id === id), pp = model.pipes[k];
    if (!pp || pp.role === "ban" || !Array.isArray(pp.pts) || pp.pts.length < 2) return null;
    tol = tol || 1.5;
    let best = null, bd = Infinity;
    for (let s = 1; s < pp.pts.length; s++) { const pr = projOnSeg(p, pp.pts[s - 1], pp.pts[s]), d = dist(p, pr.p); if (d < bd) { bd = d; best = { s, p: pr.p }; } }
    const x = best.p, n = pp.pts.length;
    if (dist(x, pp.pts[0]) < tol || dist(x, pp.pts[n - 1]) < tol) return null;
    const vi = pp.pts.findIndex((q, i) => i > 0 && i < n - 1 && dist(q, x) < tol);
    const a = vi > 0 ? pp.pts.slice(0, vi + 1) : pp.pts.slice(0, best.s).concat([x]), b = vi > 0 ? pp.pts.slice(vi) : [x].concat(pp.pts.slice(best.s));
    const first = Object.assign({}, pp, { pts: a.map((q) => [q[0], q[1]]) }), second = Object.assign({}, pp, { id: newId(), pts: b.map((q) => [q[0], q[1]]) });
    model.pipes.splice(k, 1, first, second);
    return [first.id, second.id];
  }
  function removeItem(model, kind, id) {
    if (kind === "eq") model.eq = model.eq.filter((e) => e.id !== id);
    else model.pipes = model.pipes.filter((p) => p.id !== id);
  }

  // ------------------------------------------------------------------ rede: do boiler até cada ponto de uso

  /**
   * Liga tubos e equipamentos e acha, para cada ponto de uso, o caminho desde o boiler/aquecedor.
   * Devolve { issues, source, pump, ring, points: [{ eq, ok, issue, pieces: [{ a, b, L, mat, d, ins, ring }], L, V, Vdead }] }.
   */
  function analyze(model) {
    const m0 = norm(model), issues = [], TOL = 1.2;
    // O trajeto de um banheiro (registro → ducha) é da segunda simulação e fica fora da rede de água quente. A exceção: quando a
    // ida foi desenhada só até o registro e a ducha está ligada apenas pelo trajeto, ele vale como o trecho final da ida, para a
    // primeira simulação (a chegada da água quente do aquecedor até a ducha) continuar existindo com esse desenho.
    const idaReal = m0.pipes.filter((p) => p.role === "ida");
    const onIda = (e) => { const R = eqRadius(m0, e) + 2; return idaReal.some((pp) => pp.pts.some((q, k) => dist(q, e.p) < R || (k > 0 && distToSeg(e.p, pp.pts[k - 1], q) < R))); };
    const netPipes = [];
    for (const p of m0.pipes) {
      if (p.role !== "ban") { netPipes.push(p); continue; }
      const a = banStart(m0, p), du = banDucha(m0, a === p.pts[0] ? p.pts[p.pts.length - 1] : p.pts[0]);
      if (du && !onIda(du)) netPipes.push(Object.assign({}, p, { role: "ida", ban: true }));
    }
    const m = Object.assign({}, m0, { pipes: netPipes });
    const res = { issues, source: null, pump: null, ring: false, ringNote: "", points: [], m };
    const srcs = m.eq.filter((e) => EQ[e.type].cat === "src"), uses = m.eq.filter((e) => EQ[e.type].cat === "use"), pumps = m.eq.filter((e) => e.type === "bomba");
    const ida = m.pipes.filter((p) => p.role === "ida" && !p.ban), ret = m.pipes.filter((p) => p.role === "ret");
    if (!m.mpp) issues.push("Escolha a escala da folha.");
    if (!srcs.length) issues.push("Ponha o boiler ou o aquecedor (Equipamentos).");
    if (!uses.length) issues.push("Ponha a ducha ou outro ponto de uso (Equipamentos).");
    if (!ida.length) issues.push("Desenhe o tubo de água quente (ida), do boiler até a ducha.");
    // segmentos e pontos de corte (pontas de tubo sobre outro tubo, equipamentos sobre o meio de um tubo)
    const JOIN = 4;             // a ponta do retorno liga na ida até esta distância (pt)
    const segs = [];
    for (const pp of m.pipes) for (let k = 1; k < pp.pts.length; k++) if (dist(pp.pts[k], pp.pts[k - 1]) > 0.05) segs.push({ pipe: pp, role: pp.role, a: pp.pts[k - 1], b: pp.pts[k], cuts: [] });
    const cutAt = (pt, tol, role) => { for (const s of segs) { if (role && s.role !== role) continue; const pr = projOnSeg(pt, s.a, s.b), L = dist(s.a, s.b); if (dist(pt, pr.p) <= tol && pr.t * L > TOL && (1 - pr.t) * L > TOL) s.cuts.push(pr.t); } };
    for (const pp of m.pipes) for (const q of [pp.pts[0], pp.pts[pp.pts.length - 1]]) { cutAt(q, TOL); if (pp.role === "ret") cutAt(q, JOIN, "ida"); }
    // onde cada equipamento liga: fonte e pontos de uso na ida; a bomba no retorno (ou, se não houver, na ida)
    const ROLES = { src: ["ida"], use: ["ida"], pump: ["ret", "ida"] };
    const attach = new Map();   // eq.id -> ponto onde liga
    for (const e of m.eq) {
      const R = eqRadius(m, e) + 2;
      let best = null;
      for (const role of ROLES[EQ[e.type].cat]) {
        let bd = R;
        for (const pp of m.pipes) if (pp.role === role) for (const q of pp.pts) { const d = dist(q, e.p); if (d < bd) { bd = d; best = q; } }
        if (!best) {
          for (const s of segs) if (s.role === role) { const pr = projOnSeg(e.p, s.a, s.b), d = dist(e.p, pr.p); if (d < bd) { bd = d; best = pr.p; } }
          if (best) cutAt(best, 0.01, role);
        }
        if (best) break;
      }
      if (best) attach.set(e.id, best);
    }
    // nós e trechos
    const nodes = [];
    const nodeAt = (p) => { for (const n of nodes) if (dist(n.p, p) <= TOL) return n.i; nodes.push({ p: [p[0], p[1]], i: nodes.length, adj: [] }); return nodes.length - 1; };
    const edges = [];
    for (const s of segs) {
      const ts = [0].concat(s.cuts.sort((x, y) => x - y), [1]);
      for (let k = 1; k < ts.length; k++) {
        if (ts[k] - ts[k - 1] < 1e-6) continue;
        const a = add(s.a, mul(sub(s.b, s.a), ts[k - 1])), b = add(s.a, mul(sub(s.b, s.a), ts[k]));
        const u = nodeAt(a), v = nodeAt(b);
        if (u === v) continue;
        const ed = { i: edges.length, u, v, a, b, L: dist(a, b) * (m.mpp || 0), pipe: s.pipe, role: s.pipe.role };
        edges.push(ed); nodes[u].adj.push(ed); nodes[v].adj.push(ed);
      }
    }
    const nodeOf = (e) => { const p = attach.get(e.id); if (!p) return -1; for (const n of nodes) if (dist(n.p, p) <= TOL) return n.i; return -1; };
    const dijkstra = (from, role) => {
      const D = new Float64Array(nodes.length).fill(Infinity), prev = new Array(nodes.length).fill(null), done = new Uint8Array(nodes.length);
      if (from < 0) return { D, prev };
      D[from] = 0;
      for (;;) {
        let u = -1, best = Infinity;
        for (let k = 0; k < nodes.length; k++) if (!done[k] && D[k] < best) { best = D[k]; u = k; }
        if (u < 0) break;
        done[u] = 1;
        for (const ed of nodes[u].adj) {
          if (role && ed.role !== role) continue;
          const v = ed.u === u ? ed.v : ed.u, nd = D[u] + (ed.L || dist(ed.a, ed.b));
          if (nd < D[v] - 1e-12) { D[v] = nd; prev[v] = ed; }
        }
      }
      return { D, prev };
    };
    const pathTo = (dj, from, to) => {
      if (to < 0 || !isFinite(dj.D[to])) return null;
      const list = [];
      let cur = to;
      while (cur !== from) { const ed = dj.prev[cur]; if (!ed) return null; const prv = ed.u === cur ? ed.v : ed.u; list.push({ ed, from: prv, to: cur }); cur = prv; }
      return list.reverse();
    };
    // fonte: boiler (de preferência) ligado à rede de ida
    const srcOrder = srcs.slice().sort((x, y) => (x.type === "aquecedor") - (y.type === "aquecedor"));
    let src = null, srcNode = -1, dj = null, bestReach = -1;
    for (const s of srcOrder) {
      const n = nodeOf(s);
      if (n < 0 || !nodes[n].adj.some((ed) => ed.role === "ida")) continue;
      const d = dijkstra(n, "ida");
      const reach = uses.filter((u) => { const un = nodeOf(u); return un >= 0 && isFinite(d.D[un]); }).length;
      if (reach > bestReach) { src = s; srcNode = n; dj = d; bestReach = reach; }
    }
    if (srcs.length && ida.length && !src) issues.push("Ligue o tubo de ida ao " + EQ[srcOrder[0].type].label.toLowerCase() + " (comece o tubo em cima dele).");
    res.source = src;
    res.boiler = srcs.find((s) => s.type !== "aquecedor") || null;
    // retorno: sai da ida (num nó R) e volta para o boiler/aquecedor; a bomba faz a água andar
    const ringEdges = new Set(), retLive = new Set();
    let short = null;
    const hasIda = (n) => n.adj.some((ed) => ed.role === "ida");
    if (src && ret.length) {
      const nearSrc = (p) => srcs.some((s) => dist(p, s.p) <= eqRadius(m, s) + 4) || dist(p, nodes[srcNode].p) <= JOIN;
      const joinIda = (n) => {
        if (hasIda(n)) return n.i;
        let best = -1, bd = JOIN;
        for (const q of nodes) if (hasIda(q)) { const d = dist(q.p, n.p); if (d <= bd) { bd = d; best = q.i; } }
        if (best >= 0) return best;
        for (const u of uses) { const un = nodeOf(u); if (un >= 0 && dist(n.p, u.p) <= eqRadius(m, u) + 2) return un; }
        return -1;
      };
      const comp = new Set(), stack = [];
      for (const n of nodes) if (n.adj.some((ed) => ed.role === "ret") && nearSrc(n.p)) { comp.add(n.i); stack.push(n.i); }
      while (stack.length) {
        const u = stack.pop();
        for (const ed of nodes[u].adj) if (ed.role === "ret") { const v = ed.u === u ? ed.v : ed.u; if (!comp.has(v)) { comp.add(v); stack.push(v); } }
      }
      if (!comp.size) { issues.push("O retorno precisa voltar até o " + EQ[src.type].label.toLowerCase() + ": termine o tubo de retorno em cima dele."); res.ringNote = "retorno solto"; }
      else {
        // distância de cada nó do retorno até o boiler/aquecedor, andando só pelo retorno
        const Dr = new Float64Array(nodes.length).fill(Infinity), pr = new Array(nodes.length).fill(null), dn = new Uint8Array(nodes.length);
        for (const k of comp) if (nearSrc(nodes[k].p)) Dr[k] = 0;
        for (;;) {
          let u = -1, best = Infinity;
          for (const k of comp) if (!dn[k] && Dr[k] < best) { best = Dr[k]; u = k; }
          if (u < 0) break;
          dn[u] = 1;
          for (const ed of nodes[u].adj) { if (ed.role !== "ret") continue; const v = ed.u === u ? ed.v : ed.u, nd = Dr[u] + (ed.L || dist(ed.a, ed.b)); if (nd < Dr[v] - 1e-12) { Dr[v] = nd; pr[v] = ed; } }
        }
        // Interligações de verdade entre o retorno e a ida: um nó em comum, ou a PONTA de um tubo de retorno encostada na ida ou num
        // ponto de uso. Um vértice do meio do retorno que só passa perto da ida não é ligação (é comum desenhar o retorno ao lado da ida).
        const retEnd = (n) => ret.some((pp) => dist(pp.pts[0], n.p) <= TOL || dist(pp.pts[pp.pts.length - 1], n.p) <= TOL);
        const byIda = new Map();
        const collect = (strict) => {
          for (const k of comp) {
            const n = nodes[k];
            if (nearSrc(n.p)) continue;
            const j = strict ? (hasIda(n) ? n.i : retEnd(n) ? joinIda(n) : -1) : joinIda(n);
            if (j < 0 || j === srcNode || !isFinite(dj.D[j])) continue;
            const loop = dj.D[j] + Dr[k], cur = byIda.get(j);
            if (!cur || loop < cur.loop) byIda.set(j, { j, k, loop });
          }
        };
        collect(true);
        const strict = byIda.size > 0;
        if (!strict) collect(false);    // desenho antigo, ligado só por um vértice perto da ida: vale como antes
        const joins = [...byIda.values()].sort((x, y) => x.loop - y.loop);
        if (!joins.length) { issues.push("O retorno precisa sair do tubo de ida: comece o retorno em cima da ducha (ou do último ponto de uso)."); res.ringNote = "retorno solto"; }
        else if (strict && joins.length > 1) {
          // Mais de uma ligação entre a ida e o retorno: a água volta pela ligação mais perto do aquecimento (o caminho de ida e volta
          // mais curto) e o que fica depois dela, na ida e no retorno, não circula. É um erro de instalação, que a apresentação mostra.
          const first = joins[0], pth = pathTo(dj, srcNode, first.j);
          if (pth) for (const st of pth) ringEdges.add(st.ed.i);
          for (let cur = first.k; pr[cur]; ) { const ed = pr[cur]; retLive.add(ed.i); cur = ed.u === cur ? ed.v : ed.u; }
          // o pedacinho do retorno já em cima do boiler/aquecedor faz parte da volta
          for (const ed of edges) if (ed.role === "ret" && comp.has(ed.u) && comp.has(ed.v) && nearSrc(nodes[ed.u].p) && nearSrc(nodes[ed.v].p)) retLive.add(ed.i);
          short = { count: joins.length, p: nodes[first.j].p.slice(), others: joins.slice(1).map((x) => nodes[x.j].p.slice()) };
        } else {
          for (const x of joins) { const pth = pathTo(dj, srcNode, x.j); if (pth) for (const st of pth) ringEdges.add(st.ed.i); }
          for (const ed of edges) if (ed.role === "ret" && comp.has(ed.u) && comp.has(ed.v)) retLive.add(ed.i);
        }
      }
      const onLoop = (pu) => { const n = nodeOf(pu); return n >= 0 && (comp.has(n) || nodes[n].adj.some((ed) => ringEdges.has(ed.i))); };
      res.pump = pumps.find(onLoop) || pumps[0] || null;
      if (ringEdges.size && !pumps.length) { issues.push("Falta a bomba de circulação: ponha a bomba em cima do tubo de retorno."); res.ringNote = "sem bomba"; }
      res.ring = ringEdges.size > 0 && pumps.length > 0;
      if (res.ring && short) {
        res.short = short;
        issues.push("Retorno ligado à ida em " + short.count + " pontos: a circulação volta pela ligação mais perto do " + EQ[src.type].label.toLowerCase() + " e o que fica depois dela, na ida e no retorno, não circula e esfria.");
      }
    } else if (pumps.length && src && !ret.length) {
      issues.push("Tem bomba de circulação, mas falta o tubo de retorno: desenhe o retorno (Tubos › Retorno) da ducha até o " + EQ[src.type].label.toLowerCase() + ".");
      res.pump = pumps[0];
    }
    // tubos de ida fechando um anel: provavelmente o retorno foi desenhado como ida
    if (!res.ring) {
      // o que encosta no boiler/aquecedor conta como um nó só
      const rep = (k) => { const n = nodes[k]; for (const sq of srcs) if (dist(n.p, sq.p) <= eqRadius(m, sq) + 4) return "s" + sq.id; return k; };
      const idaEdges = edges.filter((ed) => ed.role === "ida" && !ed.pipe.ban), seen = new Set(), adj = new Map();
      for (const ed of idaEdges) { const u = rep(ed.u), v = rep(ed.v); if (u === v) continue; if (!adj.has(u)) adj.set(u, []); if (!adj.has(v)) adj.set(v, []); adj.get(u).push([v, ed.i]); adj.get(v).push([u, ed.i]); }
      for (const k0 of adj.keys()) {
        if (seen.has(k0)) continue;
        let nN = 0;
        const st = [k0], es = new Set();
        seen.add(k0);
        while (st.length) { const u = st.pop(); nN++; for (const [v, ei] of adj.get(u)) { es.add(ei); if (!seen.has(v)) { seen.add(v); st.push(v); } } }
        if (es.size >= nN) { issues.push("Os tubos de ida fecham um anel. Se um deles é o retorno, escolha-o em Editar e troque para Retorno."); break; }
      }
    }
    // cada ponto de uso
    for (const u of uses) {
      const pt = { eq: u, ok: false, issue: "", pieces: [], L: 0, V: 0, Vdead: 0 };
      const un = nodeOf(u);
      if (!src) pt.issue = "sem boiler/aquecedor ligado";
      else if (un < 0) pt.issue = eqName(u) + " longe dos tubos (ponha em cima da ponta do tubo)";
      else {
        const pth = pathTo(dj, srcNode, un);
        if (!pth) pt.issue = eqName(u) + " não está ligada ao " + EQ[src.type].label.toLowerCase() + " pelo tubo de ida";
        else {
          pt.ok = true;
          for (const st of pth) {
            const a = nodes[st.from].p, b = nodes[st.to].p, pp = st.ed.pipe, L = dist(a, b) * m.mpp;
            const pc = { a, b, L, mat: pp.mat, d: pp.d, ins: !!pp.ins, ring: res.ring && ringEdges.has(st.ed.i), pipe: pp.id, ed: st.ed.i };
            pt.pieces.push(pc);
            const di = dims(pp.mat, pp.d).di / 1000, vol = Math.PI * di * di / 4 * L * 1000;
            pt.L += L; pt.V += vol; if (!pc.ring) pt.Vdead += vol;
          }
          // trecho morto: depois do último pedaço do anel
          let lastRing = -1;
          pt.pieces.forEach((pc, k) => { if (pc.ring) lastRing = k; });
          pt.pieces.forEach((pc, k) => { if (k < lastRing) pc.ring = true; });
          pt.Vdead = pt.pieces.reduce((acc, pc) => acc + (pc.ring ? 0 : Math.PI * Math.pow(dims(pc.mat, pc.d).di / 1000, 2) / 4 * pc.L * 1000), 0);
        }
      }
      res.points.push(pt);
    }
    res.ringPipes = new Set(edges.filter((ed) => ringEdges.has(ed.i)).map((ed) => ed.pipe.id));
    res.edges = edges;
    res.ringEdgeSet = ringEdges;
    res.retLiveSet = res.ring ? retLive : new Set();
    return res;
  }

  // ------------------------------------------------------------------ física

  const RHOC_W = 4.15e6;               // J/(m³·K), água a ~45 °C
  const K_W = 0.64, NU_W = 0.6e-6, PR_W = 3.5;
  const H_STILL = 60, H_OUT = 10;      // W/(m²·K): água parada dentro · ar parado fora (convecção + radiação)
  const INS = { e: 0.010, k: 0.036 };  // isolamento: espuma elastomérica de 10 mm
  const T_MIX = 40;                    // temperatura do banho (rendimento do boiler)

  /** Propriedades por metro de tubo. */
  function pieceTherm(pc) {
    const dm = dims(pc.mat, pc.d), M = MATS[pc.mat] || MATS.cpvc, di = dm.di / 1000, de = dm.de / 1000;
    const Aw = Math.PI * di * di / 4, Am = Math.PI * (de * de - di * di) / 4, dmid = Math.sqrt(di * de);
    const Rw1 = Math.log(dmid / di) / (2 * Math.PI * M.k);
    let Rout = Math.log(de / dmid) / (2 * Math.PI * M.k), dext = de;
    if (pc.ins) { const d2 = de + 2 * INS.e; Rout += Math.log(d2 / de) / (2 * Math.PI * INS.k); dext = d2; }
    Rout += 1 / (H_OUT * Math.PI * dext);
    return { di, de, Aw, Cw: RHOC_W * Aw, Cm: M.rho * M.c * Am, Rw1, Rout };
  }
  function hIn(v, di) {
    if (!(v > 0)) return H_STILL;
    const Re = v * di / NU_W, Nu = Re > 2300 ? 0.023 * Math.pow(Re, 0.8) * Math.pow(PR_W, 0.3) : 4.36;
    return Math.max(H_STILL, Nu * K_W / di);
  }
  /** Constante de tempo do esfriamento do tubo parado (s). */
  function coolTau(pc) { const t = pieceTherm(pc); return (t.Cw + t.Cm) * (1 / (H_STILL * Math.PI * t.di) + t.Rw1 + t.Rout); }

  /** Perda de carga (mca), Fair-Whipple-Hsiao para plástico, +30% das conexões. q em L/s. */
  function headLoss(pieces, q) {
    let h = 0;
    for (const pc of pieces) h += 8.695e5 * Math.pow(q, 1.75) / Math.pow(dims(pc.mat, pc.d).di, 4.75) * pc.L;
    return h * 1.3;
  }
  /** Vazão (L/s) com a pressão P (mca): a ducha dá q0 (L/min) a pRef; a vazão cresce com a raiz da pressão que sobra. */
  function solveFlow(pieces, q0, pRef, P) {
    if (!(P > 0) || !(q0 > 0) || !(pRef > 0)) return { q: 0, hf: 0, pd: 0 };
    const K = q0 / 60 / Math.sqrt(pRef);
    let lo = 0, hi = K * Math.sqrt(P);
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2, f = K * Math.sqrt(Math.max(0, P - headLoss(pieces, mid))) - mid; if (f > 0) lo = mid; else hi = mid; }
    const q = (lo + hi) / 2, hf = headLoss(pieces, q);
    return { q, hf, pd: P - hf };
  }

  /**
   * Água do caminho dividida em fatias de volume igual. Cada passo de escoamento empurra a água uma fatia;
   * em cada fatia, a água troca calor com a parede e a parede com o ar.
   */
  function makeSlots(pieces) {
    const th = pieces.map(pieceTherm);
    let V = 0;
    th.forEach((t, k) => { V += t.Aw * pieces[k].L; });
    const N = V > 0 ? clamp(Math.round(V * 1000 / 0.008), 40, 480) : 0, dV = N ? V / N : 0;
    const S = { N, V, dV, Cm: new Float64Array(N), Gout: new Float64Array(N), parts: [], ring: new Uint8Array(N), geo: [] };
    let k = 0, acc = 0, ringLen = new Float64Array(N), lenTot = new Float64Array(N);
    for (let s = 0; s < N; s++) { S.parts.push([]); S.geo.push([]); }
    for (let j = 0; j < pieces.length && N; j++) {
      const pc = pieces[j], t = th[j], Vp = t.Aw * pc.L;
      let used = 0;
      while (used < Vp - 1e-15 && k < N) {
        const room = dV - acc, take = Math.min(room, Vp - used), len = take / t.Aw;
        S.Cm[k] += t.Cm * len; S.Gout[k] += len / t.Rout;
        S.parts[k].push({ len, di: t.di, Aw: t.Aw, Rw1: t.Rw1 });
        const f0 = used / Vp, f1 = (used + take) / Vp;
        S.geo[k].push([add(pc.a, mul(sub(pc.b, pc.a), f0)), add(pc.a, mul(sub(pc.b, pc.a), f1)), pc.d, pc.mat]);
        if (pc.ring) ringLen[k] += len;
        lenTot[k] += len;
        used += take; acc += take;
        if (acc >= dV - 1e-15) { acc = 0; k++; }
      }
    }
    for (let s = 0; s < N; s++) S.ring[s] = ringLen[s] > lenTot[s] * 0.5 ? 1 : 0;
    return S;
  }
  /** Condutância água → parede (W/K) de cada fatia, para a vazão q (L/s; 0 = parada). */
  function ginFor(S, q) {
    const G = new Float64Array(S.N);
    for (let s = 0; s < S.N; s++) for (const p of S.parts[s]) { const v = q > 0 ? q / 1000 / p.Aw : 0; G[s] += p.len / (1 / (hIn(v, p.di) * Math.PI * p.di) + p.Rw1); }
    return G;
  }

  /**
   * Simulação de um ponto de uso num cenário.
   * scen: { circ: com circulação, press: com pressurização }
   */
  function makeSim(model, an, pointIdx, scen) {
    const m = norm(model), par = m.par, pt = an.points[pointIdx];
    if (!pt || !pt.ok) return null;
    const src = an.source, Tsrc = +src.t || 50, Ta = +par.tAmb;
    const circ = !!(scen.circ && an.ring), P = scen.press ? +par.pPress : (+par.floors) * (+par.mcaFloor);
    const flow = solveFlow(pt.pieces, +pt.eq.q, +par.pRef, P);
    const S = makeSlots(pt.pieces), N = S.N;
    const tOn = an.pump ? +an.pump.tOn : 40, Tring = (Tsrc + Math.min(tOn, Tsrc)) / 2;
    const Cw = RHOC_W * S.dV, gStill = ginFor(S, 0), gFlow = ginFor(S, flow.q);
    const sim = {
      N, S, flow, P, circ, Tsrc, Ta, Tring, tHotLimit: +par.tHot, heaterDelay: src.type === "aquecedor" && !circ ? +src.delay || 0 : 0,
      Tw: new Float64Array(N), Tm: new Float64Array(N), t: 0, out: Ta, wasted: 0, dt: flow.q > 0 ? S.dV * 1000 / flow.q : Infinity, acc: 0, hours: 0,
      /** Tubo cheio de água quente (logo depois de um banho) e parado por `hours` horas. */
      reset(hours) {
        this.Tw.fill(Tsrc); this.Tm.fill(Tsrc); this.t = 0; this.wasted = 0; this.acc = 0; this.out = Ta; this.hours = hours;
        this.cool((hours || 0) * 3600);
        this.out = N ? this.Tw[N - 1] : Ta;
        return this;
      },
      cool(sec) {
        const dt = 30;
        let left = sec;
        if (circ) for (let s = 0; s < N; s++) if (S.ring[s]) { this.Tw[s] = Tring; this.Tm[s] = Tring; }
        while (left > 1e-9) {
          const h = Math.min(dt, left);
          for (let s = 0; s < N; s++) {
            if (circ && S.ring[s]) continue;
            exchange(this.Tw, this.Tm, s, Cw, S.Cm[s], gStill[s], S.Gout[s], Ta, h);
          }
          left -= h;
        }
      },
      /** Um passo do chuveiro aberto: a água anda uma fatia. */
      step() {
        if (!(this.dt < Infinity)) return false;
        const Tin = this.t < this.heaterDelay ? Ta : Tsrc;
        this.out = this.Tw[N - 1];
        for (let s = N - 1; s > 0; s--) this.Tw[s] = this.Tw[s - 1];
        this.Tw[0] = Tin;
        for (let s = 0; s < N; s++) exchange(this.Tw, this.Tm, s, Cw, S.Cm[s], gFlow[s], S.Gout[s], Ta, this.dt);
        this.t += this.dt; this.wasted += S.dV * 1000;
        return true;
      },
      advance(sec) {
        if (!(this.dt < Infinity)) { this.t += sec; return; }
        this.acc += sec;
        while (this.acc >= this.dt) { this.acc -= this.dt; this.step(); }
      },
      /** Tempo até sair água quente (s) e água jogada fora (L), a partir do estado atual. */
      timeToHot(maxSec) {
        if (!(this.dt < Infinity)) return { t: null, wasted: 0 };
        const c = { Tw: Float64Array.from(this.Tw), Tm: Float64Array.from(this.Tm), t: this.t, wasted: this.wasted, out: this.out };
        const lim = this.tHotLimit, max = maxSec || 600;
        let tHot = null;
        if (this.out >= lim && this.t === 0 && N && this.Tw[N - 1] >= lim) tHot = 0;
        while (tHot == null && this.t < max) {
          const prevOut = this.out, prevT = this.t;
          this.step();
          if (this.out >= lim) { const f = this.out > prevOut ? (lim - prevOut) / (this.out - prevOut) : 1; tHot = prevT + clamp(f, 0, 1) * this.dt; }
        }
        const r = { t: tHot, wasted: tHot == null ? null : tHot * flow.q };
        Object.assign(this, { Tw: c.Tw, Tm: c.Tm, t: c.t, wasted: c.wasted, out: c.out });
        return r;
      },
    };
    return sim;
  }
  /**
   * Memória da temperatura da rede inteira, para a apresentação: cada trecho de ida guarda a água e a parede
   * em amostras de ~2 cm. A simulação de um ponto de uso começa do que está nos tubos (load) e devolve o
   * resultado (store): trocar de ducha não tira a água quente que ficou no tronco ou no ramal de outra ducha;
   * só esfriar (cool) ou recomeçar com o tubo parado (reset) muda a água dos tubos fora do caminho.
   */
  function makeField(model, an) {
    const m = norm(model), Ta = +m.par.tAmb, Tsrc = an.source ? +an.source.t || 50 : 50;
    const E = [], byEdge = new Map(), ringSet = an.ringEdgeSet || new Set();
    for (const ed of an.edges || []) {
      if (ed.role !== "ida") continue;
      const pp = ed.pipe, t = pieceTherm({ mat: pp.mat, d: pp.d, ins: !!pp.ins }), K = clamp(Math.round((ed.L || 0) / 0.02), 2, 600);
      const e = { i: ed.i, a: ed.a, b: ed.b, d: pp.d, mat: pp.mat, K, Tw: new Float64Array(K).fill(Ta), Tm: new Float64Array(K).fill(Ta),
        Cw: t.Cw, Cm: t.Cm, Gi: 1 / (1 / (H_STILL * Math.PI * t.di) + t.Rw1), Go: 1 / t.Rout, ring: ringSet.has(ed.i) };
      E.push(e); byEdge.set(ed.i, e);
    }
    // Retorno, trecho a trecho, com uma temperatura só em cada um (nele a água ou circula inteira ou fica parada): "live" é o trecho
    // por onde a circulação volta; os outros (retorno solto, ou depois da ligação mais perto quando há mais de uma) ficam parados.
    const Rt = [], liveSet = an.retLiveSet || new Set();
    for (const ed of an.edges || []) {
      if (ed.role !== "ret") continue;
      const pp = ed.pipe, t = pieceTherm({ mat: pp.mat, d: pp.d, ins: !!pp.ins });
      Rt.push({ i: ed.i, a: ed.a, b: ed.b, d: pp.d, mat: pp.mat, pipe: pp.id, Tw: Ta, Tm: Ta,
        Cw: t.Cw, Cm: t.Cm, Gi: 1 / (1 / (H_STILL * Math.PI * t.di) + t.Rw1), Go: 1 / t.Rout, live: liveSet.has(ed.i) });
    }
    const coolPair = (e, Tw, Tm, sec) => {
      const w = [Tw], mm = [Tm];
      for (let left = sec; left > 1e-9; left -= 30) exchange(w, mm, 0, e.Cw, e.Cm, e.Gi, e.Go, Ta, Math.min(30, left));
      return [w[0], mm[0]];
    };
    const F = {
      edges: E, byEdge, Ta, Tsrc, ret: Rt,
      /** Rede toda parada há `hours` horas depois de um banho. */
      reset(hours) {
        const memo = new Map();
        for (const e of E) {
          const key = e.mat + e.d + ":" + e.Cw + ":" + e.Go;
          if (!memo.has(key)) memo.set(key, coolPair(e, Tsrc, Tsrc, (hours || 0) * 3600));
          const [w, mm] = memo.get(key);
          e.Tw.fill(w); e.Tm.fill(mm);
        }
        for (const e of Rt) {
          const key = e.mat + e.d + ":" + e.Cw + ":" + e.Go;
          if (!memo.has(key)) memo.set(key, coolPair(e, Tsrc, Tsrc, (hours || 0) * 3600));
          const [w, mm] = memo.get(key);
          e.Tw = w; e.Tm = mm;
        }
        return F;
      },
      /** Com circulação: o anel fica na temperatura da bomba. */
      hold(Tring) {
        for (const e of E) if (e.ring) { e.Tw.fill(Tring); e.Tm.fill(Tring); }
        for (const e of Rt) if (e.live) { e.Tw = Tring; e.Tm = Tring; }
      },
      /** Água parada esfriando por `sec` segundos (o anel não esfria com a circulação ligada). */
      cool(sec, circ) {
        for (const e of E) {
          if (circ && e.ring) continue;
          for (let k = 0; k < e.K; k++) { const r = coolPair(e, e.Tw[k], e.Tm[k], sec); e.Tw[k] = r[0]; e.Tm[k] = r[1]; }
        }
        for (const e of Rt) {
          if (circ && e.live) continue;
          const r = coolPair(e, e.Tw, e.Tm, sec); e.Tw = r[0]; e.Tm = r[1];
        }
      },
      /** Liga a simulação de um ponto de uso às amostras dos trechos do caminho dele. */
      link(sim, pt) {
        const pcs = pt.pieces, N = sim.N, dV = sim.S.dV, Vc = [0];
        const info = pcs.map((pc) => { const e = byEdge.get(pc.ed); return { e, dir: !e || dist(pc.a, e.a) <= dist(pc.a, e.b), Vp: pieceTherm(pc).Aw * pc.L }; });
        info.forEach((x, j) => Vc.push(Vc[j] + x.Vp));
        const slotK = new Array(N), back = [];
        let j = 0;
        for (let s = 0; s < N; s++) {
          const v = (s + 0.5) * dV;
          while (j < info.length - 1 && Vc[j + 1] <= v) j++;
          const x = info[j];
          if (!x || !x.e || !(x.Vp > 0)) { slotK[s] = null; continue; }
          const f = clamp((v - Vc[j]) / x.Vp, 0, 1), t = x.dir ? f : 1 - f;
          slotK[s] = [x.e, clamp(Math.floor(t * x.e.K), 0, x.e.K - 1)];
        }
        info.forEach((x, jj) => {
          if (!x.e || !(dV > 0)) return;
          for (let k = 0; k < x.e.K; k++) {
            const t = (k + 0.5) / x.e.K, f = x.dir ? t : 1 - t;
            back.push([x.e, k, clamp(Math.floor((Vc[jj] + f * x.Vp) / dV), 0, N - 1)]);
          }
        });
        sim.fieldLink = { slotK, back };
        return sim;
      },
      /** A água dos tubos entra na simulação (chuveiro fechado, cronômetro zerado). */
      load(sim) {
        const L = sim.fieldLink;
        for (let s = 0; s < sim.N; s++) { const q = L.slotK[s]; if (q) { sim.Tw[s] = q[0].Tw[q[1]]; sim.Tm[s] = q[0].Tm[q[1]]; } }
        Object.assign(sim, { t: 0, wasted: 0, acc: 0 });
        if (sim.circ) sim.cool(0);
        sim.out = sim.N ? sim.Tw[sim.N - 1] : Ta;
        return sim;
      },
      /** O que a simulação fez volta para os tubos do caminho. */
      store(sim) {
        for (const [e, k, s] of sim.fieldLink.back) { e.Tw[k] = sim.Tw[s]; e.Tm[k] = sim.Tm[s]; }
      },
    };
    return F;
  }

  /** Troca de calor numa fatia durante dt (implícito: estável com qualquer passo). */
  function exchange(Tw, Tm, s, Cw, Cm, Gi, Go, Ta, dt) {
    const a11 = Cw + Gi * dt, a12 = -Gi * dt, a21 = -Gi * dt, a22 = Cm + Gi * dt + Go * dt;
    const b1 = Cw * Tw[s], b2 = Cm * Tm[s] + Go * dt * Ta, det = a11 * a22 - a12 * a21;
    Tw[s] = (b1 * a22 - a12 * b2) / det;
    Tm[s] = (a11 * b2 - a21 * b1) / det;
  }

  /** Temperatura de um tubo parado há `hours` (fora do caminho simulado). */
  function standingTemp(pipe, Tsrc, Ta, hours) {
    const tau = coolTau({ mat: pipe.mat, d: pipe.d, ins: pipe.ins });
    return Ta + (Tsrc - Ta) * Math.exp(-(hours || 0) * 3600 / tau);
  }

  // ------------------------------------------------------------------ banheiro: dos registros até a ducha

  /**
   * Opções do banheiro (ficam no trajeto, tubo de role "ban", traçado na planta do registro até a ducha):
   * reg: "duplo" (registro de quente e de fria) | "unico" (um registro só, que mistura);
   * mix: "reg" (Y misturador perto dos registros) | "eqp" (solução Equiper: quente e fria seguem separadas e o Y fica perto da ducha);
   * duc: "parede" (alimentada por baixo: sai do misturador, anda na horizontal e sobe perto da ducha) |
   *      "teto" (dois joelhos de 45° subindo um pouco perto da ducha e um de 90° para baixo: não fica pingando);
   * alturas em metros: hMix misturador, hRun trecho horizontal, hDuc ducha de parede, hTeto forro.
   * q: vazão da ducha em L/min (0 = a da ducha ligada ao fim do trajeto, ou 12); tq: água quente nos registros (0 = a do boiler/aquecedor).
   */
  const DEF_BATH = { reg: "duplo", mix: "reg", duc: "parede", hMix: 0.9, hRun: 1.2, hDuc: 2.1, hTeto: 2.6, q: 0, tq: 0 };
  const VALVE_K = 3;        // registro todo aberto: 3× a passagem da ducha (quase não segura a água)
  function bathCfg(b) {
    const c = Object.assign({}, DEF_BATH, b || {});
    if (c.reg !== "unico") c.reg = "duplo";
    if (c.mix !== "eqp") c.mix = "reg";
    if (c.duc !== "teto") c.duc = "parede";
    const num = (v, d, a, z) => clamp(isFinite(+v) && +v > 0 ? +v : d, a, z);
    c.hMix = num(c.hMix, 0.9, 0.3, 1.6); c.hDuc = num(c.hDuc, 2.1, 1.7, 2.6); c.hRun = num(c.hRun, 1.2, 0.2, c.hDuc - 0.1); c.hTeto = num(c.hTeto, 2.6, 2.2, 4);
    c.q = +c.q > 0 ? clamp(+c.q, 1, 80) : 0; c.tq = +c.tq > 0 ? clamp(+c.tq, 30, 85) : 0;
    return c;
  }
  /** Ducha em cima deste ponto (a que o trajeto alimenta). */
  function banDucha(m, pt) {
    let best = null, bd = Infinity;
    for (const e of m.eq) if (e.type === "ducha") { const d = dist(e.p, pt); if (d <= eqRadius(m, e) + 4 && d < bd) { bd = d; best = e; } }
    return best;
  }
  /** Ponta do registro: a que não está em cima de uma ducha (o trajeto pode ter sido traçado ao contrário). */
  function banStart(m, p) { const a = p.pts[0], b = p.pts[p.pts.length - 1]; return banDucha(m, a) && !banDucha(m, b) ? b : a; }
  /** Dados de um banheiro: distância na planta, a ducha ligada, vazão, temperaturas. */
  function bathInfo(model, id) {
    const m = norm(model), p = m.pipes.find((x) => x.id === id && x.role === "ban");
    if (!p) return null;
    const a = banStart(m, p), duc = banDucha(m, a === p.pts[0] ? p.pts[p.pts.length - 1] : p.pts[0]);
    const srcs = m.eq.filter((e) => EQ[e.type].cat === "src").sort((x, y) => (x.type === "aquecedor") - (y.type === "aquecedor"));
    const cfg = p.bath;
    return { m, pipe: p, cfg, n: p.n, name: "Banheiro " + p.n, duc, D: pipeLen(m, p), par: m.par,
      q0: cfg.q || (duc ? +duc.q || 12 : 12), Th: cfg.tq || (srcs[0] ? +srcs[0].t || 50 : 50), Tc: +m.par.tAmb };
  }
  /**
   * Desenho do banheiro em vista (metros; x ao longo do trajeto, z = altura): chegadas de quente e de fria,
   * registros, os tubos separados até o Y (solução Equiper), o Y e o tubo com a água misturada até a ducha.
   */
  function bathGeom(cfg, D) {
    const c = bathCfg(cfg), teto = c.duc === "teto", uni = c.reg === "unico", eqp = !uni && c.mix === "eqp";
    D = Math.max(teto ? 1 : 0.4, +D || 0);
    const s = 0.18, o = 0.045, zc = c.hTeto + 0.1, zr = teto ? zc : c.hRun;
    const g = { cfg: c, D, teto, uni, eqp, valves: [], supply: [], branch: [], mixed: [], ceil: c.hTeto };
    if (uni) {
      g.valves.push({ k: "mono", p: [0, c.hMix] });
      g.supply.push({ k: "q", pts: [[-0.14, 0], [-0.14, c.hMix - 0.14], [0, c.hMix]] }, { k: "f", pts: [[0.14, 0], [0.14, c.hMix - 0.14], [0, c.hMix]] });
    } else {
      g.valves.push({ k: "q", p: [-s, c.hMix] }, { k: "f", p: [s, c.hMix] });
      g.supply.push({ k: "q", pts: [[-s, 0], [-s, c.hMix]] }, { k: "f", pts: [[s, 0], [s, c.hMix]] });
    }
    // chegada na ducha: de parede, sobe e sai o braço; de teto, 45° + 45° subindo e 90° para baixo
    const tail = teto ? [[D - 0.4, zc], [D - 0.3, zc + 0.1], [D, zc + 0.1], [D, c.hTeto - 0.08]] : [[D, c.hDuc], [D + 0.3, c.hDuc]];
    if (!eqp) {
      // entre os registros é um Y invertido, não um tê: as duas pernas sobem a 45° dos registros até o Y e dele sai o tubo com a mistura
      const rise = uni ? 0 : zr > c.hMix ? clamp(zr - c.hMix - 0.04, 0.06, s) : s * 0.7;
      g.y = [0, c.hMix + rise];
      if (!uni) g.branch.push({ k: "q", pts: [[-s, c.hMix], g.y] }, { k: "f", pts: [[s, c.hMix], g.y] });
      g.mixed = teto ? [g.y, [0, zc], ...tail] : [g.y, [0, zr], [D, zr], ...tail];
    } else if (teto) {
      const y = [D - 0.52, zc];
      g.branch.push({ k: "q", pts: [[-s, c.hMix], [-s, zc + o], [D - 0.6, zc + o], y] }, { k: "f", pts: [[s, c.hMix], [s, zc - o], [D - 0.6, zc - o], y] });
      g.y = y; g.mixed = [y, ...tail];
    } else {
      const hy = c.hDuc - 0.22, y = [D, hy];
      g.branch.push({ k: "q", pts: [[-s, c.hMix], [-s, zr + o], [D - o, zr + o], [D - o, hy - 0.07], y] }, { k: "f", pts: [[s, c.hMix], [s, zr - o], [D + o, zr - o], [D + o, hy - 0.07], y] });
      g.y = y; g.mixed = [y, ...tail];
    }
    g.head = teto ? { p: [D, c.hTeto - 0.08], dir: [0, -1], x: D } : { p: [D + 0.3, c.hDuc], dir: [0.22, -1], x: D + 0.5 };
    g.Lmix = polyLenPt(g.mixed);
    g.Lbranch = eqp ? polyLenPt(g.branch[0].pts) : 0;
    return g;
  }
  /**
   * Cor da água no banheiro. Não é realista: cada faixa de temperatura tem uma cor bem diferente, para a mudança aparecer no tubo.
   * Azul (fria) → turquesa → verde (confortável, 36 a 40 °C) → amarelo → laranja → vermelho (44 °C) → vinho (muito quente).
   */
  const BATH_STOPS = [[22, [0.12, 0.4, 0.84]], [30, [0.05, 0.68, 0.86]], [34, [0, 0.64, 0.56]], [37, [0.16, 0.68, 0.24]], [39, [0.55, 0.77, 0.12]],
    [41, [0.98, 0.8, 0.05]], [43, [0.96, 0.45, 0.04]], [45, [0.88, 0.14, 0.12]], [56, [0.52, 0.05, 0.12]]];
  function bathColor(T) {
    const st = BATH_STOPS;
    if (!(T > st[0][0])) return st[0][1];
    for (let k = 1; k < st.length; k++) if (T <= st[k][0]) { const f = (T - st[k - 1][0]) / (st[k][0] - st[k - 1][0]), a = st[k - 1][1], b = st[k][1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
    return st[st.length - 1][1];
  }
  /** Nota da vazão da ducha (L/min): abaixo de 12 baixa · de 12 a 20 boa · de 20 a 30 muito boa · acima de 30 excelente. */
  function flowRating(lpm) {
    if (!(lpm > 0)) return { k: 0, label: "fechada" };
    if (lpm < 12) return { k: 1, label: "baixa" };
    if (lpm < 20) return { k: 2, label: "boa" };
    if (lpm <= 30) return { k: 3, label: "muito boa" };
    return { k: 4, label: "excelente" };
  }
  /** Como a pessoa sente a água: abaixo de tMin ou acima de tMax ela sai de baixo da ducha; de 36 a 40 °C está confortável. */
  function bathFeel(T, par) {
    const lo = +(par && par.tMin) || 33, hi = +(par && par.tMax) || 44;
    if (T < lo) return { k: "fria", out: true, label: "fria demais" };
    if (T > hi) return { k: "quente", out: true, label: "quente demais" };
    if (T < 36) return { k: "fresca", out: false, label: "um pouco fria" };
    if (T > 40) return { k: "morna", out: false, label: "um pouco quente" };
    return { k: "boa", out: false, label: "confortável" };
  }
  /**
   * Simulação do banheiro: os registros dosam quente e fria, a mistura entra no tubo no Y e anda até a ducha.
   * O que interessa é o atraso: quanto tempo a água de uma mexida no registro leva para chegar na ducha
   * (o volume de água misturada no tubo ÷ a vazão). A pressão é a mesma do apartamento (com ou sem pressurização).
   */
  function makeBath(model, id) {
    const info = bathInfo(model, id);
    if (!info) return null;
    const par = info.par, pipe = info.pipe;
    const B = {
      info, cfg: bathCfg(info.cfg), press: false, ctl: { h: 0, c: 0, o: 0, x: 0.5 }, Th: info.Th, Tc: info.Tc, q0: info.q0,
      t: 0, marks: [], accV: 0, out: info.Tc, lastT: null, flow: null,
      /** Refaz o desenho e as fatias (ao trocar uma opção ou uma altura); o tubo fica cheio da mistura atual. */
      build() {
        const g = bathGeom(this.cfg, info.D), pcs = [];
        for (let k = 1; k < g.mixed.length; k++) pcs.push({ a: g.mixed[k - 1], b: g.mixed[k], L: dist(g.mixed[k - 1], g.mixed[k]), mat: pipe.mat, d: pipe.d, ins: false });
        this.g = g; this.pieces = pcs; this.S = makeSlots(pcs); this.N = this.S.N;
        this.branch = g.eqp ? [{ L: g.Lbranch, mat: pipe.mat, d: pipe.d }] : null;
        this.Tw = new Float64Array(this.N); this.Tm = new Float64Array(this.N);
        this.V = this.S.V * 1000;                         // litros de água misturada dentro do tubo
        this.gStill = ginFor(this.S, 0);
        this.solve();
        return this.fill();
      },
      pressure() { return this.press && +par.pPress > 0 ? +par.pPress : (+par.floors) * (+par.mcaFloor); },
      /** Vazão e temperatura da mistura para as aberturas atuais dos registros. */
      solve() {
        const c = this.ctl, uni = this.cfg.reg === "unico";
        const Ks = this.q0 / 60 / Math.sqrt(+par.pRef || 10), Kv = (op) => VALVE_K * Ks * Math.pow(clamp(+op || 0, 0, 1), 1.5);
        const xs = clamp(+c.x || 0, 0, 1), Kh = uni ? Kv(c.o) * xs : Kv(c.h), Kc = uni ? Kv(c.o) * (1 - xs) : Kv(c.c), Kp = Kh + Kc;
        const x = Kp > 0 ? Kh / Kp : 0, P = this.pressure();
        let q = 0, hf = 0;
        if (Kp > 1e-9 && P > 0) {
          const loss = (v) => v * v / (Kp * Kp) + v * v / (Ks * Ks) + headLoss(this.pieces, v) + (this.branch ? x * headLoss(this.branch, v * x) + (1 - x) * headLoss(this.branch, v * (1 - x)) : 0);
          let lo = 0, hi = Ks * Math.sqrt(P);
          for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (loss(mid) < P) lo = mid; else hi = mid; }
          q = (lo + hi) / 2; hf = headLoss(this.pieces, q);
        }
        if (q < 1e-5) q = 0;
        this.flow = { q, lpm: q * 60, x, P, hf, T: q > 0 ? this.Tc + x * (this.Th - this.Tc) : null, delay: q > 0 ? this.V / q : null };
        this.gFlow = ginFor(this.S, q);
        return this.flow;
      },
      /** Tubo cheio da mistura atual (regime), sem marcas de mudança. */
      fill() {
        const on = this.flow.q > 0, T = on ? this.flow.T : this.Tc;
        this.Tw.fill(T); this.Tm.fill(T); this.out = T; this.lastT = on ? T : null; this.marks = []; this.accV = 0; this.t = 0;
        return this;
      },
      /** Mexe nos registros (h, c: abertura de quente e de fria; o, x: abertura e temperatura do registro único) ou na pressurização. */
      set(ctl, press) { Object.assign(this.ctl, ctl || {}); if (press != null) this.press = !!press; return this.solve(); },
      /** Aberturas que dão a temperatura T na ducha, com o tubo já cheio dela (o banho começa confortável). */
      comfort(T) {
        const x = clamp(((T || 38) - this.Tc) / Math.max(1, this.Th - this.Tc), 0.03, 0.97), r = Math.pow(x / (1 - x), 1 / 1.5);
        this.ctl = { o: 0.7, x, h: x >= 0.5 ? 0.7 : 0.7 * r, c: x >= 0.5 ? 0.7 / r : 0.7 };
        this.solve();
        return this.fill();
      },
      /** Marca a mudança de temperatura que acabou de entrar no tubo: o cronômetro conta até ela chegar na ducha. */
      mark() {
        const f = this.flow;
        if (!(f.q > 0)) { this.lastT = null; return null; }
        if (this.lastT != null && Math.abs(f.T - this.lastT) < 0.3) return null;
        const mk = { T: f.T, from: this.lastT, v: 0, t: 0, done: false, arr: null };
        this.lastT = f.T; this.marks.push(mk);
        if (this.marks.length > 6) this.marks.shift();
        return mk;
      },
      advance(sec) {
        const q = this.flow.q, S = this.S, N = this.N, Cw = RHOC_W * S.dV;
        this.t += sec;
        if (!N) return;
        if (!(q > 0)) { for (let s = 0; s < N; s++) exchange(this.Tw, this.Tm, s, Cw, S.Cm[s], this.gStill[s], S.Gout[s], this.Tc, sec); return; }
        for (const mk of this.marks) if (!mk.done) { mk.t += sec; mk.v += q * sec; if (mk.v >= this.V) { mk.done = true; mk.arr = mk.t - (mk.v - this.V) / q; mk.v = this.V; } }
        this.accV += q * sec / 1000;
        const dt = S.dV * 1000 / q;
        for (let guard = 0; this.accV >= S.dV && guard < 5000; guard++) {
          this.accV -= S.dV;
          for (let s = N - 1; s > 0; s--) this.Tw[s] = this.Tw[s - 1];
          this.Tw[0] = this.flow.T;
          for (let s = 0; s < N; s++) exchange(this.Tw, this.Tm, s, Cw, S.Cm[s], this.gFlow[s], S.Gout[s], this.Tc, dt);
        }
        this.out = this.Tw[N - 1];
      },
    };
    return B.build();
  }

  /**
   * Resultados de todos os pontos de uso: vazões, velocidades e o tempo até a água quente nos quatro cenários.
   */
  function results(model) {
    const m = norm(model), an = analyze(m), par = m.par, out = { an, issues: an.issues, points: [] };
    const hasPress = +par.pPress > 0;
    an.points.forEach((pt, idx) => {
      const r = { name: eqName(pt.eq), eq: pt.eq, ok: pt.ok, issue: pt.issue, L: pt.L, V: pt.V, Vdead: pt.Vdead, scen: {} };
      if (pt.ok) {
        for (const circ of an.ring ? [false, true] : [false]) for (const press of hasPress ? [false, true] : [false]) {
          const sim = makeSim(m, an, idx, { circ, press }).reset(+par.hours);
          const th = sim.timeToHot(600);
          r.scen[(circ ? "c" : "s") + (press ? "P" : "p")] = { q: sim.flow.q, P: sim.P, hf: sim.flow.hf, t: th.t, wasted: th.wasted, out0: sim.out };
        }
        const base = r.scen.sp;
        const seen = new Set();
        r.vel = [];
        for (const pc of pt.pieces) {
          const key = pc.mat + pc.d;
          if (seen.has(key)) continue;
          seen.add(key);
          const di = dims(pc.mat, pc.d).di / 1000;
          r.vel.push({ d: pc.d, mat: pc.mat, v: base.q / 1000 / (Math.PI * di * di / 4), vP: r.scen.sP ? r.scen.sP.q / 1000 / (Math.PI * di * di / 4) : null });
        }
        if (an.boiler && an.source === an.boiler && base.q > 0) {
          const qMin = base.q * 60, Tb = +an.boiler.t, Tc = +par.tAmb;
          r.boilerMin = Tb > T_MIX && T_MIX > Tc ? boilerSize(+an.boiler.vol).vol * (Tb - Tc) / (T_MIX - Tc) / qMin : null;
        }
      }
      out.points.push(r);
    });
    return out;
  }

  /** Cor da temperatura: azul (fria) → roxo (morna) → vermelho a partir da temperatura de "quente" (Th). */
  function tempColor(T, Tc, Th) {
    const f = clamp((T - Tc) / Math.max(1, Th - Tc), 0, 1);
    const A = [0.18, 0.5, 0.88], B = [0.58, 0.27, 0.68], C = [0.84, 0.1, 0.12];
    const mix = (x, y, t) => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
    return f < 0.65 ? mix(A, B, f / 0.65) : mix(B, C, (f - 0.65) / 0.35);
  }

  return {
    MM, MATS, EQ, EQ_ORDER, DEF_PAR, BOILERS, HEATERS, boilerSize, RED, ORANGE, BLUE, BLACK, GRAY,
    fmt, fmtTime, newId, dims, equiv, pipeW, empty, norm, isEmpty, newEq, eqName, nextNum, eqRadius, eqHalf, eqGeom,
    pipeLen, polyLenPt, dashed, geom, svg, cssRgb, moveAll, hit, snapPoints, nearPipe, removeItem, splitPipe, distToSeg, projOnSeg,
    analyze, pieceTherm, coolTau, headLoss, solveFlow, makeSlots, makeSim, makeField, standingTemp, results, tempColor, T_MIX,
    GREEN, DEF_BATH, bathCfg, nextBath, bathInfo, bathGeom, bathColor, flowRating, bathFeel, makeBath,
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = AQUA;
