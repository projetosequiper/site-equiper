/*
 * Croqui de planta: paredes com hachura, portas, janelas, cotas, níveis, ambientes e móveis.
 * A geometria fica em plan.js (a mesma que o motor usa para gravar no PDF e a do DXF).
 * Cada folha tem um croqui (um objeto "plan", camada "Croqui"); cada alteração é um passo do Desfazer.
 */

const PLAN_DEF = { mode: "wall", t: 0.15, align: "axis", door: "door", doorW: 0.8, winW: 1.2, chain: false, lvl: "+0,00", room: "", furn: "camaCasal", fill: "hatch", white: true, color: [0, 0, 0], snapPdf: true, denom: 0 };
const PlanCfg = Object.assign({}, PLAN_DEF, prefs.get("plan", {}) || {});
delete PlanCfg.denom;   // até a 3.36 o croqui tinha a sua escala, guardada aqui; agora a escala é uma só para o PDF
function planSaveCfg() { prefs.set("plan", PlanCfg); }

const Plan = {
  cache: new Map(),   // página -> { rev, obj: { id, m } | null }
  draft: null,        // desenho em andamento
  sel: null,          // { page, kind, id } no modo Editar
  hinge: 0, rot: 0,   // porta: lado da dobradiça · móvel: giro
  typed: "",          // comprimento digitado
  last: null,         // último ponto do mouse { page, p, raw }
  segs: new Map(),    // linhas da planta (PDF) por página: { rect, segs, loading }
  cal: null,          // calibração em andamento: { page, a }
};

const PLAN_MODES = [
  { v: "wall", label: "Parede" }, { v: "door", label: "Porta" }, { v: "window", label: "Janela" }, { v: "dim", label: "Cota" },
  { v: "lvl", label: "Nível" }, { v: "room", label: "Ambiente" }, { v: "furn", label: "Móveis" }, { v: "edit", label: "Editar" },
];
const DOOR_KINDS = [{ v: "door", label: "De abrir" }, { v: "door2", label: "Dupla" }, { v: "slide", label: "De correr" }, { v: "gap", label: "Só o vão" }];
const OP_NAMES = { door: "Porta de abrir", door2: "Porta dupla", slide: "Porta de correr", gap: "Vão", window: "Janela" };

// ------------------------------------------------------------------ o croqui da folha

function planObj(i) {
  const c = Plan.cache.get(i);
  if (c && c.rev === Doc.rev[i]) return c.obj;
  if (!c || c.rev !== Doc.rev[i]) planLoad(i);
  return c ? c.obj : null;
}
async function planLoad(i) {
  const rev = Doc.rev[i];
  const entry = { rev, obj: null, loading: true };
  const prev = Plan.cache.get(i);
  if (prev) entry.obj = prev.obj;
  Plan.cache.set(i, entry);
  try {
    const list = await Engine.call("objects", i);
    const o = list.find((x) => x.kind === "plan");
    entry.obj = o ? { id: o.id, m: PLAN.norm(o.props.m) } : null;
  } catch (e) { entry.obj = null; }
  entry.loading = false;
  return entry.obj;
}
bus.on("doc:open", () => { Plan.cache.clear(); Plan.segs.clear(); Plan.sel = null; Plan.draft = null; });
bus.on("doc:struct", () => { Plan.cache.clear(); Plan.segs.clear(); Plan.sel = null; });
bus.on("doc:pages", (pages) => { for (const i of pages) Plan.segs.delete(i); if (Tool && Tool.id === "plan") renderPanel(); });

/** Escala de um croqui novo nesta folha e de onde ela veio: a do documento (a mesma do Medir: calibrada, escolhida ou escrita na folha) ou 1:50. */
function planScaleFor(i) {
  const mpp = areaMpp(i);
  if (mpp) return { mpp, src: areaScaleLabel(i) || "" };
  return { mpp: PT_MM * 50 / 1000, src: "padrão", guess: true };
}
const planMppFor = (i) => planScaleFor(i).mpp;
function planModel(i) {
  const o = planObj(i);
  if (o) return JSON.parse(JSON.stringify(o.m));
  const sc = planScaleFor(i), m = PLAN.empty(sc.mpp), ds = areasState().scale;
  m.scale = { src: sc.src, guess: !!sc.guess, cal: ds && ds.kind === "cal" ? ds : null };
  m.st = { fill: PlanCfg.fill, white: PlanCfg.white, color: PlanCfg.color.slice() };
  return m;
}
/** Grava o croqui da folha (um passo do Desfazer). */
async function planCommit(i, m, label) {
  const o = await planLoad(i);
  let ok;
  if (o) ok = await objUpdate(i, o.id, { m });
  else ok = await objAdd(i, { kind: "plan", m, layer: "Croqui" }, label || "croqui");
  await planLoad(i);
  if (ok) logAction((label ? label[0].toUpperCase() + label.slice(1) : "Croqui") + " na folha " + (i + 1));
  if (Tool && Tool.id === "plan") renderPanel();
  return ok;
}
function planHideReal(i, hide) {
  const o = planObj(i), st = PV[i];
  if (!o || !st) return;
  const rec = st.objs.get(o.id);
  if (rec && rec.canvas) rec.canvas.style.opacity = hide ? "0.12" : "";
}

// ------------------------------------------------------------------ encaixe

/** Linhas da planta perto do ponto (pedidas ao motor aos poucos, por janelas de 240 pt). */
function planPdfSegs(i, p) {
  if (!PlanCfg.snapPdf) return [];
  const c = Plan.segs.get(i), R = 120;
  if (c && c.rect && p[0] > c.rect[0] + 20 && p[0] < c.rect[2] - 20 && p[1] > c.rect[1] + 20 && p[1] < c.rect[3] - 20) return c.segs || [];
  if (!c || !c.loading) {
    const rect = [p[0] - R, p[1] - R, p[0] + R, p[1] + R], entry = { rect: c && c.segs ? c.rect : null, segs: c ? c.segs : [], loading: true };
    Plan.segs.set(i, entry);
    Engine.call("segsNear", i, rect, 4000).then((r) => { entry.rect = rect; entry.segs = r.segs; entry.loading = false; }).catch(() => { entry.loading = false; });
  }
  return (c && c.segs) || [];
}

/**
 * Ponto com encaixe: pontas e cantos do croqui, pontas das linhas da planta, eixos e faces das paredes,
 * linhas da planta e, desenhando a partir de um ponto, ângulos de 0/45/90° (Shift força) e comprimento redondo (1 cm).
 */
