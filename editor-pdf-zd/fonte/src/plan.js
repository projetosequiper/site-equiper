/*
 * Editor de PDF · Equiper — croqui de planta (geometria compartilhada)
 *
 * Usado pelo motor (para desenhar no PDF), pela tela (prévia enquanto se desenha) e
 * pela exportação em DXF. Não acessa o PDF nem a tela: só recebe o modelo e devolve
 * linhas, polígonos, arcos e textos.
 *
 * Modelo (tudo em pontos da folha, origem no canto superior esquerdo, y para baixo;
 * espessuras e larguras reais em metros):
 *   { v: 1, mpp: metros por ponto (a escala), st: { fill: "hatch"|"solid"|"none", white, color },
 *     walls: [{ id, a: [x, y], b: [x, y], t: espessura (m) }],
 *     ops:   [{ id, w: id da parede, s: centro (pt, a partir de a), wd: largura (m), k: door|door2|slide|window|gap, side: 1|-1, hinge: 0|1 }],
 *     dims:  [{ id, pts: [[x, y], ...], off: afastamento (pt) }],
 *     lvls:  [{ id, p: [x, y], t: "+0,15" }],
 *     rooms: [{ id, pts: [[x, y], ...], name }],
 *     furn:  [{ id, type, p: [x, y], rot: graus, w?: m, h?: m }] }
 */