function planSnap(i, raw, opt) {
  opt = opt || {};
  const tol = 9 / View.S(), m = opt.model || planModel(i);
  let best = null, bd = tol;
  const cand = (p, kind, d) => { if (d < bd) { bd = d; best = { p: [p[0], p[1]], kind }; } };
  if (m.mpp) for (const q of PLAN.snapPoints(m)) cand(q, "ponto", Math.hypot(q[0] - raw[0], q[1] - raw[1]));
  if (opt.extra) for (const q of opt.extra) cand(q, "ponto", Math.hypot(q[0] - raw[0], q[1] - raw[1]));
  const segs = planPdfSegs(i, raw);
  if (!best) for (const s of segs) { cand([s[0], s[1]], "ponta", Math.hypot(s[0] - raw[0], s[1] - raw[1])); cand([s[2], s[3]], "ponta", Math.hypot(s[2] - raw[0], s[3] - raw[1])); }
  if (best) return best;
  // ângulo a partir do ponto anterior
  const from = opt.from;
  if (from) {
    const dx = raw[0] - from[0], dy = raw[1] - from[1], L = Math.hypot(dx, dy);
    if (L > 0.5) {
      const ang = Math.atan2(dy, dx), step = Math.PI / 4, k = Math.round(ang / step), snapA = k * step;
      const diff = Math.abs(ang - snapA);
      if (opt.shift || diff < 4 * Math.PI / 180) {
        let len = L * Math.cos(diff);
        const mpp = m.mpp || planMppFor(i);
        // encaixa também numa linha (ex.: a parede termina na face de outra)
        const dir = [Math.cos(snapA), Math.sin(snapA)];
        let hitLine = null, hd = tol;
        const lines = (m.mpp ? PLAN.snapLines(m) : []).map((l) => [l.a, l.b]).concat(segs.map((s) => [[s[0], s[1]], [s[2], s[3]]]));
        for (const [a, b] of lines) {
          const e = [b[0] - a[0], b[1] - a[1]], den = dir[0] * e[1] - dir[1] * e[0];
          if (Math.abs(den) < 1e-9) continue;
          const t = ((a[0] - from[0]) * e[1] - (a[1] - from[1]) * e[0]) / den, u = ((a[0] - from[0]) * dir[1] - (a[1] - from[1]) * dir[0]) / den;
          if (u < -0.001 || u > 1.001 || t <= 0) continue;
          if (Math.abs(t - len) < hd) { hd = Math.abs(t - len); hitLine = t; }
        }
        if (hitLine != null) return { p: [from[0] + dir[0] * hitLine, from[1] + dir[1] * hitLine], kind: "linha" };
        len = Math.round(len * mpp * 100) / 100 / mpp;
        return { p: [from[0] + dir[0] * len, from[1] + dir[1] * len], kind: "ângulo" };
      }
      const mpp = m.mpp || planMppFor(i), len = Math.round(L * mpp * 100) / 100 / mpp;
      return { p: [from[0] + dx / L * len, from[1] + dy / L * len], kind: "" };
    }
  }
  // perto de uma linha (eixo/face de parede ou linha da planta)
  let lb = null, ld = tol * 0.7;
  const tryLine = (a, b, kind) => { const d = PLAN.distToSeg(raw, a, b); if (d < ld) { ld = d; const t = PLAN.segParam(raw, a, b); lb = { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], kind }; } };
  if (m.mpp) for (const l of PLAN.snapLines(m)) tryLine(l.a, l.b, l.axis ? "eixo" : "face");
  for (const s of segs) tryLine([s[0], s[1]], [s[2], s[3]], "linha");
  return lb || { p: raw.slice(), kind: "" };
}

/** Desloca uma linha com várias pontas (parede pela face): cantos em esquadria. */
function offsetPolyline(pts, d, closed) {
  const n = pts.length, out = [];
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  for (let k = 0; k < n; k++) {
    const prev = closed ? pts[(k - 1 + n) % n] : k > 0 ? pts[k - 1] : null, next = closed ? pts[(k + 1) % n] : k < n - 1 ? pts[k + 1] : null;
    const p = pts[k];
    if (!prev) { const q = nrm(p, next); out.push([p[0] + q[0] * d, p[1] + q[1] * d]); continue; }
    if (!next) { const q = nrm(prev, p); out.push([p[0] + q[0] * d, p[1] + q[1] * d]); continue; }
    const n1 = nrm(prev, p), n2 = nrm(p, next), b = [n1[0] + n2[0], n1[1] + n2[1]], bl = Math.hypot(b[0], b[1]);
    if (bl < 1e-6) { out.push([p[0] + n1[0] * d, p[1] + n1[1] * d]); continue; }
    const cos = (n1[0] * b[0] + n1[1] * b[1]) / bl, k2 = d / Math.max(0.2, cos);
    out.push([p[0] + b[0] / bl * k2, p[1] + b[1] / bl * k2]);
  }
  return out;
}

// ------------------------------------------------------------------ desenho na tela

function planDraw(i, m, extraSvg, hl) {
  let html = "";
  if (m) {
    try { html = PLAN.svg(PLAN.geom(m), rgbCss((m.st && m.st.color) || [0, 0, 0]), "plan-prev"); } catch (e) { html = ""; }
  }
  ovSet(i, "tool", html + (extraSvg || ""));
  ovSet(i, "hover", hl || "");
}
const svgDot = (p, cls) => `<circle class="${cls || "plan-snap"}" cx="${p[0]}" cy="${p[1]}" r="${4 / View.S()}"/>`;
function svgLabel(p, text) {
  const s = 11 / View.S();
  return `<text class="plan-lbl" x="${p[0] + 8 / View.S()}" y="${p[1] - 8 / View.S()}" font-size="${s}">${text}</text>`;
}

// ------------------------------------------------------------------ ferramenta

Tools.plan = {
  undoBar: { many: "croquis", one: "croqui", match: (o) => o.kind === "plan",
    after: (i) => { Plan.cache.delete(i); Plan.segs.delete(i); Plan.sel = null; Plan.draft = null; ovClear("tool"); } },
  id: "plan", label: "Croqui de planta", short: "Croqui", icon: "plan", key: "W", cursor: "cross", title: "Croqui de planta",
  enter() { Plan.draft = null; Plan.typed = ""; Plan.cal = null; const i = View.page; if (Doc.open) planLoad(i).then((o) => { planAdoptScale(i, o); if (Tool && Tool.id === "plan") renderPanel(); }); },
  leave() { planFinish(); Plan.sel = null; Plan.cal = null; ovClear("tool"); ovClear("hover"); for (let i = 0; i < Doc.count; i++) planHideReal(i, false); },
  panel() { return planPanel(); },
  hover(e, at) {
    if (!e || !at || !at.inside) { if (!Plan.draft) ovClear("hover"); return; }
    Plan.last = { page: at.page, raw: [at.x, at.y], shift: e.shiftKey };
    planHover(at.page, [at.x, at.y], e);
  },
  down(e, at) {
    if (!at || !at.inside) return null;
    return planDown(e, at);
  },
  dblclick() { if (Plan.draft) { planFinish(); return true; } return false; },
  escape() {
    if (Plan.cal) { Plan.cal = null; ovClear("tool"); renderPanel(); return true; }
    if (Plan.draft) { planFinish(); return true; }
    if (Plan.sel) { Plan.sel = null; ovClear("hover"); renderPanel(); return true; }
    return false;
  },
  rightclick(e, at) {
    if (Plan.draft) { planUndoPoint(); return true; }
    return false;
  },
  keydown(e) { return planKey(e); },
};

function planSetMode(v) {
  planFinish();
  PlanCfg.mode = v; planSaveCfg();
  Plan.sel = null; Plan.typed = ""; Plan.cal = null;
  ovClear("tool"); ovClear("hover");
  renderPanel();
}

// ---- passar o mouse: prévia do que o clique vai fazer

function planHover(i, raw, e) {
  if (Plan.cal) { planCalHover(i, raw); return; }
  const mode = PlanCfg.mode, d = Plan.draft;
  if (d && d.page !== i) return;
  if (mode === "wall" || mode === "room" || mode === "dim") {
    const from = d && d.pts.length ? (d.stage === "off" ? null : d.pts[d.pts.length - 1]) : null;
    if (d && d.stage === "off") { planDimOffsetPreview(i, raw); return; }
    const sn = planSnap(i, raw, { from, shift: e && e.shiftKey, extra: d ? d.pts : null });
    let p = sn.p;
    if (from && Plan.typed) {
      const L = parseFloat(Plan.typed.replace(",", "."));
      if (L > 0) { const m = planModel(i), dx = p[0] - from[0], dy = p[1] - from[1], l = Math.hypot(dx, dy) || 1; p = [from[0] + dx / l * L / m.mpp, from[1] + dy / l * L / m.mpp]; }
    }
    Plan.cursor = p;
    planDraftPreview(i, p, sn.kind);
    return;
  }
  if (mode === "door" || mode === "window") {
    const m = planModel(i), op = planOpAt(m, raw, mode === "window" ? "window" : PlanCfg.door, mode === "window" ? PlanCfg.winW : PlanCfg.doorW);
    if (!op) { planHideReal(i, false); planDraw(i, null, svgLabel(raw, m.walls.length ? "Passe sobre uma parede" : "Desenhe as paredes primeiro")); setCursor("cross"); return; }
    const mm = JSON.parse(JSON.stringify(m)); mm.ops.push(op);
    planHideReal(i, true);
    planDraw(i, mm, svgLabel(raw, (OP_NAMES[op.k] || "") + " " + PLAN.fmtM(op.wd) + " m" + (op.k === "door" ? " · F troca a dobradiça" : "")));
    Plan.cursorOp = op;
    return;
  }
  if (mode === "lvl") {
    const sn = planSnap(i, raw, {});
    const m = planModel(i), mm = JSON.parse(JSON.stringify(m)); mm.lvls.push({ id: "x", p: sn.p, t: PlanCfg.lvl || "+0,00" });
    planDraw(i, m.mpp ? mm : null, "");
    return;
  }
  if (mode === "furn") {
    const m = planModel(i), mm = JSON.parse(JSON.stringify(m));
    mm.furn.push({ id: "x", type: PlanCfg.furn, p: raw, rot: Plan.rot });
    planDraw(i, mm, svgLabel(raw, (PLAN.FURN[PlanCfg.furn] || {}).name + " · R gira"));
    return;
  }
  if (mode === "edit") {
    const o = planObj(i);
    if (!o) { ovClear("hover"); return; }
    const h = PLAN.hit(o.m, raw, 6 / View.S());
    setCursor(h ? (h.part ? "cross" : "move") : "");
    ovSet(i, "hover", h ? planHl(o.m, h) : "");
  }
}

/** Realce de um item (modo Editar). */
function planHl(m, h) {
  const one = PLAN.empty(m.mpp); one.st = { fill: "none", white: false, color: [0, 0, 0] };
  const pick = (key) => m[key].filter((x) => x.id === h.id);
  if (h.kind === "wall") { one.walls = pick("walls"); }
  else if (h.kind === "op") { const o = pick("ops")[0]; one.ops = [o]; one.walls = m.walls.filter((w) => o && w.id === o.w); }
  else if (h.kind === "dim") one.dims = pick("dims");
  else if (h.kind === "lvl") one.lvls = pick("lvls");
  else if (h.kind === "room") one.rooms = pick("rooms");
  else if (h.kind === "furn") one.furn = pick("furn");
  let svg = "";
  try { svg = PLAN.svg(PLAN.geom(one), "#1f6fe5", "plan-hl"); } catch (e) { /* segue */ }
  if (h.kind === "room") { const r = pick("rooms")[0]; if (r) svg += `<polygon class="plan-room" points="${r.pts.map((q) => q.join(",")).join(" ")}"/>`; }
  if (h.kind === "wall") { const w = pick("walls")[0]; if (w) svg += svgDot(w.a, "plan-grip") + svgDot(w.b, "plan-grip"); }
  return svg;
}

/** Porta/janela que o clique colocaria sob o ponto (na parede mais próxima). */
function planOpAt(m, raw, kind, wd) {
  if (!m.mpp) return null;
  let best = null, bd = Infinity;
  for (const w of m.walls) {
    const h = w.t / m.mpp / 2, d = PLAN.distToSeg(raw, w.a, w.b);
    if (d > h + 10 / View.S() || d >= bd) continue;
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (L < wd / m.mpp + 0.5) continue;
    bd = d; best = { w, L };
  }
  if (!best) return null;
  const { w, L } = best, u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L];
  const half = wd / m.mpp / 2;
  let s = (raw[0] - w.a[0]) * u[0] + (raw[1] - w.a[1]) * u[1];
  s = Math.max(half, Math.min(L - half, s));
  // encaixa em 5 cm a partir da ponta
  s = (Math.round((s - half) * m.mpp / 0.05) * 0.05) / m.mpp + half;
  const cr = u[0] * (raw[1] - w.a[1]) - u[1] * (raw[0] - w.a[0]);
  return { id: PLAN.newId(), w: w.id, s, wd, k: kind, side: cr >= 0 ? 1 : -1, hinge: Plan.hinge };
}