var PLAN = (function () {
  "use strict";

  const MM = 72 / 25.4;                       // pontos por milímetro do papel
  const LW = { wall: 0.9, hatch: 0.22, door: 0.45, arc: 0.28, win: 0.35, dim: 0.3, tick: 0.75, furn: 0.4, lvl: 0.4 };
  const TXT = { dim: 6.5, room: 8, area: 6.5, lvl: 6.5, furn: 5 };
  /**
   * Os textos (cotas, nomes, áreas, níveis) são proporcionais à escala: os tamanhos acima valem em 1:50 e nas escalas menores
   * (1:75, 1:100…, para continuarem legíveis no papel); num croqui mais ampliado (1:25, 1:20, 1:10…) crescem na proporção do
   * desenho. Mesmo fator do Medir e da Água quente (scaleK).
   */
  const MPP50 = 25.4 / 72 * 50 / 1000;
  const textK = (m) => (m && m.mpp > 0 ? Math.min(12, Math.max(1, MPP50 / m.mpp)) : 1);

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const len = (a) => Math.hypot(a[0], a[1]);
  const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
  const perp = (a) => [-a[1], a[0]];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const near = (a, b, tol) => dist(a, b) <= (tol == null ? 0.6 : tol);

  function fmtM(m, dec) {
    const d = dec == null ? 2 : dec;
    return (Math.round(m * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace(".", ",");
  }
  let idSeq = 0;
  const newId = () => Date.now().toString(36) + (++idSeq).toString(36);

  function empty(mpp) {
    return { v: 1, mpp: mpp || null, st: { fill: "hatch", white: true, color: [0, 0, 0] }, walls: [], ops: [], dims: [], lvls: [], rooms: [], furn: [] };
  }
  function norm(m) {
    const e = empty(m && m.mpp);
    const out = Object.assign(e, m || {});
    out.st = Object.assign({ fill: "hatch", white: true, color: [0, 0, 0] }, (m && m.st) || {});
    for (const k of ["walls", "ops", "dims", "lvls", "rooms", "furn"]) if (!Array.isArray(out[k])) out[k] = [];
    return out;
  }

  // ------------------------------------------------------------------ distâncias

  function distToSeg(p, a, b) {
    const d = sub(b, a), l2 = dot(d, d);
    const t = l2 ? Math.max(0, Math.min(1, dot(sub(p, a), d) / l2)) : 0;
    return dist(p, add(a, mul(d, t)));
  }
  /** Parâmetro (0..1) do ponto mais próximo no segmento. */
  function segParam(p, a, b) {
    const d = sub(b, a), l2 = dot(d, d);
    return l2 ? Math.max(0, Math.min(1, dot(sub(p, a), d) / l2)) : 0;
  }

  // ------------------------------------------------------------------ paredes

  const wallById = (m, id) => m.walls.find((w) => w.id === id);
  const halfPt = (m, w) => (w.t / m.mpp) / 2;

  /** Como termina a parede `w` na ponta `e` ("a" ou "b"): livre, em esquadria com outra, ou entrando em outras. */
  function endInfo(m, w, e) {
    const P = w[e], Q = e === "a" ? w.b : w.a, dIn = unit(sub(Q, P));
    const coin = [], mids = [];
    for (const o of m.walls) {
      if (o === w || o.id === w.id) continue;
      if (near(o.a, P) || near(o.b, P)) coin.push(o);
      else if (distToSeg(P, o.a, o.b) <= 0.8) mids.push(o);
    }
    if (!coin.length && !mids.length) return { type: "free" };
    if (coin.length === 1 && !mids.length) {
      const o = coin[0], oe = near(o.a, P) ? "a" : "b", oIn = unit(sub(oe === "a" ? o.b : o.a, P));
      const c = Math.abs(cross(dIn, oIn));
      if (c < 0.17) {
        if (dot(dIn, oIn) < 0) return { type: "flat" };          // continua reto: sem tampa
        return { type: "ext", ext: halfPt(m, o) };               // ângulo muito fechado
      }
      return { type: "miter", other: o, oIn };
    }
    let ext = 0;
    for (const o of coin.concat(mids)) ext = Math.max(ext, halfPt(m, o));
    return { type: "ext", ext };
  }

  /** Ponta de um lado (σ = +1 esquerda, −1 direita, em relação a n = perp(u)) numa esquadria com outra parede. */
  function miterPoint(m, P, u, n, h, sigma, dA, info) {
    const o = info.other, hB = halfPt(m, o), dB = info.oIn, nB = perp(dB);
    const s = Math.sign(dot(n, dB)) || 1, sB = Math.sign(dot(nB, dA)) || 1;
    const tau = sigma === s ? sB : -sB;
    const p1 = add(P, mul(n, sigma * h)), p2 = add(P, mul(nB, tau * hB));
    const den = cross(u, dB);
    if (Math.abs(den) < 1e-9) return p1;
    const lam = cross(sub(p2, p1), dB) / den;
    return add(p1, mul(u, lam));
  }

  /** Vãos (aberturas) de uma parede, em pt ao longo do eixo, já ordenados e limitados. */
  function wallGaps(m, w) {
    const L = dist(w.a, w.b), out = [];
    for (const o of m.ops) {
      if (o.w !== w.id) continue;
      const half = (o.wd / m.mpp) / 2, s = Math.max(half, Math.min(L - half, o.s));
      if (L < half * 2 + 0.5) continue;
      out.push({ o, s0: s - half, s1: s + half, s });
    }
    return out.sort((x, y) => x.s0 - y.s0);
  }

  /** Pedaços cheios de cada parede (polígono convexo, lados e tampas). */
  function wallPieces(m) {
    const pieces = [];
    for (const w of m.walls) {
      const L = dist(w.a, w.b);
      if (L < 0.5) continue;
      const u = unit(sub(w.b, w.a)), n = perp(u), h = halfPt(m, w);
      const ia = endInfo(m, w, "a"), ib = endInfo(m, w, "b");
      const gaps = wallGaps(m, w);
      const ivs = [];
      let cur = 0;
      for (const g of gaps) { if (g.s0 > cur + 0.01) ivs.push([cur, g.s0]); cur = Math.max(cur, g.s1); }
      if (cur < L - 0.01) ivs.push([cur, L]);
      for (const [s0, s1] of ivs) {
        const P0 = add(w.a, mul(u, s0)), P1 = add(w.a, mul(u, s1));
        const endPts = (P, info, dIn, isWallEnd) => {
          if (!isWallEnd || info.type === "free" || info.type === "flat") return { L: add(P, mul(n, h)), R: add(P, mul(n, -h)), cap: !isWallEnd || info.type === "free" };
          if (info.type === "ext") { const Pe = add(P, mul(dIn, -info.ext)); return { L: add(Pe, mul(n, h)), R: add(Pe, mul(n, -h)), cap: false }; }
          return { L: miterPoint(m, P, u, n, h, 1, dIn, info), R: miterPoint(m, P, u, n, h, -1, dIn, info), cap: false };
        };
        const A = endPts(P0, ia, u, s0 <= 0.01), B = endPts(P1, ib, mul(u, -1), s1 >= L - 0.01);
        pieces.push({ w, poly: [A.L, B.L, B.R, A.R], sides: [[A.L, B.L], [A.R, B.R]], caps: [A.cap ? [A.L, A.R] : null, B.cap ? [B.L, B.R] : null].filter(Boolean) });
      }
    }
    return pieces;
  }

  /** Partes do segmento fora (estritamente) do polígono convexo. */
  function clipOut(seg, poly) {
    const a = seg[0], d = sub(seg[1], a);
    let t0 = 0, t1 = 1;
    let area = 0;
    for (let k = 0; k < poly.length; k++) area += cross(poly[k], poly[(k + 1) % poly.length]);
    const sgn = area >= 0 ? 1 : -1, eps = 0.04;
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k], q = poly[(k + 1) % poly.length], e = sub(q, p);
      const el = len(e); if (el < 1e-9) continue;
      const nin = mul(perp(e), sgn / el);          // normal para dentro
      const num = dot(nin, sub(a, p)) - eps, den = dot(nin, d);
      if (Math.abs(den) < 1e-12) { if (num <= 0) return [seg]; continue; }
      const t = -num / den;
      if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      if (t0 >= t1) return [seg];
    }
    const out = [];
    if (t0 > 1e-6) out.push([a, add(a, mul(d, t0))]);
    if (t1 < 1 - 1e-6) out.push([add(a, mul(d, t1)), seg[1]]);
    return out;
  }
  function clipAll(seg, polys, skip) {
    let parts = [seg];
    for (const pl of polys) {
      if (pl === skip) continue;
      const nx = [];
      for (const s of parts) for (const r of clipOut(s, pl)) if (dist(r[0], r[1]) > 0.05) nx.push(r);
      parts = nx;
      if (!parts.length) break;
    }
    return parts;
  }

  /** Hachura a 45° alinhada na folha inteira (os pedaços que se encostam continuam a mesma linha). */
  function hatchPoly(poly, gap) {
    const step = gap * Math.SQRT2, out = [];
    let cmin = Infinity, cmax = -Infinity;
    for (const p of poly) { const c = p[0] + p[1]; cmin = Math.min(cmin, c); cmax = Math.max(cmax, c); }
    for (let c = Math.ceil(cmin / step) * step; c <= cmax; c += step) {
      const hits = [];
      for (let k = 0; k < poly.length; k++) {
        const p = poly[k], q = poly[(k + 1) % poly.length], fp = p[0] + p[1] - c, fq = q[0] + q[1] - c;
        if ((fp <= 0 && fq > 0) || (fp > 0 && fq <= 0)) { const t = fp / (fp - fq); hits.push(add(p, mul(sub(q, p), t))); }
      }
      if (hits.length >= 2) { hits.sort((x, y) => x[0] - y[0]); out.push([hits[0], hits[hits.length - 1]]); }
    }
    return out;
  }

  // ------------------------------------------------------------------ móveis e louças (em metros, centro na origem, y para baixo = frente)

  const FURN = {
    vaso: { name: "Vaso sanitário", w: 0.38, h: 0.7, draw: (W, H) => [["rrect", -W / 2, -H / 2, W / 2, -H / 2 + 0.18, 0.03], ["ell", 0, 0.08, W * 0.46, H * 0.36]] },
    lavatorio: { name: "Lavatório", w: 0.5, h: 0.42, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["ell", 0, 0.02, W * 0.36, H * 0.32], ["circ", 0, -H / 2 + 0.06, 0.015]] },
    chuveiro: { name: "Box / chuveiro", w: 0.9, h: 0.9, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["line", -W / 2, -H / 2, W / 2, H / 2], ["line", W / 2, -H / 2, -W / 2, H / 2], ["circ", 0, 0, 0.05]] },
    banheira: { name: "Banheira", w: 1.7, h: 0.75, draw: (W, H) => [["rrect", -W / 2, -H / 2, W / 2, H / 2, 0.06], ["rrect", -W / 2 + 0.08, -H / 2 + 0.08, W / 2 - 0.08, H / 2 - 0.08, 0.2], ["circ", W / 2 - 0.22, 0, 0.035]] },
    pia: { name: "Pia de cozinha", w: 1.2, h: 0.6, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["rrect", -0.25, -H / 2 + 0.1, 0.25, H / 2 - 0.12, 0.04], ["circ", 0, -H / 2 + 0.05, 0.02]] },
    fogao: { name: "Fogão", w: 0.6, h: 0.6, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["circ", -0.14, -0.12, 0.08], ["circ", 0.14, -0.12, 0.08], ["circ", -0.14, 0.14, 0.08], ["circ", 0.14, 0.14, 0.08]] },
    geladeira: { name: "Geladeira", w: 0.7, h: 0.7, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["line", -W / 2, H / 2 - 0.06, W / 2, H / 2 - 0.06], ["text", 0, 0.04, "GEL"]] },
    maquina: { name: "Máquina de lavar", w: 0.6, h: 0.6, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["circ", 0, 0.03, 0.2], ["text", 0, -H / 2 + 0.1, "MLR"]] },
    tanque: { name: "Tanque", w: 0.6, h: 0.55, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["rrect", -W / 2 + 0.06, -H / 2 + 0.1, W / 2 - 0.06, H / 2 - 0.06, 0.03], ["circ", 0, -H / 2 + 0.05, 0.02]] },
    camaCasal: { name: "Cama de casal", w: 1.38, h: 1.88, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["rrect", -W / 2 + 0.08, -H / 2 + 0.08, -0.04, -H / 2 + 0.4, 0.06], ["rrect", 0.04, -H / 2 + 0.08, W / 2 - 0.08, -H / 2 + 0.4, 0.06], ["line", -W / 2, -H / 2 + 0.55, W / 2, -H / 2 + 0.55]] },
    camaSolteiro: { name: "Cama de solteiro", w: 0.88, h: 1.88, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["rrect", -W / 2 + 0.08, -H / 2 + 0.08, W / 2 - 0.08, -H / 2 + 0.4, 0.06], ["line", -W / 2, -H / 2 + 0.55, W / 2, -H / 2 + 0.55]] },
    sofa: { name: "Sofá", w: 2.0, h: 0.85, draw: (W, H) => [["rrect", -W / 2, -H / 2, W / 2, H / 2, 0.05], ["line", -W / 2, -H / 2 + 0.22, W / 2, -H / 2 + 0.22], ["line", -W / 2 + 0.2, -H / 2 + 0.22, -W / 2 + 0.2, H / 2], ["line", W / 2 - 0.2, -H / 2 + 0.22, W / 2 - 0.2, H / 2], ["line", 0, -H / 2 + 0.22, 0, H / 2]] },
    mesa4: { name: "Mesa com 4 cadeiras", w: 0.9, h: 0.9, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["rect", -0.2, -H / 2 - 0.42, 0.2, -H / 2 - 0.04], ["rect", -0.2, H / 2 + 0.04, 0.2, H / 2 + 0.42], ["rect", -W / 2 - 0.42, -0.2, -W / 2 - 0.04, 0.2], ["rect", W / 2 + 0.04, -0.2, W / 2 + 0.42, 0.2]] },
    mesa6: { name: "Mesa com 6 cadeiras", w: 1.6, h: 0.9, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ...[-0.45, 0.45].flatMap((x) => [["rect", x - 0.2, -H / 2 - 0.42, x + 0.2, -H / 2 - 0.04], ["rect", x - 0.2, H / 2 + 0.04, x + 0.2, H / 2 + 0.42]]), ["rect", -W / 2 - 0.42, -0.2, -W / 2 - 0.04, 0.2], ["rect", W / 2 + 0.04, -0.2, W / 2 + 0.42, 0.2]] },
    armario: { name: "Armário / guarda-roupa", w: 1.6, h: 0.6, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2], ["line", -W / 2, -H / 2, W / 2, H / 2], ["line", W / 2, -H / 2, -W / 2, H / 2]] },
    bancada: { name: "Bancada", w: 1.5, h: 0.6, draw: (W, H) => [["rect", -W / 2, -H / 2, W / 2, H / 2]] },
    escada: { name: "Escada", w: 1.0, h: 2.8, draw: (W, H) => { const out = [["rect", -W / 2, -H / 2, W / 2, H / 2]], n = Math.max(3, Math.round(H / 0.28)); for (let k = 1; k < n; k++) { const y = -H / 2 + k * H / n; out.push(["line", -W / 2, y, W / 2, y]); } out.push(["line", 0, H / 2 - 0.1, 0, -H / 2 + 0.25], ["line", -0.08, -H / 2 + 0.4, 0, -H / 2 + 0.25], ["line", 0.08, -H / 2 + 0.4, 0, -H / 2 + 0.25]); return out; } },
    carro: { name: "Carro", w: 1.8, h: 4.5, draw: (W, H) => [["rrect", -W / 2, -H / 2, W / 2, H / 2, 0.35], ["rrect", -W / 2 + 0.15, -H / 2 + 1.1, W / 2 - 0.15, H / 2 - 1.0, 0.15], ["line", -W / 2 + 0.15, -H / 2 + 1.7, W / 2 - 0.15, -H / 2 + 1.7]] },
  };

  // ------------------------------------------------------------------ geometria completa

  /**
   * Linhas, polígonos, arcos e textos do croqui.
   * Devolve { white, solid, lines, polys, arcs, texts, rect }.
   * lines: { a, b, w, L } · polys: { pts, w, closed, L } · arcs: { c, r, a0, a1, w, L } (de a0 até a1, pelo lado menor)
   * texts: { s, p, r: direção de leitura, size, bold, align: "c"|"l", L }
   */
  function geom(model) {
    const m = norm(model);
    const out = { white: [], solid: [], lines: [], polys: [], arcs: [], texts: [] };
    if (!m.mpp || !(m.mpp > 0)) return finish(out);
    const st = m.st, line = (a, b, w, L) => out.lines.push({ a, b, w, L });

    // paredes
    const pieces = wallPieces(m), polys = pieces.map((p) => p.poly);
    for (const pc of pieces) {
      if (st.white !== false) out.white.push(pc.poly);
      if (st.fill === "solid") out.solid.push({ pts: pc.poly, L: "PAREDES" });
      else if (st.fill !== "none") for (const s of hatchPoly(pc.poly, 2.4)) line(s[0], s[1], LW.hatch, "HACHURA");
    }
    for (const pc of pieces) {
      for (const s of pc.sides.concat(pc.caps)) for (const r of clipAll(s, polys, pc.poly)) line(r[0], r[1], LW.wall, "PAREDES");
    }

    // portas e janelas
    for (const w of m.walls) {
      const L = dist(w.a, w.b);
      if (L < 0.5) continue;
      const u = unit(sub(w.b, w.a)), n = perp(u), h = halfPt(m, w);
      for (const g of wallGaps(m, w)) {
        const o = g.o, side = o.side === -1 ? -1 : 1, wd = o.wd / m.mpp;
        const A0 = add(w.a, mul(u, g.s0)), A1 = add(w.a, mul(u, g.s1)), f = mul(n, side * h);
        if (st.white !== false) out.white.push([add(A0, mul(n, h)), add(A1, mul(n, h)), add(A1, mul(n, -h)), add(A0, mul(n, -h))]);
        if (o.k === "window") {
          for (const off of [h, -h]) line(add(A0, mul(n, off)), add(A1, mul(n, off)), LW.win, "ESQUADRIAS");
          for (const off of [h * 0.18, -h * 0.18]) line(add(A0, mul(n, off)), add(A1, mul(n, off)), LW.win, "ESQUADRIAS");
        } else if (o.k === "slide") {
          const mid = add(A0, mul(u, wd / 2)), ov = Math.min(0.05 / m.mpp, wd * 0.1);
          line(add(A0, mul(n, h * 0.3)), add(add(mid, mul(u, ov)), mul(n, h * 0.3)), LW.door * 1.6, "ESQUADRIAS");
          line(add(add(mid, mul(u, -ov)), mul(n, -h * 0.3)), add(A1, mul(n, -h * 0.3)), LW.door * 1.6, "ESQUADRIAS");
        } else if (o.k === "door" || o.k === "door2") {
          const leaves = o.k === "door2" ? [[A0, add(A0, mul(u, wd / 2))], [A1, add(A1, mul(u, -wd / 2))]]
            : [o.hinge === 1 ? [A1, A0] : [A0, A1]];
          for (const [hp, op] of leaves) {
            const H = add(hp, f), O = add(op, f), r = dist(hp, op);
            const tip = add(H, mul(n, side * r));
            line(H, tip, LW.door, "ESQUADRIAS");
            out.arcs.push({ c: H, r, a0: Math.atan2(O[1] - H[1], O[0] - H[0]), a1: Math.atan2(tip[1] - H[1], tip[0] - H[0]), w: LW.arc, L: "ESQUADRIAS" });
          }
        }
      }
    }

    // ambientes: nome e área
    for (const rm of m.rooms) {
      if (!rm.pts || rm.pts.length < 3) continue;
      let A = 0, cx = 0, cy = 0;
      for (let k = 0; k < rm.pts.length; k++) {
        const p = rm.pts[k], q = rm.pts[(k + 1) % rm.pts.length], c = cross(p, q);
        A += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c;
      }
      if (Math.abs(A) < 1e-6) continue;
      cx /= 3 * A; cy /= 3 * A;
      const area = Math.abs(A / 2) * m.mpp * m.mpp;
      const r = [1, 0], K = textK(m);
      if (rm.name) out.texts.push({ s: String(rm.name).toUpperCase(), p: [cx, cy - 1 * K], r, size: TXT.room * K, bold: true, align: "c", L: "AMBIENTES" });
      out.texts.push({ s: "A = " + fmtM(area) + " m²", p: [cx, cy + (TXT.area + (rm.name ? 1.5 : -2)) * K], r, size: TXT.area * K, bold: false, align: "c", L: "AMBIENTES" });
    }

    // cotas
    for (const d of m.dims) dimGeom(m, d, out);

    // níveis
    for (const lv of m.lvls) {
      const K = textK(m), p = lv.p, R = 4.2 * K;
      const circ = [];
      for (let k = 0; k < 32; k++) { const t = k / 32 * Math.PI * 2; circ.push([p[0] + R * Math.cos(t), p[1] + R * Math.sin(t)]); }
      out.polys.push({ pts: circ, w: LW.lvl, closed: true, L: "NIVEIS" });
      for (const q0 of [0, 2]) {
        const sec = [[p[0], p[1]]];
        for (let k = 0; k <= 8; k++) { const t = (q0 * 0.5 + k / 16) * Math.PI - Math.PI / 2; sec.push([p[0] + R * Math.cos(t), p[1] + R * Math.sin(t)]); }
        out.solid.push({ pts: sec, L: "NIVEIS" });
      }
      line([p[0] - R, p[1]], [p[0] + R, p[1]], LW.lvl, "NIVEIS");
      line([p[0], p[1] - R], [p[0], p[1] + R], LW.lvl, "NIVEIS");
      out.texts.push({ s: String(lv.t || ""), p: [p[0] + R + 2 * K, p[1] + TXT.lvl * K * 0.35], r: [1, 0], size: TXT.lvl * K, bold: false, align: "l", L: "NIVEIS" });
    }

    // móveis e louças
    for (const f of m.furn) furnGeom(m, f, out);

    return finish(out);
  }

  function furnGeom(m, f, out) {
    const def = FURN[f.type];
    if (!def) return;
    const W = f.w || def.w, H = f.h || def.h, a = (f.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const T = (x, y) => [f.p[0] + (x * ca - y * sa) / m.mpp, f.p[1] + (x * sa + y * ca) / m.mpp];
    const poly = (pts, closed) => out.polys.push({ pts: pts.map((q) => T(q[0], q[1])), w: LW.furn, closed, L: "MOBILIARIO" });
    for (const pr of def.draw(W, H)) {
      const k = pr[0];
      if (k === "rect") poly([[pr[1], pr[2]], [pr[3], pr[2]], [pr[3], pr[4]], [pr[1], pr[4]]], true);
      else if (k === "rrect") {
        const [x0, y0, x1, y1] = [pr[1], pr[2], pr[3], pr[4]], r = Math.min(pr[5], (x1 - x0) / 2, (y1 - y0) / 2), pts = [];
        const corner = (cx, cy, t0) => { for (let j = 0; j <= 4; j++) { const t = t0 + j / 4 * Math.PI / 2; pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } };
        corner(x1 - r, y0 + r, -Math.PI / 2); corner(x1 - r, y1 - r, 0); corner(x0 + r, y1 - r, Math.PI / 2); corner(x0 + r, y0 + r, Math.PI);
        poly(pts, true);
      } else if (k === "ell" || k === "circ") {
        const rx = pr[3], ry = k === "ell" ? pr[4] : pr[3], pts = [];
        for (let j = 0; j < 28; j++) { const t = j / 28 * Math.PI * 2; pts.push([pr[1] + rx * Math.cos(t), pr[2] + ry * Math.sin(t)]); }
        poly(pts, true);
      } else if (k === "line") poly([[pr[1], pr[2]], [pr[3], pr[4]]], false);
      else if (k === "text") {
        let r = [ca, sa]; if (r[0] < -1e-6 || (Math.abs(r[0]) <= 1e-6 && r[1] > 0)) r = [-r[0], -r[1]];
        out.texts.push({ s: pr[3], p: T(pr[1], pr[2]), r, size: TXT.furn * textK(m), bold: false, align: "c", L: "MOBILIARIO" });
      }
    }
  }

  /** Cota (simples ou em cadeia): linhas de chamada, linha de cota, traços a 45° e os valores. */
  function dimGeom(m, d, out) {
    const P = (d.pts || []).filter(Boolean);
    if (P.length < 2) return;
    let u = unit(sub(P[P.length - 1], P[0]));
    if (!isFinite(u[0]) || len(sub(P[P.length - 1], P[0])) < 0.5) return;
    // cota horizontal/vertical: mede só a projeção
    if (d.ax === "h") u = [u[0] < 0 ? -1 : 1, 0];
    else if (d.ax === "v") u = [0, u[1] < 0 ? -1 : 1];
    const n = perp(u), off = +d.off || 0, base = add(P[0], mul(n, off));
    const proj = P.map((p) => ({ p, s: dot(sub(p, P[0]), u) }));
    proj.sort((x, y) => x.s - y.s);
    const Q = proj.map((x) => add(base, mul(u, x.s)));
    const K = textK(m), gap = 1.2 * K, over = 1.6 * K, tk = 1.5 * K;
    for (let k = 0; k < proj.length; k++) {
      const p = proj[k].p, q = Q[k], dv = sub(q, p), dl = len(dv);
      if (dl > gap + 0.2) { const dir = mul(dv, 1 / dl); out.lines.push({ a: add(p, mul(dir, gap)), b: add(q, mul(dir, over)), w: LW.dim, L: "COTAS" }); }
      const t = unit(add(u, n));
      out.lines.push({ a: add(q, mul(t, -tk)), b: add(q, mul(t, tk)), w: LW.tick, L: "COTAS" });
    }
    out.lines.push({ a: add(Q[0], mul(u, -over)), b: add(Q[Q.length - 1], mul(u, over)), w: LW.dim, L: "COTAS" });
    let r = u.slice();
    if (r[0] < -1e-6 || (Math.abs(r[0]) <= 1e-6 && r[1] > 0)) r = [-r[0], -r[1]];
    const up = [r[1], -r[0]];
    for (let k = 1; k < Q.length; k++) {
      const meters = (proj[k].s - proj[k - 1].s) * m.mpp;
      if (meters < 0.005) continue;
      const mid = mul(add(Q[k - 1], Q[k]), 0.5);
      out.texts.push({ s: fmtM(meters), p: add(mid, mul(up, 1.3 * K)), r, size: TXT.dim * K, bold: false, align: "c", L: "COTAS" });
    }
  }

  function finish(out) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const g = (p, r) => { if (p[0] - r < x0) x0 = p[0] - r; if (p[1] - r < y0) y0 = p[1] - r; if (p[0] + r > x1) x1 = p[0] + r; if (p[1] + r > y1) y1 = p[1] + r; };
    for (const pl of out.white) for (const p of pl) g(p, 1);
    for (const s of out.solid) for (const p of s.pts) g(p, 1);
    for (const l of out.lines) { g(l.a, l.w + 1); g(l.b, l.w + 1); }
    for (const p of out.polys) for (const q of p.pts) g(q, p.w + 1);
    for (const a of out.arcs) { g([a.c[0], a.c[1]], a.r + 1); }
    for (const t of out.texts) {
      const w = t.s.length * t.size * 0.62 + 2, up = [t.r[1], -t.r[0]];
      const o = t.align === "l" ? t.p : add(t.p, mul(t.r, -w / 2));
      for (const c of [o, add(o, mul(t.r, w)), add(o, mul(up, t.size * 1.1)), add(add(o, mul(t.r, w)), mul(up, t.size * 1.1)), add(o, mul(up, -t.size * 0.35))]) g(c, 1);
    }
    out.rect = isFinite(x0) ? [x0, y0, x1, y1] : null;
    return out;
  }

  /** Pontos de um arco (para desenhar como linha). */
  function arcPts(a, steps) {
    let s = a.a1 - a.a0;
    while (s > Math.PI) s -= 2 * Math.PI;
    while (s < -Math.PI) s += 2 * Math.PI;
    const n = steps || Math.max(6, Math.ceil(Math.abs(s) / (Math.PI / 24))), out = [];
    for (let k = 0; k <= n; k++) { const t = a.a0 + s * k / n; out.push([a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)]); }
    return out;
  }

  // ------------------------------------------------------------------ SVG (prévia na tela, em pontos da folha)

  function svg(g, color, extraCls) {
    const c = color || "#000", parts = [], f = (v) => Math.round(v * 100) / 100;
    const cls = extraCls ? ` class="${extraCls}"` : "";
    for (const pl of g.white) parts.push(`<polygon points="${pl.map((p) => f(p[0]) + "," + f(p[1])).join(" ")}" fill="#fff" stroke="none"/>`);
    for (const s of g.solid) parts.push(`<polygon points="${s.pts.map((p) => f(p[0]) + "," + f(p[1])).join(" ")}" fill="${c}" stroke="none"/>`);
    const byW = new Map();
    for (const l of g.lines) { const k = l.w; if (!byW.has(k)) byW.set(k, []); byW.get(k).push(`M${f(l.a[0])} ${f(l.a[1])}L${f(l.b[0])} ${f(l.b[1])}`); }
    for (const p of g.polys) { const k = p.w; if (!byW.has(k)) byW.set(k, []); byW.get(k).push("M" + p.pts.map((q) => f(q[0]) + " " + f(q[1])).join("L") + (p.closed ? "Z" : "")); }
    for (const a of g.arcs) { const k = a.w; if (!byW.has(k)) byW.set(k, []); byW.get(k).push("M" + arcPts(a).map((q) => f(q[0]) + " " + f(q[1])).join("L")); }
    for (const [w, ds] of byW) parts.push(`<path d="${ds.join("")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" style="vector-effect:none"/>`);
    for (const t of g.texts) {
      const ang = Math.atan2(t.r[1], t.r[0]) * 180 / Math.PI;
      parts.push(`<text x="0" y="0" transform="translate(${f(t.p[0])} ${f(t.p[1])}) rotate(${f(ang)})" font-size="${t.size}" font-family="Arial, Helvetica, sans-serif"${t.bold ? ' font-weight="700"' : ""} text-anchor="${t.align === "l" ? "start" : "middle"}" fill="${c}" stroke="none">${String(t.s).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`);
    }
    return `<g${cls}>${parts.join("")}</g>`;
  }

  // ------------------------------------------------------------------ DXF (AutoCAD R12, em metros)

  const DXF_LAYERS = { PAREDES: 7, HACHURA: 8, ESQUADRIAS: 4, COTAS: 3, NIVEIS: 6, AMBIENTES: 5, MOBILIARIO: 9 };
  function dxf(model) {
    const m = norm(model), g = geom(m), k = m.mpp, out = [];
    const X = (p) => p[0] * k, Y = (p) => -p[1] * k, num = (v) => (Math.round(v * 1e6) / 1e6).toString();
    const put = (code, v) => { out.push(String(code)); out.push(typeof v === "number" ? num(v) : String(v)); };
    put(0, "SECTION"); put(2, "HEADER"); put(9, "$ACADVER"); put(1, "AC1009"); put(9, "$INSUNITS"); put(70, 6); put(0, "ENDSEC");
    put(0, "SECTION"); put(2, "TABLES");
    put(0, "TABLE"); put(2, "LTYPE"); put(70, 1);
    put(0, "LTYPE"); put(2, "CONTINUOUS"); put(70, 0); put(3, "Solid line"); put(72, 65); put(73, 0); put(40, 0);
    put(0, "ENDTAB");
    put(0, "TABLE"); put(2, "LAYER"); put(70, Object.keys(DXF_LAYERS).length);
    for (const [name, color] of Object.entries(DXF_LAYERS)) { put(0, "LAYER"); put(2, name); put(70, 0); put(62, color); put(6, "CONTINUOUS"); }
    put(0, "ENDTAB"); put(0, "ENDSEC");
    put(0, "SECTION"); put(2, "ENTITIES");
    const LINE = (a, b, L) => { put(0, "LINE"); put(8, L); put(10, X(a)); put(20, Y(a)); put(30, 0); put(11, X(b)); put(21, Y(b)); put(31, 0); };
    for (const l of g.lines) LINE(l.a, l.b, l.L);
    for (const p of g.polys) { for (let j = 1; j < p.pts.length; j++) LINE(p.pts[j - 1], p.pts[j], p.L); if (p.closed && p.pts.length > 2) LINE(p.pts[p.pts.length - 1], p.pts[0], p.L); }
    for (const a of g.arcs) {
      let s = a.a1 - a.a0;
      while (s > Math.PI) s -= 2 * Math.PI;
      while (s < -Math.PI) s += 2 * Math.PI;
      const deg = (r) => ((r * 180 / Math.PI) % 360 + 360) % 360;
      const st = s > 0 ? -(a.a0 + s) : -a.a0, en = s > 0 ? -a.a0 : -(a.a0 + s);
      put(0, "ARC"); put(8, a.L); put(10, X(a.c)); put(20, Y(a.c)); put(30, 0); put(40, a.r * k); put(50, deg(st)); put(51, deg(en));
    }
    for (const s of g.solid) {
      const P = s.pts;
      for (let j = 1; j + 1 < P.length; j++) {
        put(0, "SOLID"); put(8, s.L);
        put(10, X(P[0])); put(20, Y(P[0])); put(30, 0); put(11, X(P[j])); put(21, Y(P[j])); put(31, 0);
        put(12, X(P[j + 1])); put(22, Y(P[j + 1])); put(32, 0); put(13, X(P[j + 1])); put(23, Y(P[j + 1])); put(33, 0);
      }
    }
    for (const t of g.texts) {
      const rot = -Math.atan2(t.r[1], t.r[0]) * 180 / Math.PI, h = t.size * 0.72 * k;
      put(0, "TEXT"); put(8, t.L); put(10, X(t.p)); put(20, Y(t.p)); put(30, 0); put(40, h); put(1, t.s);
      if (Math.abs(rot) > 1e-6) put(50, (rot + 360) % 360);
      if (t.align !== "l") { put(72, 1); put(11, X(t.p)); put(21, Y(t.p)); put(31, 0); }
    }
    put(0, "ENDSEC"); put(0, "EOF");
    return out.join("\r\n") + "\r\n";
  }

  // ------------------------------------------------------------------ edição (usado pela tela)

  /** Desloca o croqui inteiro. */
  function moveAll(model, dx, dy) {
    const m = JSON.parse(JSON.stringify(norm(model))), mv = (p) => [p[0] + dx, p[1] + dy];
    for (const w of m.walls) { w.a = mv(w.a); w.b = mv(w.b); }
    for (const d of m.dims) d.pts = d.pts.map(mv);
    for (const l of m.lvls) l.p = mv(l.p);
    for (const r of m.rooms) r.pts = r.pts.map(mv);
    for (const f of m.furn) f.p = mv(f.p);
    return m;
  }

  /**
   * Move a ponta `e` da parede `id` para `to`. As pontas de outras paredes no mesmo ponto vão junto,
   * e as paredes que chegavam no meio desta continuam encostadas (deslizam pela própria direção).
   */
  function moveWallEnd(m, id, e, to) {
    const w = wallById(m, id); if (!w) return;
    const from = w[e].slice();
    const attached = tJoins(m, w);
    for (const o of m.walls) for (const k of ["a", "b"]) if (near(o[k], from)) o[k] = to.slice();
    reattach(m, w, attached);
  }
  /** Move a parede inteira (as vizinhas acompanham). */
  function moveWall(m, id, dx, dy) {
    const w = wallById(m, id); if (!w) return;
    const A = w.a.slice(), B = w.b.slice(), attached = tJoins(m, w);
    for (const o of m.walls) for (const k of ["a", "b"]) { if (near(o[k], A)) o[k] = [A[0] + dx, A[1] + dy]; else if (near(o[k], B)) o[k] = [B[0] + dx, B[1] + dy]; }
    reattach(m, w, attached);
  }
  /** Paredes que terminam no meio de `w`. */
  function tJoins(m, w) {
    const out = [];
    for (const o of m.walls) {
      if (o === w) continue;
      for (const k of ["a", "b"]) if (!near(o[k], w.a) && !near(o[k], w.b) && distToSeg(o[k], w.a, w.b) <= 0.8) out.push({ o, k });
    }
    return out;
  }
  function reattach(m, w, attached) {
    const u = sub(w.b, w.a);
    for (const { o, k } of attached) {
      const P = o[k], Q = k === "a" ? o.b : o.a, d = sub(P, Q), den = cross(d, u);
      if (Math.abs(den) < 1e-9) continue;
      const t = cross(sub(w.a, Q), u) / den;
      o[k] = add(Q, mul(d, t));
    }
  }
  /** Muda o comprimento de uma parede pela ponta b (mantém a direção). */
  function setWallLength(m, id, meters) {
    const w = wallById(m, id); if (!w || !(meters > 0)) return;
    const u = unit(sub(w.b, w.a));
    moveWallEnd(m, id, "b", add(w.a, mul(u, meters / m.mpp)));
  }
  /** Divide a parede no ponto (para uma parede nova chegar ali em T, não é preciso; serve para editar). */
  function removeItem(m, kind, id) {
    const key = { wall: "walls", op: "ops", dim: "dims", lvl: "lvls", room: "rooms", furn: "furn" }[kind];
    if (!key) return;
    m[key] = m[key].filter((x) => x.id !== id);
    if (kind === "wall") m.ops = m.ops.filter((o) => o.w !== id);
  }

  /** O que há sob o ponto: { kind, id, part } (part: "a"/"b" nas pontas de parede, índice do ponto em cotas/ambientes). */
  function hit(model, p, tol) {
    const m = norm(model);
    if (!m.mpp) return null;
    const T = tol || 4;
    // portas e janelas primeiro (ficam sobre as paredes)
    for (const o of m.ops) {
      const w = wallById(m, o.w); if (!w) continue;
      const u = unit(sub(w.b, w.a)), c = add(w.a, mul(u, o.s)), half = o.wd / m.mpp / 2;
      const rel = sub(p, c), along = dot(rel, u), across = dot(rel, perp(u));
      if (Math.abs(along) <= half + T && Math.abs(across) <= Math.max(halfPt(m, w), (o.k === "door" || o.k === "door2") ? o.wd / m.mpp : 0) + T) return { kind: "op", id: o.id };
    }
    for (const lv of m.lvls) if (dist(p, lv.p) <= 6 + T) return { kind: "lvl", id: lv.id };
    for (const f of m.furn) {
      const def = FURN[f.type]; if (!def) continue;
      const a = -(f.rot || 0) * Math.PI / 180, rel = sub(p, f.p), x = (rel[0] * Math.cos(a) - rel[1] * Math.sin(a)) * m.mpp, y = (rel[0] * Math.sin(a) + rel[1] * Math.cos(a)) * m.mpp;
      if (Math.abs(x) <= (f.w || def.w) / 2 + T * m.mpp && Math.abs(y) <= (f.h || def.h) / 2 + T * m.mpp) return { kind: "furn", id: f.id };
    }
    for (const d of m.dims) {
      const P = d.pts; if (!P || P.length < 2) continue;
      const u = unit(sub(P[P.length - 1], P[0])), n = perp(u), base = add(P[0], mul(n, +d.off || 0));
      const ss = P.map((q) => dot(sub(q, P[0]), u));
      const a = add(base, mul(u, Math.min(...ss))), b = add(base, mul(u, Math.max(...ss)));
      if (distToSeg(p, a, b) <= T + 3) return { kind: "dim", id: d.id };
    }
    for (const w of m.walls) {
      const h = halfPt(m, w);
      for (const k of ["a", "b"]) if (dist(p, w[k]) <= Math.max(h, T)) return { kind: "wall", id: w.id, part: k };
      if (distToSeg(p, w.a, w.b) <= h + T * 0.5) return { kind: "wall", id: w.id };
    }
    for (const rm of m.rooms) if (rm.pts && rm.pts.length >= 3 && inPoly(p, rm.pts)) return { kind: "room", id: rm.id };
    return null;
  }
  function inPoly(p, pts) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }

  /** Pontos de encaixe do próprio croqui: pontas e cantos das paredes. */
  function snapPoints(model) {
    const m = norm(model), out = [];
    if (!m.mpp) return out;
    for (const w of m.walls) { out.push(w.a, w.b); }
    for (const pc of wallPieces(m)) for (const q of pc.poly) out.push(q);
    for (const r of m.rooms) for (const q of r.pts || []) out.push(q);
    return out;
  }
  /** Linhas de encaixe: eixos e faces das paredes. */
  function snapLines(model) {
    const m = norm(model), out = [];
    if (!m.mpp) return out;
    for (const w of m.walls) {
      const u = unit(sub(w.b, w.a)), n = perp(u), h = halfPt(m, w);
      out.push({ a: w.a, b: w.b, axis: true, w });
      out.push({ a: add(w.a, mul(n, h)), b: add(w.b, mul(n, h)) }, { a: add(w.a, mul(n, -h)), b: add(w.b, mul(n, -h)) });
    }
    return out;
  }

  return { MM, FURN, empty, norm, geom, svg, dxf, arcPts, fmtM, newId, hit, moveAll, moveWall, moveWallEnd, setWallLength, removeItem, snapPoints, snapLines, distToSeg, segParam, wallPieces, inPoly };
})();

if (typeof module !== "undefined" && module.exports) module.exports = PLAN;