function planDraftPreview(i, p, kind) {
  const mode = PlanCfg.mode, d = Plan.draft, m = planModel(i);
  let extra = "";
  const pts = d ? d.pts.concat([p]) : [p];
  if (mode === "wall" && d) {
    const mm = planWithDraft(m, pts, false);
    planHideReal(i, true);
    const a = d.pts[d.pts.length - 1], L = Math.hypot(p[0] - a[0], p[1] - a[1]) * m.mpp;
    extra += svgDot(p) + svgLabel(p, PLAN.fmtM(L) + " m" + (Plan.typed ? " (digitado: " + Plan.typed + ")" : "") + (kind ? " · " + kind : ""));
    planDraw(i, mm, extra);
    return;
  }
  if (mode === "room" && d) {
    extra += `<polygon class="plan-room" points="${pts.map((q) => q.join(",")).join(" ")}"/>` + svgDot(p);
    if (pts.length >= 3) {
      let A = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; A += a[0] * b[1] - b[0] * a[1]; }
      extra += svgLabel(p, PLAN.fmtM(Math.abs(A / 2) * m.mpp * m.mpp) + " m²");
    }
    planDraw(i, null, extra);
    return;
  }
  if (mode === "dim" && d) {
    const mm = PLAN.empty(m.mpp); mm.dims.push({ id: "x", pts, off: -18 / View.S() });
    planDraw(i, mm, svgDot(p));
    return;
  }
  planDraw(i, null, svgDot(p) + (kind ? svgLabel(p, kind) : ""));
}

/** Modelo com as paredes do desenho em andamento (alinhadas pelo eixo ou por uma das faces). */
function planWithDraft(m, pts, closed) {
  const mm = JSON.parse(JSON.stringify(m)), t = PlanCfg.t, h = t / mm.mpp / 2;
  let axis = pts;
  if (PlanCfg.align !== "axis" && pts.length >= 2) axis = offsetPolyline(pts, PlanCfg.align === "left" ? -h : h, closed);
  const n = axis.length;
  for (let k = 1; k < n; k++) if (Math.hypot(axis[k][0] - axis[k - 1][0], axis[k][1] - axis[k - 1][1]) > 0.5) mm.walls.push({ id: PLAN.newId(), a: axis[k - 1].slice(), b: axis[k].slice(), t });
  if (closed && n > 2) mm.walls.push({ id: PLAN.newId(), a: axis[n - 1].slice(), b: axis[0].slice(), t });
  return mm;
}

/** Cota quase horizontal ou quase vertical (até 12°) mede só nessa direção. */
function planDimAx(P) {
  const a = P[0], b = P[P.length - 1], ang = Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0])) * 180 / Math.PI;
  if (ang < 12 || ang > 168) return { ax: "h" };
  if (Math.abs(ang - 90) < 12) return { ax: "v" };
  return {};
}
function planDimOffsetPreview(i, raw) {
  const d = Plan.draft, m = planModel(i), P = d.pts, a = P[0], b = P[P.length - 1], ax = planDimAx(P).ax;
  let u = [b[0] - a[0], b[1] - a[1]];
  if (ax === "h") u = [u[0] < 0 ? -1 : 1, 0]; else if (ax === "v") u = [0, u[1] < 0 ? -1 : 1];
  const L = Math.hypot(u[0], u[1]) || 1, n = [-u[1] / L, u[0] / L];
  d.off = (raw[0] - a[0]) * n[0] + (raw[1] - a[1]) * n[1];
  const mm = PLAN.empty(m.mpp); mm.dims.push(Object.assign({ id: "x", pts: P, off: d.off }, planDimAx(P)));
  planDraw(i, mm, "");
}

// ---- clique

function planDown(e, at) {
  const i = at.page, raw = [at.x, at.y], mode = PlanCfg.mode;
  if (Plan.cal) { planCalClick(i, raw); return { up() {} }; }
  if (mode === "edit") return planEditDown(e, i, raw);
  const m = planModel(i);
  if (!m.mpp) { toast("Escolha a escala do croqui no painel."); return null; }
  if (mode === "wall" || mode === "room" || mode === "dim") {
    let d = Plan.draft;
    if (d && d.page !== i) { planFinish(); d = null; }
    if (d && d.stage === "off") { planFinish(); return { up() {} }; }
    const p = Plan.cursor && Plan.last && Plan.last.page === i ? Plan.cursor : planSnap(i, raw, { from: d ? d.pts[d.pts.length - 1] : null, shift: e.shiftKey }).p;
    if (!d) { Plan.draft = d = { page: i, pts: [p.slice()] }; Plan.typed = ""; planDraftPreview(i, p, ""); return { up() {} }; }
    // clicou no primeiro ponto: fecha
    if (d.pts.length >= 2 && Math.hypot(p[0] - d.pts[0][0], p[1] - d.pts[0][1]) < 6 / View.S() && mode !== "dim") { d.closed = true; planFinish(); return { up() {} }; }
    const last = d.pts[d.pts.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.5) return { up() {} };
    d.pts.push(p.slice()); Plan.typed = "";
    if (mode === "dim" && !PlanCfg.chain && d.pts.length === 2) { d.stage = "off"; planDimOffsetPreview(i, raw); }
    else planDraftPreview(i, p, "");
    return { up() {} };
  }
  if (mode === "door" || mode === "window") {
    const op = planOpAt(m, raw, mode === "window" ? "window" : PlanCfg.door, mode === "window" ? PlanCfg.winW : PlanCfg.doorW);
    if (!op) { toast(m.walls.length ? "Clique em cima de uma parede do croqui." : "Desenhe as paredes primeiro (modo Parede)."); return null; }
    m.ops.push(op);
    planCommit(i, m, mode === "window" ? "janela" : "porta").then(() => planHideReal(i, false));
    return { up() {} };
  }
  if (mode === "lvl") {
    const p = planSnap(i, raw, {}).p;
    m.lvls.push({ id: PLAN.newId(), p, t: PlanCfg.lvl || "+0,00" });
    planCommit(i, m, "nível").then(() => ovClear("tool"));
    return { up() {} };
  }
  if (mode === "furn") {
    m.furn.push({ id: PLAN.newId(), type: PlanCfg.furn, p: raw, rot: Plan.rot });
    planCommit(i, m, "móvel").then(() => ovClear("tool"));
    return { up() {} };
  }
  return null;
}

/** Termina o desenho em andamento e grava. */
function planFinish() {
  const d = Plan.draft;
  Plan.draft = null; Plan.typed = "";
  if (!d) return;
  const i = d.page, m = planModel(i), mode = PlanCfg.mode;
  ovClear("tool"); ovClear("hover");
  planHideReal(i, false);
  if (mode === "wall" && d.pts.length >= 2) { planCommit(i, planWithDraft(m, d.pts, !!d.closed), "parede"); return; }
  if (mode === "room" && d.pts.length >= 3) {
    const name = (PlanCfg.room || "").trim();
    m.rooms.push({ id: PLAN.newId(), pts: d.pts, name });
    planCommit(i, m, "ambiente");
    return;
  }
  if (mode === "dim" && d.pts.length >= 2) {
    if (d.off == null) { d.stage = "off"; d.off = -18 / View.S(); }
    m.dims.push(Object.assign({ id: PLAN.newId(), pts: d.pts, off: d.off }, planDimAx(d.pts)));
    planCommit(i, m, "cota");
  }
}
function planUndoPoint() {
  const d = Plan.draft;
  if (!d) return;
  if (d.stage === "off") { d.stage = null; d.pts.pop(); }
  else if (d.pts.length > 1) d.pts.pop();
  else { Plan.draft = null; ovClear("tool"); planHideReal(d.page, false); return; }
  if (Plan.last) planHover(d.page, Plan.last.raw, null);
}

// ---- teclado: comprimento digitado, Enter, Backspace, F, R, Delete

function planKey(e) {
  const k = e.key, d = Plan.draft;
  if (d && PlanCfg.mode === "wall") {
    if (/^[0-9]$/.test(k) || ((k === "," || k === ".") && !/[,.]/.test(Plan.typed))) { Plan.typed += k === "." ? "," : k; planRefresh(); return true; }
    if (k === "Backspace") { if (Plan.typed) Plan.typed = Plan.typed.slice(0, -1); else planUndoPoint(); planRefresh(); return true; }
    if (k === "Enter") {
      if (Plan.typed && Plan.cursor) { d.pts.push(Plan.cursor.slice()); Plan.typed = ""; planRefresh(); return true; }
      planFinish(); return true;
    }
  }
  if (d && k === "Enter") { planFinish(); return true; }
  if (d && k === "Backspace") { planUndoPoint(); return true; }
  const lower = k.toLowerCase();
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (lower === "f" && (PlanCfg.mode === "door")) { Plan.hinge = Plan.hinge ? 0 : 1; planRefresh(); return true; }
    if (lower === "r" && PlanCfg.mode === "furn") { Plan.rot = (Plan.rot + 90) % 360; planRefresh(); return true; }
    if (lower === "r" && Plan.sel && Plan.sel.kind === "furn") { planEditSel((it) => { it.rot = ((it.rot || 0) + 90) % 360; }); return true; }
    if ((k === "Delete" || k === "Backspace") && Plan.sel) { planDeleteSel(); return true; }
  }
  return false;
}
function planRefresh() { if (Plan.last) planHover(Plan.last.page, Plan.last.raw, { shiftKey: Plan.last.shift }); }

// ---- Editar: arrastar e escolher itens

function planEditDown(e, i, raw) {
  const o = planObj(i);
  if (!o) return null;
  const h = PLAN.hit(o.m, raw, 6 / View.S());
  if (!h) { if (Plan.sel) { Plan.sel = null; ovClear("hover"); renderPanel(); } return null; }
  Plan.sel = { page: i, kind: h.kind, id: h.id };
  renderPanel();
  const base = o.m;
  let cur = null;
  planHideReal(i, true);
  return {
    move(ev) {
      const p = ptOn(i, ev), dx = p[0] - raw[0], dy = p[1] - raw[1];
      const m = JSON.parse(JSON.stringify(base));
      if (h.kind === "wall" && h.part) {
        const w = m.walls.find((x) => x.id === h.id), other = h.part === "a" ? w.b : w.a;
        const sn = planSnap(i, p, { from: other, shift: ev.shiftKey, model: planWithoutWall(base, h.id) });
        PLAN.moveWallEnd(m, h.id, h.part, sn.p);
      } else if (h.kind === "wall") {
        const w = base.walls.find((x) => x.id === h.id), u = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(u[0], u[1]) || 1, n = [-u[1] / L, u[0] / L];
        // a parede anda de lado (as vizinhas acompanham); com Shift anda livre
        const k = ev.shiftKey ? null : dx * n[0] + dy * n[1];
        const mpp = base.mpp, kk = k == null ? null : Math.round(k * mpp * 100) / 100 / mpp;
        PLAN.moveWall(m, h.id, kk == null ? dx : n[0] * kk, kk == null ? dy : n[1] * kk);
      } else if (h.kind === "op") {
        const op = m.ops.find((x) => x.id === h.id), w = m.walls.find((x) => x.id === op.w);
        const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], half = op.wd / m.mpp / 2;
        let s = (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1];
        s = Math.max(half, Math.min(L - half, s));
        op.s = (Math.round((s - half) * m.mpp / 0.05) * 0.05) / m.mpp + half;
      } else if (h.kind === "dim") {
        const dm = m.dims.find((x) => x.id === h.id), P = dm.pts, a = P[0], b = P[P.length - 1];
        let u = [b[0] - a[0], b[1] - a[1]];
        if (dm.ax === "h") u = [u[0] < 0 ? -1 : 1, 0]; else if (dm.ax === "v") u = [0, u[1] < 0 ? -1 : 1];
        const L = Math.hypot(u[0], u[1]) || 1;
        dm.off = (p[0] - a[0]) * (-u[1] / L) + (p[1] - a[1]) * (u[0] / L);
      } else if (h.kind === "lvl") { const lv = m.lvls.find((x) => x.id === h.id); lv.p = planSnap(i, p, {}).p; }
      else if (h.kind === "room") { const r = m.rooms.find((x) => x.id === h.id); r.pts = r.pts.map((q) => [q[0] + dx, q[1] + dy]); }
      else if (h.kind === "furn") { const f = m.furn.find((x) => x.id === h.id); const f0 = base.furn.find((x) => x.id === h.id); f.p = [f0.p[0] + dx, f0.p[1] + dy]; }
      cur = m;
      planDraw(i, m, "", planHl(m, h));
    },
    up(ev, moved) {
      if (!moved || !cur) { planHideReal(i, false); ovClear("tool"); ovSet(i, "hover", planHl(base, h)); return; }
      planCommit(i, cur, "croqui alterado").then(() => { planHideReal(i, false); ovClear("tool"); const o2 = planObj(i); ovSet(i, "hover", o2 ? planHl(o2.m, h) : ""); });
    },
    cancel() { planHideReal(i, false); ovClear("tool"); },
  };
}
function planWithoutWall(m, id) { const mm = JSON.parse(JSON.stringify(m)); mm.walls = mm.walls.filter((w) => w.id !== id); return mm; }

function planSelItem() {
  const s = Plan.sel;
  if (!s) return null;
  const o = planObj(s.page);
  if (!o) return null;
  const key = { wall: "walls", op: "ops", dim: "dims", lvl: "lvls", room: "rooms", furn: "furn" }[s.kind];
  return { o, item: o.m[key].find((x) => x.id === s.id) };
}
function planEditSel(fn, label) {
  const s = Plan.sel, r = planSelItem();
  if (!r || !r.item) return;
  const m = JSON.parse(JSON.stringify(r.o.m));
  const key = { wall: "walls", op: "ops", dim: "dims", lvl: "lvls", room: "rooms", furn: "furn" }[s.kind];
  const it = m[key].find((x) => x.id === s.id);
  if (fn(it, m) === false) return;
  planCommit(s.page, m, label || "croqui alterado").then(() => { const o2 = planObj(s.page); ovSet(s.page, "hover", o2 ? planHl(o2.m, s) : ""); });
}
function planDeleteSel() {
  const s = Plan.sel, r = planSelItem();
  if (!r) return;
  const m = JSON.parse(JSON.stringify(r.o.m));
  PLAN.removeItem(m, s.kind, s.id);
  Plan.sel = null; ovClear("hover");
  planCommit(s.page, m, "item do croqui excluído");
}

// ------------------------------------------------------------------ painel

function planFurnTile(key, on) {
  const def = PLAN.FURN[key], mpp = Math.max(def.w, def.h) * 1.3 / 40;
  const m = PLAN.empty(mpp); m.furn.push({ id: "t", type: key, p: [22, 22], rot: 0 });
  let svg = "";
  try { svg = PLAN.svg(PLAN.geom(m), "currentColor"); } catch (e) { /* segue */ }
  return el("button", { class: "brush" + (on ? " on" : ""), title: def.name + " (" + PLAN.fmtM(def.w) + " × " + PLAN.fmtM(def.h) + " m)", "aria-label": def.name, onclick: () => { PlanCfg.furn = key; planSaveCfg(); renderPanel(); } },
    [el("span", { class: "brush-ico", html: `<svg viewBox="0 0 44 44" style="height:34px">${svg.replace(/vector-effect:none/g, "")}</svg>` }), el("span", { text: def.name.replace(/ \/.*$/, "") })]);
}

// ------------------------------------------------------------------ escala: a mesma do Medir e das outras ferramentas

/**
 * Escolher ou calibrar a escala aqui muda a do PDF (a do Medir), e o que está em escala acompanha: o croqui (no mesmo lugar
 * na folha, com as cotas e as áreas recalculadas), as medidas, os equipamentos dos carimbos e o circuito de água quente.
 */
async function planSetDocScale(i, scale, msg) {
  const before = surveySnapshot();
  areasState().scale = scale;
  await areasScaleChanged(before, msg);
  // croqui que não precisou mudar (já estava nessa escala): guarda nele a calibração, para valer ao reabrir o PDF
  Plan.cache.clear();
  const o = await planLoad(i), now = areaMpp(i), mark = docScaleMark(i);
  if (o && now && (Math.abs(now / o.m.mpp - 1) > 1e-6 || JSON.stringify((o.m.scale && o.m.scale.cal) || null) !== JSON.stringify(mark.cal))) {
    const m = JSON.parse(JSON.stringify(o.m)); m.mpp = now; m.scale = mark;
    await planCommit(i, m, "escala do croqui");
  }
  if (Tool && Tool.id === "plan") renderPanel();
}
function planSetScale(i, mpp) {
  const denom = Math.round(mpp * 1000 / PT_MM);
  if (SCALES.includes(denom) && Math.abs(PT_MM * denom / 1000 / mpp - 1) < 1e-9) return planSetDocScale(i, { kind: "scale", denom }, `Escala 1:${denom}.`);
  const written = areaScaleFromPage(i);
  return planSetDocScale(i, { kind: "cal", mpp, label: "≈ 1:" + denom, page: i, ratio: written ? mpp / (PT_MM * written / 1000) : null }, `Escala calibrada: ≈ 1:${denom}.`);
}
/** Ao abrir um PDF com croqui calibrado, a calibração guardada nele volta a valer para o documento (Medir e as outras ferramentas). */
function planAdoptScale(i, o) {
  const st = areasState(), c = o && o.m.scale && o.m.scale.cal;
  if (!c || st.scale || st.items.length) return;
  st.scale = { kind: "cal", mpp: c.mpp || o.m.mpp, label: c.label || "≈ 1:" + Math.round(o.m.mpp * 1000 / PT_MM), page: c.page != null ? c.page : i, ratio: c.ratio || null };
}
function planCalStart() {
  if (Plan.cal) { Plan.cal = null; ovClear("tool"); renderPanel(); return; }
  planFinish();
  Plan.cal = { page: -1, a: null };
  Plan.sel = null;
  toast("Clique no começo e no fim de uma medida conhecida (ex.: uma cota).", { ms: 6000 });
  renderPanel();
}
function planCalHover(i, raw) {
  const sn = planSnap(i, raw, {}), p = sn.p, c = Plan.cal;
  if (!c.a || c.page !== i) { ovSet(i, "tool", svgDot(p) + svgLabel(p, "começo da medida" + (sn.kind ? " · " + sn.kind : ""))); return; }
  const L = Math.hypot(p[0] - c.a[0], p[1] - c.a[1]) * planModel(i).mpp;
  ovSet(i, "tool", `<line class="m-draw" x1="${c.a[0]}" y1="${c.a[1]}" x2="${p[0]}" y2="${p[1]}"/>` + svgDot(c.a) + svgDot(p) + svgLabel(p, PLAN.fmtM(L) + " m na escala atual" + (sn.kind ? " · " + sn.kind : "")));
}
async function planCalClick(i, raw) {
  const p = planSnap(i, raw, {}).p, c = Plan.cal;
  if (!c.a || c.page !== i) { Plan.cal = { page: i, a: p }; return; }
  Plan.cal = null;
  ovClear("tool");
  const d = Math.hypot(p[0] - c.a[0], p[1] - c.a[1]);
  if (d < 2) { renderPanel(); return; }
  const t = await promptText({ title: "Calibrar a escala", label: "Comprimento real dessa medida (em metros)", value: "", okLabel: "Calibrar", text: "Ex.: 3,50" });
  const L = parseBR(String(t || "").replace(/\s*m$/i, ""));
  if (!(L > 0)) { renderPanel(); return; }
  const mpp = L / d, written = areaScaleFromPage(i), denom = Math.round(mpp * 1000 / PT_MM);
  await planSetDocScale(i, { kind: "cal", mpp, label: "≈ 1:" + denom, page: i, ratio: written ? mpp / (PT_MM * written / 1000) : null }, `Escala calibrada: ≈ 1:${denom}.`);
}

function planPanel() {
  const i = View.page, o = Doc.open ? planObj(i) : null, mode = PlanCfg.mode, set = (k, v) => { PlanCfg[k] = v; planSaveCfg(); renderPanel(); };
  // a escala é uma só para o PDF: a mesma do Medir, dos carimbos de equipamento e das outras ferramentas
  const sc = o ? { mpp: o.m.mpp, src: (o.m.scale && o.m.scale.src) || "", guess: !!(o.m.scale && o.m.scale.guess) } : (Doc.open ? planScaleFor(i) : { mpp: PT_MM * 50 / 1000, src: "padrão" });
  const denom = sc.mpp ? Math.round(sc.mpp * 1000 / PT_MM) : 50;
  const scaleSel = el("select", { class: "field", "aria-label": "Escala da folha" }, SCALES.map((s) => el("option", { value: s, text: "1:" + s })));
  if (!SCALES.includes(denom)) scaleSel.prepend(el("option", { value: denom, text: "≈ 1:" + denom }));
  scaleSel.value = String(denom);
  scaleSel.addEventListener("change", async () => {
    const v = +scaleSel.value;
    if (o && !(await confirmDialog("Mudar a escala?", "O croqui continua do mesmo tamanho na folha; mudam as medidas (cotas, áreas) e a espessura das paredes. A escala é uma só para o PDF: o Medir, os equipamentos em escala e as outras ferramentas acompanham.", "Mudar a escala"))) { renderPanel(); return; }
    planSetDocScale(i, { kind: "scale", denom: v }, `Escala 1:${v}.`);
  });
  const scaleRows = [el("div", { class: "row" }, [scaleSel, sc.src ? el("span", { class: "unit", text: sc.src }) : null])];
  if (sc.guess && !o) scaleRows.push(el("p", { class: "hint", html: "Não achei a escala escrita na folha: usando 1:50. Escolha a escala certa ou <b>calibre</b> numa medida conhecida." }));
  scaleRows.push(el("div", { class: "row" }, [P_.btn(Plan.cal ? "Clique nos 2 pontos…" : "Calibrar com uma medida", "ruler", planCalStart, "grow" + (Plan.cal ? " on" : ""))]));
  const md = Doc.open ? areaMpp(i) : null;
  if (o && md && Math.abs(md / o.m.mpp - 1) > 0.005) scaleRows.push(el("p", { class: "hint warn", html: `O Medir está em ${esc(areaScaleLabel(i) || "outra escala")} e este croqui em ≈ 1:${denom}.` }),
    el("div", { class: "row" }, [P_.btn("Usar a do Medir", "", () => planSetScale(i, md), "grow"), P_.btn("Usar a do croqui", "", () => planSetScale(i, o.m.mpp), "grow")]));
  const nodes = [];
  nodes.push(P_.sec(null, [P_.hint("Desenhe um croqui em escala por cima da planta ou numa folha em branco. Cada clique entra no <b>Desfazer</b> (<kbd>Ctrl+Z</kbd>). Fica na camada <b>Croqui</b>.")]));
  nodes.push(P_.sec("Escala", scaleRows));
  nodes.push(P_.sec("Desenhar", [el("div", { class: "brush-grid" }, PLAN_MODES.map((md) => el("button", { class: "brush plan-mode" + (mode === md.v ? " on" : ""), "aria-pressed": String(mode === md.v), onclick: () => planSetMode(md.v) }, [el("span", { text: md.label })])))]));

  if (mode === "wall") {
    nodes.push(P_.sec("Parede", [
      P_.seg([0.1, 0.12, 0.15, 0.2, 0.25].map((v) => ({ v, label: PLAN.fmtM(v) })), PlanCfg.t, (v) => set("t", v)),
      el("div", { class: "row" }, [P_.num(PlanCfg.t, { min: 0.02, max: 2, step: 0.01, unit: "m de espessura", label: "Espessura", onChange: (v) => set("t", v) })]),
      P_.seg([{ v: "axis", label: "Pelo eixo" }, { v: "left", label: "Face esq." }, { v: "right", label: "Face dir." }], PlanCfg.align, (v) => set("align", v)),
      P_.hint("Clique ponto a ponto. Para dar a medida, <b>digite o comprimento</b> (ex.: 4,20) e <kbd>Enter</kbd>. <kbd>Shift</kbd> trava em 0°/45°/90°. Termine com <kbd>Enter</kbd>, duplo clique ou <kbd>Esc</kbd>; clicar no primeiro ponto fecha o contorno. <kbd>Backspace</kbd> ou botão direito volta um ponto. As paredes que se encontram se juntam sozinhas (L, T e cruz)."),
    ]));
  } else if (mode === "door") {
    nodes.push(P_.sec("Porta", [
      P_.seg(DOOR_KINDS, PlanCfg.door, (v) => set("door", v)),
      P_.seg([0.6, 0.7, 0.8, 0.9, 1.2].map((v) => ({ v, label: PLAN.fmtM(v) })), PlanCfg.doorW, (v) => set("doorW", v)),
      el("div", { class: "row" }, [P_.num(PlanCfg.doorW, { min: 0.3, max: 6, step: 0.05, unit: "m de largura", label: "Largura", onChange: (v) => set("doorW", v) })]),
      P_.hint("Passe sobre uma parede e clique: a porta abre o vão sozinha. Ela abre para o lado onde está o mouse; <kbd>F</kbd> troca a dobradiça."),
    ]));
  } else if (mode === "window") {
    nodes.push(P_.sec("Janela", [
      P_.seg([0.6, 1.0, 1.2, 1.5, 2.0].map((v) => ({ v, label: PLAN.fmtM(v) })), PlanCfg.winW, (v) => set("winW", v)),
      el("div", { class: "row" }, [P_.num(PlanCfg.winW, { min: 0.3, max: 8, step: 0.05, unit: "m de largura", label: "Largura", onChange: (v) => set("winW", v) })]),
      P_.hint("Passe sobre uma parede e clique para pôr a janela."),
    ]));
  } else if (mode === "dim") {
    nodes.push(P_.sec("Cota", [
      P_.seg([{ v: false, label: "Simples" }, { v: true, label: "Em cadeia" }], !!PlanCfg.chain, (v) => set("chain", v)),
      P_.hint(PlanCfg.chain ? "Clique os pontos em sequência; termine com <kbd>Enter</kbd> ou duplo clique e, depois, leve o mouse para afastar a cota e clique." : "Clique o primeiro e o segundo ponto, leve o mouse para afastar a cota e clique. Os pontos encaixam nas pontas e cantos das paredes e nas linhas da planta."),
    ]));
  } else if (mode === "lvl") {
    const f = el("input", { class: "field", type: "text", maxlength: 12, value: PlanCfg.lvl, "aria-label": "Nível", placeholder: "+0,15" });
    f.addEventListener("input", () => { PlanCfg.lvl = f.value; planSaveCfg(); });
    nodes.push(P_.sec("Nível", [f, P_.hint("Escreva o nível (ex.: +0,15 ou −0,30) e clique onde ele fica.")]));
  } else if (mode === "room") {
    const f = el("input", { class: "field", type: "text", maxlength: 40, value: PlanCfg.room, "aria-label": "Nome do ambiente", placeholder: "Ex.: Sala, Cozinha, Suíte" });
    f.addEventListener("input", () => { PlanCfg.room = f.value; planSaveCfg(); });
    nodes.push(P_.sec("Ambiente", [f, P_.hint("Clique os cantos do ambiente (encaixam nos cantos das paredes) e termine com <kbd>Enter</kbd>, duplo clique ou clicando no primeiro canto. O nome e a área (m²) entram no meio.")]));
  } else if (mode === "furn") {
    nodes.push(P_.sec("Móveis e louças", [el("div", { class: "brush-grid" }, Object.keys(PLAN.FURN).map((k) => planFurnTile(k, PlanCfg.furn === k))),
      P_.hint("Clique para pôr, no tamanho real. <kbd>R</kbd> gira 90°. Depois, no modo <b>Editar</b>, dá para mover, girar e mudar as medidas.")]));
  } else if (mode === "edit") {
    nodes.push(planEditPanel());
  }

  // aparência e arquivo
  const st = o ? o.m.st : { fill: PlanCfg.fill, white: PlanCfg.white, color: PlanCfg.color };
  const setSt = (k, v) => {
    PlanCfg[k] = v; planSaveCfg();
    if (o) { const m = JSON.parse(JSON.stringify(o.m)); m.st = Object.assign({}, m.st, { [k]: v }); planCommit(i, m, "aparência do croqui"); } else renderPanel();
  };
  nodes.push(P_.sec("Aparência das paredes", [
    P_.seg([{ v: "hatch", label: "Hachura" }, { v: "solid", label: "Cheia" }, { v: "none", label: "Vazia" }], st.fill, (v) => setSt("fill", v)),
    P_.check("Cobrir o que está embaixo", st.white !== false, (v) => setSt("white", v), "As paredes ficam com fundo branco por cima da planta."),
    P_.swatches(PALETTE, st.color, (c) => setSt("color", c)),
  ]));
  nodes.push(P_.sec(null, [P_.check("Encaixar nas linhas da planta", PlanCfg.snapPdf, (v) => set("snapPdf", v), "Os cliques puxam para as pontas e linhas do desenho do PDF.")]));
  if (o) nodes.push(P_.sec("Arquivo", [
    P_.btn("Exportar o croqui em DXF (AutoCAD)", "save", () => planExportDxf(i)),
    P_.btn("Apagar o croqui desta folha", "trash", async () => {
      if (!(await confirmDialog("Apagar o croqui da folha " + (i + 1) + "?", "Paredes, portas, cotas e tudo do croqui desta folha saem. Dá para voltar com Ctrl+Z.", "Apagar", true))) return;
      await objDelete(i, [o.id]); Plan.sel = null; await planLoad(i); renderPanel();
    }, "danger"),
  ]));
  return nodes;
}

function planEditPanel() {
  const r = planSelItem();
  if (!r || !r.item) return P_.sec("Editar", [P_.hint("Clique numa parede, porta, janela, cota, nível, ambiente ou móvel para escolher. Arraste para mover: a parede anda de lado e as vizinhas acompanham; arraste a <b>ponta</b> da parede para esticar. <kbd>Delete</kbd> exclui o escolhido.")]);
  const s = Plan.sel, it = r.item, m = r.o.m, rows = [];
  const del = P_.btn("Excluir", "trash", () => planDeleteSel(), "danger");
  if (s.kind === "wall") {
    const L = Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1]) * m.mpp;
    rows.push(el("div", { class: "row" }, [P_.num(Math.round(it.t * 100) / 100, { min: 0.02, max: 2, step: 0.01, unit: "m de espessura", label: "Espessura", onChange: (v) => planEditSel((w) => { w.t = v; }) })]));
    rows.push(el("div", { class: "row" }, [P_.num(Math.round(L * 100) / 100, { min: 0.05, max: 500, step: 0.01, unit: "m de comprimento", label: "Comprimento", onChange: (v) => planEditSel((w, mm) => { PLAN.setWallLength(mm, w.id, v); }) })]));
    rows.push(P_.hint("O comprimento muda pela ponta final; as paredes ligadas nela acompanham."));
    return P_.sec("Parede", [...rows, del]);
  }
  if (s.kind === "op") {
    const isDoor = it.k !== "window";
    if (isDoor) rows.push(P_.seg(DOOR_KINDS, it.k, (v) => planEditSel((x) => { x.k = v; })));
    rows.push(el("div", { class: "row" }, [P_.num(it.wd, { min: 0.3, max: 8, step: 0.05, unit: "m de largura", label: "Largura", onChange: (v) => planEditSel((x) => { x.wd = v; }) })]));
    if (isDoor) rows.push(el("div", { class: "row" }, [
      P_.btn("Abrir para o outro lado", "refresh", () => planEditSel((x) => { x.side = x.side === -1 ? 1 : -1; })),
      it.k === "door" ? P_.btn("Trocar a dobradiça", "refresh", () => planEditSel((x) => { x.hinge = x.hinge ? 0 : 1; })) : null,
    ]));
    return P_.sec(OP_NAMES[it.k] || "Abertura", [...rows, P_.hint("Arraste para mudar a posição na parede."), del]);
  }
  if (s.kind === "lvl") {
    const f = el("input", { class: "field", type: "text", maxlength: 12, value: it.t, "aria-label": "Nível" });
    f.addEventListener("change", () => planEditSel((x) => { x.t = f.value; }));
    return P_.sec("Nível", [f, del]);
  }
  if (s.kind === "room") {
    const f = el("input", { class: "field", type: "text", maxlength: 40, value: it.name || "", "aria-label": "Nome do ambiente" });
    f.addEventListener("change", () => planEditSel((x) => { x.name = f.value; }));
    return P_.sec("Ambiente", [f, del]);
  }
  if (s.kind === "furn") {
    const def = PLAN.FURN[it.type] || { w: 1, h: 1, name: "Móvel" };
    rows.push(el("div", { class: "row" }, [P_.num(it.w || def.w, { min: 0.1, max: 20, step: 0.01, unit: "m de largura", label: "Largura", onChange: (v) => planEditSel((x) => { x.w = v; }) })]));
    rows.push(el("div", { class: "row" }, [P_.num(it.h || def.h, { min: 0.1, max: 20, step: 0.01, unit: "m de profundidade", label: "Profundidade", onChange: (v) => planEditSel((x) => { x.h = v; }) })]));
    rows.push(P_.btn("Girar 90° (R)", "refresh", () => planEditSel((x) => { x.rot = ((x.rot || 0) + 90) % 360; })));
    return P_.sec(def.name, [...rows, del]);
  }
  return P_.sec("Cota", [P_.hint("Arraste a cota para afastar ou aproximar."), del]);
}

async function planExportDxf(i) {
  const o = await planLoad(i);
  if (!o) return;
  const txt = PLAN.dxf(o.m), bytes = new TextEncoder().encode(txt);
  const base = (Doc.name || "croqui").replace(/\.pdf$/i, "");
  const r = await saveBytesAs(bytes, base + "_croqui_folha" + (i + 1) + ".dxf", [{ description: "Desenho DXF (AutoCAD)", accept: { "application/dxf": [".dxf"] } }]);
  if (r) toast("Croqui exportado em DXF (em metros, com camadas: paredes, hachura, esquadrias, cotas…).");
}
