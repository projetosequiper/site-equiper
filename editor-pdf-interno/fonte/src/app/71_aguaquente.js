/*
 * Água quente: desenhar o circuito (boiler/aquecedor, bomba, pontos de uso e os tubos de ida e de
 * retorno, com material e bitola em cada trecho), informar os dados do apartamento e ver quanto a
 * água quente demora para chegar. A geometria e a simulação ficam em aqua.js.
 * Cada folha tem um circuito (um objeto "aq", camada "Água quente"); cada alteração é um passo do Desfazer.
 */

const AQ_DEF = { tab: "draw", mode: "eq", eq: "boilerV", role: "ida", mat: "cpvc", d: 28, ins: false, par: null, heater: "normal", vol: 200, bmat: "cpvc", bd: 22 };
const AqCfg = Object.assign({}, AQ_DEF, prefs.get("aq", {}) || {});
if (AqCfg.role !== "ret") AqCfg.role = "ida";   // na 3.35 "Banheiro" era uma opção de Tubos e ficava marcada; os tubos saíam como trajeto de banheiro
delete AqCfg.denom;   // a escala não vale para outros arquivos (era guardada até a 3.30)
function aqSaveCfg() { prefs.set("aq", AqCfg); }

const Aq = {
  cache: new Map(),   // página -> { rev, obj: { id, m } | null }
  draft: null,        // tubo em andamento: { page, role, runs: [{ d, mat, ins, pts }] }
  sel: null,          // { page, kind: "eq"|"pipe", id } no modo Editar
  rot: 0,             // giro do equipamento a pôr
  typed: "",          // comprimento digitado
  last: null,         // último ponto do mouse { page, raw, shift }
  cursor: null,       // ponto com encaixe sob o mouse
  res: null,          // { key, r } resultados da simulação
  cal: null,          // calibração em andamento: { page, a }
  point: null,        // id do ponto de uso escolhido para o teste (Dados e resultado e apresentação)
  split: false,       // Editar: o próximo clique num tubo divide ele naquele ponto
  ban: false,         // traçando o trajeto de um banheiro (registro → ducha), para a segunda simulação; não mexe em Ida/Retorno
};

const AQ_MODES = [{ v: "eq", label: "Equipamentos" }, { v: "pipe", label: "Tubos" }, { v: "edit", label: "Editar" }];
const AQ_ROLES = [{ v: "ida", label: "Ida (água quente)" }, { v: "ret", label: "Retorno" }];

const AQ_MATS = [{ v: "cpvc", label: "CPVC" }, { v: "ppr20", label: "PPR PN 20" }, { v: "ppr25", label: "PPR PN 25" }];

// ------------------------------------------------------------------ o circuito da folha

function aqObj(i) {
  const c = Aq.cache.get(i);
  if (c && c.rev === Doc.rev[i]) return c.obj;
  if (!c || c.rev !== Doc.rev[i]) aqLoad(i);
  return c ? c.obj : null;
}
async function aqLoad(i) {
  const rev = Doc.rev[i];
  const entry = { rev, obj: null, loading: true };
  const prev = Aq.cache.get(i);
  if (prev) entry.obj = prev.obj;
  Aq.cache.set(i, entry);
  try {
    const list = await Engine.call("objects", i);
    const o = list.find((x) => x.kind === "aq");
    entry.obj = o ? { id: o.id, m: AQUA.norm(o.props.m), rev } : null;
  } catch (e) { entry.obj = null; }
  entry.loading = false;
  return entry.obj;
}
bus.on("doc:open", () => { Aq.cache.clear(); Aq.sel = null; Aq.draft = null; Aq.res = null; Aq.split = false; Aq.ban = false; });
bus.on("doc:struct", () => { Aq.cache.clear(); Aq.sel = null; Aq.res = null; });
bus.on("doc:pages", () => { if (Tool && Tool.id === "agua") renderPanel(); });

/** Escala de um circuito novo e de onde ela veio: a do documento (a mesma do Medir: calibrada, escolhida ou escrita na folha) / a do croqui / 1:50. */
function aqScaleFor(i) {
  const mpp = areaMpp(i);
  if (mpp) return { mpp, src: areaScaleLabel(i) || "" };
  const po = typeof planObj === "function" ? planObj(i) : null;
  if (po && po.m && po.m.mpp) return { mpp: po.m.mpp, src: "a do croqui" };
  return { mpp: PT_MM * 50 / 1000, src: "padrão", guess: true };
}
const aqMppFor = (i) => aqScaleFor(i).mpp;
function aqModel(i) {
  const o = aqObj(i);
  if (o) return JSON.parse(JSON.stringify(o.m));
  const sc = aqScaleFor(i), m = AQUA.empty(sc.mpp), ds = areasState().scale;
  m.scale = { src: sc.src, guess: !!sc.guess, cal: ds && ds.kind === "cal" ? ds : null };
  if (AqCfg.par) m.par = Object.assign({}, m.par, AqCfg.par);
  return m;
}
/** Grava o circuito da folha (um passo do Desfazer). */
async function aqCommit(i, m, label) {
  const o = await aqLoad(i);
  let ok;
  if (o) ok = await objUpdate(i, o.id, { m });
  else if (!AQUA.isEmpty(m)) ok = await objAdd(i, { kind: "aq", m, layer: "Água quente" }, label || "água quente");
  AqCfg.par = Object.assign({}, m.par); aqSaveCfg();
  await aqLoad(i);
  if (ok && o) logAction((label ? label[0].toUpperCase() + label.slice(1) : "Água quente") + " na folha " + (i + 1));
  if (Tool && Tool.id === "agua") renderPanel();
  return ok;
}
function aqHideReal(i, hide) {
  const o = aqObj(i), st = PV[i];
  if (!o || !st) return;
  const rec = st.objs.get(o.id);
  if (rec && rec.canvas) rec.canvas.style.opacity = hide ? "0.12" : "";
}
/** Resultados da simulação do circuito da folha (guardados até o circuito mudar). */
function aqResults(i) {
  const o = aqObj(i);
  if (!o) return null;
  const key = i + ":" + o.rev + ":" + o.id;
  if (Aq.res && Aq.res.key === key) return Aq.res.r;
  let r = null;
  try { r = AQUA.results(o.m); } catch (e) { console.error(e); r = null; }
  Aq.res = { key, r };
  return r;
}

// ------------------------------------------------------------------ encaixe

/** Ponto com encaixe: equipamentos, pontas e cantos dos tubos, o meio de um tubo e, depois, o do croqui (ângulos, linhas da planta). */
function aqSnap(i, raw, opt) {
  opt = opt || {};
  const tol = 9 / View.S(), m = opt.model || aqModel(i);
  let best = null, bd = tol;
  const skip = opt.skip || [];
  const cand = (p, kind) => {
    if (skip.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3)) return;
    const d = Math.hypot(p[0] - raw[0], p[1] - raw[1]);
    if (d < bd) { bd = d; best = { p: [p[0], p[1]], kind }; }
  };
  for (const s of AQUA.snapPoints(m)) cand(s.p, s.kind);
  if (opt.extra) for (const q of opt.extra) cand(q, "ponto");
  if (best) return best;
  const np = opt.noPipe ? null : AQUA.nearPipe(m, raw, tol * 0.8);
  const ps = planSnap(i, raw, { from: opt.from, shift: opt.shift });
  if (np && (!opt.from || !ps.kind || ps.kind === "linha")) return { p: np.p, kind: "no tubo" };
  return ps;
}

// ------------------------------------------------------------------ desenho na tela

function aqDraw(i, m, extraSvg, hl) {
  let html = "";
  if (m && !AQUA.isEmpty(m)) { try { html = AQUA.svg(AQUA.geom(m), "aq-prev"); } catch (e) { html = ""; } }
  ovSet(i, "tool", html + (extraSvg || ""));
  ovSet(i, "hover", hl || "");
}
/** Realce de um item (modo Editar). */
function aqHl(m, h, withGrips) {
  if (!h) return "";
  const S = View.S();
  if (h.kind === "eq") {
    const e = m.eq.find((x) => x.id === h.id);
    if (!e) return "";
    const hh = AQUA.eqHalf(m, e), pad = 3 / S;
    return `<rect class="aq-hl" x="${e.p[0] - hh[0] - pad}" y="${e.p[1] - hh[1] - pad}" width="${2 * (hh[0] + pad)}" height="${2 * (hh[1] + pad)}" rx="${3 / S}"/>`;
  }
  const p = m.pipes.find((x) => x.id === h.id);
  if (!p) return "";
  let s = `<polyline class="aq-hl-line" points="${p.pts.map((q) => q.join(",")).join(" ")}" style="stroke-width:${AQUA.pipeW(p) + 5 / S}px"/>`;
  if (withGrips) for (const q of p.pts) s += svgDot(q, "plan-grip");
  return s;
}

// ------------------------------------------------------------------ ferramenta

Tools.agua = {
  undoBar: { many: "circuitos de água quente", one: "circuito de água quente", match: (o) => o.kind === "aq",
    after: (i) => { Aq.cache.delete(i); Aq.sel = null; Aq.draft = null; Aq.res = null; Aq.split = false; ovClear("tool"); } },
  id: "agua", label: "Água quente", short: "Água q.", icon: "water", key: "U", cursor: "cross", title: "Água quente · circulação",
  enter() { Aq.draft = null; Aq.typed = ""; Aq.cal = null; Aq.split = false; Aq.ban = false; const i = View.page; if (Doc.open) aqLoad(i).then((o) => { aqAdoptScale(i, o); if (Tool && Tool.id === "agua") renderPanel(); }); },
  leave() { aqFinish(); Aq.sel = null; Aq.split = false; Aq.ban = false; aqFbUpdate(); ovClear("tool"); ovClear("hover"); for (let i = 0; i < Doc.count; i++) aqHideReal(i, false); },
  panel() { return aqPanel(); },
  hover(e, at) {
    if (!e || !at || !at.inside) { if (!Aq.draft) { ovClear("hover"); if (AqCfg.tab === "draw" && AqCfg.mode === "eq") ovClear("tool"); } return; }
    Aq.last = { page: at.page, raw: [at.x, at.y], shift: e.shiftKey };
    aqHover(at.page, [at.x, at.y], e);
  },
  down(e, at) {
    if (!at || !at.inside) return null;
    return aqDown(e, at);
  },
  dblclick(e, at) {
    if (Aq.draft) { aqFinish(); return true; }
    // Editar: dois cliques num tubo dividem ele naquele ponto
    if (at && at.inside && !AqPres.on && !Aq.cal && AqCfg.tab === "draw" && AqCfg.mode === "edit") return aqSplitAt(at.page, [at.x, at.y], true);
    return false;
  },
  escape() {
    if (Aq.cal) { Aq.cal = null; ovClear("tool"); renderPanel(); return true; }
    if (Aq.split) { Aq.split = false; ovClear("tool"); renderPanel(); return true; }
    if (Aq.draft) { aqFinish(); return true; }
    if (Aq.ban) { Aq.ban = false; ovClear("tool"); renderPanel(); return true; }
    if (Aq.sel) { Aq.sel = null; ovClear("hover"); aqFbUpdate(); renderPanel(); return true; }
    return false;
  },
  // desenhando um tubo, o botão direito termina (igual ao Enter); Backspace volta um ponto
  rightclick() { if (Aq.draft) { aqFinish(); return true; } return false; },
  keydown(e) { return aqKey(e); },
};

function aqSetMode(v) {
  aqFinish();
  AqCfg.mode = v; AqCfg.tab = "draw"; aqSaveCfg();
  Aq.sel = null; Aq.typed = ""; Aq.split = false; Aq.ban = false;
  ovClear("tool"); ovClear("hover");
  renderPanel();
}
/** Começa a traçar o trajeto de um banheiro (do registro até a ducha), para a segunda simulação. */
function aqBanStart() {
  aqFinish();
  Aq.ban = true; Aq.sel = null; Aq.split = false; Aq.typed = ""; Aq.cal = null;
  AqCfg.tab = "draw"; AqCfg.mode = "pipe";
  ovClear("tool"); ovClear("hover");
  renderPanel();
}
function aqSetTab(v) {
  aqFinish();
  Aq.split = false; Aq.ban = false;
  AqCfg.tab = v; aqSaveCfg();
  ovClear("tool"); ovClear("hover");
  renderPanel();
}

// ---- passar o mouse

function aqHover(i, raw, e) {
  if (AqPres.on) return;
  if (Aq.cal) { aqCalHover(i, raw); return; }
  if (AqCfg.tab !== "draw") { ovClear("hover"); return; }
  const mode = AqCfg.mode, d = Aq.draft;
  if (d && d.page !== i) return;
  if (mode === "eq") {
    const m = aqModel(i), sn = aqSnap(i, raw, { model: m });
    const one = AQUA.empty(m.mpp); one.st = m.st;
    const ghost = AQUA.newEq(AqCfg.eq, sn.p, Aq.rot, aqPlaceExtra(AqCfg.eq, i));
    one.eq.push(ghost);
    Aq.cursor = sn.p;
    aqDraw(i, one, svgLabel(sn.p, AQUA.eqName(ghost, true) + " · R gira" + (sn.kind && sn.kind !== "ponto" ? " · " + sn.kind : "")));
    return;
  }
  if (mode === "pipe") {
    const from = d ? aqDraftLast(d) : null;
    const sn = aqSnap(i, raw, { from, shift: e && e.shiftKey, extra: d ? aqDraftPts(d) : null });
    let p = sn.p;
    if (from && Aq.typed) {
      const L = parseFloat(Aq.typed.replace(",", "."));
      if (L > 0) { const m = aqModel(i), dx = p[0] - from[0], dy = p[1] - from[1], l = Math.hypot(dx, dy) || 1; p = [from[0] + dx / l * L / m.mpp, from[1] + dy / l * L / m.mpp]; }
    }
    Aq.cursor = p;
    aqDraftPreview(i, p, sn.kind);
    return;
  }
  if (mode === "edit") {
    const o = aqObj(i);
    if (!o) { ovClear("hover"); return; }
    if (Aq.split) {
      // dividir: o ponto aparece em cima do tubo, encaixado no lavatório ou num canto se estiver perto
      const t = aqSplitTarget(i, raw);
      setCursor(t ? "pointer" : "");
      ovSet(i, "tool", t ? svgDot(t.p) + svgLabel(t.p, "dividir aqui" + (t.kind ? " · " + t.kind : "")) : "");
      ovSet(i, "hover", Aq.sel && Aq.sel.page === i ? aqHl(o.m, Aq.sel, Aq.sel.kind === "pipe") : "");
      return;
    }
    const h = AQUA.hit(o.m, raw, 6 / View.S());
    setCursor(h ? (h.kind === "eq" || h.vertex != null ? "move" : "pointer") : "");
    const selH = Aq.sel && Aq.sel.page === i ? aqHl(o.m, Aq.sel, Aq.sel.kind === "pipe") : "";
    ovSet(i, "hover", selH + (h && !(Aq.sel && Aq.sel.id === h.id) ? aqHl(o.m, h, false) : ""));
  }
}

/** Dados do equipamento a colocar (modelo do aquecedor, volume do boiler). */
function aqPlaceExtra(type, i) {
  // pontos de uso entram numerados: Ducha 1, Ducha 2… (o menor número livre na folha)
  if (i != null && AQUA.EQ[type].cat === "use") return { n: AQUA.nextNum(aqModel(i), type) };
  if (type === "aquecedor") return { model: AqCfg.heater || "normal" };
  if (type === "boilerV" || type === "boilerH") return { vol: AQUA.boilerSize(+AqCfg.vol || 200).vol };
  return null;
}
const aqDraftLast = (d) => { const r = d.runs[d.runs.length - 1]; return r.pts[r.pts.length - 1]; };
const aqDraftPts = (d) => d.runs.flatMap((r) => r.pts);

/** Modelo com os trechos do tubo em andamento. */
function aqWithDraft(m, d, cursor) {
  const mm = JSON.parse(JSON.stringify(m));
  d.runs.forEach((r, k) => {
    const pts = k === d.runs.length - 1 && cursor ? r.pts.concat([cursor]) : r.pts;
    if (pts.length >= 2) mm.pipes.push({ id: "draft" + k, role: d.role, mat: r.mat, d: r.d, ins: r.ins, pts: pts.map((q) => q.slice()) });
  });
  return mm;
}
function aqDraftPreview(i, p, kind) {
  const d = Aq.draft, m = aqModel(i);
  if (!d) { const t = (Aq.ban ? "clique no registro" : "") + (Aq.ban && kind ? " · " : "") + (kind || ""); aqDraw(i, null, svgDot(p) + (t ? svgLabel(p, t) : "")); return; }
  aqHideReal(i, true);
  const a = aqDraftLast(d), L = Math.hypot(p[0] - a[0], p[1] - a[1]) * m.mpp, run = d.runs[d.runs.length - 1];
  const txt = d.role === "ban" ? "registro → ducha: " + AQUA.fmt(AQUA.polyLenPt(aqDraftPts(d).concat([p])) * m.mpp) + " m" : AQUA.fmt(L) + " m · " + run.d;
  aqDraw(i, aqWithDraft(m, d, p), svgDot(p) + svgLabel(p, txt + (Aq.typed ? " (digitado: " + Aq.typed + ")" : "") + (kind ? " · " + kind : "")));
}

// ---- clique

function aqDown(e, at) {
  if (AqPres.on) return null;
  const i = at.page, raw = [at.x, at.y];
  if (Aq.cal) { aqCalClick(i, raw); return { up() {} }; }
  if (AqCfg.tab !== "draw") { toast("Para desenhar, volte para a aba Desenhar."); return null; }
  const mode = AqCfg.mode;
  if (mode === "edit") return aqEditDown(e, i, raw);
  const m = aqModel(i);
  if (!m.mpp) { toast("Escolha a escala da folha no painel."); return null; }
  if (mode === "eq") {
    const p = Aq.cursor && Aq.last && Aq.last.page === i ? Aq.cursor : aqSnap(i, raw, { model: m }).p;
    const ne = AQUA.newEq(AqCfg.eq, p, Aq.rot, aqPlaceExtra(AqCfg.eq, i));
    m.eq.push(ne);
    // o que acabou de colocar fica escolhido, com os botões de girar em cima
    aqCommit(i, m, AQUA.eqName(ne, true).toLowerCase()).then(() => { aqHideReal(i, false); ovClear("tool"); Aq.sel = { page: i, kind: "eq", id: ne.id }; aqFbUpdate(); });
    return { up() {} };
  }
  if (mode === "pipe") {
    let d = Aq.draft;
    if (d && d.page !== i) { aqFinish(); d = null; }
    const p = Aq.cursor && Aq.last && Aq.last.page === i ? Aq.cursor : aqSnap(i, raw, { from: d ? aqDraftLast(d) : null, shift: e.shiftKey }).p;
    if (!d) {
      const ban = Aq.ban;
      Aq.draft = d = { page: i, role: ban ? "ban" : AqCfg.role, runs: [{ d: ban ? AqCfg.bd : AqCfg.d, mat: ban ? AqCfg.bmat : AqCfg.mat, ins: ban ? false : !!AqCfg.ins, pts: [p.slice()] }] };
      Aq.typed = ""; aqDraftPreview(i, p, ""); renderPanel();
      return { up() {} };
    }
    const last = aqDraftLast(d);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.5) return { up() {} };
    d.runs[d.runs.length - 1].pts.push(p.slice()); Aq.typed = "";
    aqDraftPreview(i, p, "");
    return { up() {} };
  }
  return null;
}

/** Trocou bitola, material ou isolamento no meio do tubo: o trecho seguinte começa no último ponto. */
function aqDraftRestyle() {
  const d = Aq.draft;
  if (!d) return;
  const run = d.runs[d.runs.length - 1];
  // o trajeto do banheiro é um tubo só: a bitola vale para ele inteiro
  if (d.role === "ban") { Object.assign(run, { d: AqCfg.bd, mat: AqCfg.bmat }); if (Aq.last) aqHover(Aq.last.page, Aq.last.raw, { shiftKey: Aq.last.shift }); return; }
  if (run.pts.length >= 2) d.runs.push({ d: AqCfg.d, mat: AqCfg.mat, ins: !!AqCfg.ins, pts: [run.pts[run.pts.length - 1].slice()] });
  else Object.assign(run, { d: AqCfg.d, mat: AqCfg.mat, ins: !!AqCfg.ins });
  if (Aq.last) aqHover(Aq.last.page, Aq.last.raw, { shiftKey: Aq.last.shift });
}

/** Termina o tubo em andamento e grava. */
function aqFinish() {
  const d = Aq.draft;
  Aq.draft = null; Aq.typed = "";
  if (!d) return;
  const i = d.page, m = aqModel(i);
  ovClear("tool"); ovClear("hover");
  aqHideReal(i, false);
  if (d.role === "ban") {
    // trajeto do banheiro: um tubo só, numerado; fica escolhido, com o botão de simular no painel
    const pts = aqDraftPts(d).filter((q, k, all) => !k || Math.hypot(q[0] - all[k - 1][0], q[1] - all[k - 1][1]) > 0.05);
    Aq.ban = false;
    if (pts.length < 2) { if (Tool && Tool.id === "agua") renderPanel(); return; }
    const id = AQUA.newId(), num = AQUA.nextBath(m);
    m.pipes.push({ id, role: "ban", mat: d.runs[0].mat, d: d.runs[0].d, ins: false, n: num, pts, bath: {} });
    AqCfg.mode = "edit"; aqSaveCfg();
    aqCommit(i, m, "trajeto do banheiro " + num).then(() => {
      if (AqCfg.mode === "edit" && AqCfg.tab === "draw") { Aq.sel = { page: i, kind: "pipe", id }; const o2 = aqObj(i); if (o2) ovSet(i, "hover", aqHl(o2.m, Aq.sel, true)); }
      if (Tool && Tool.id === "agua") renderPanel();
    });
    return;
  }
  let n = 0;
  for (const r of d.runs) if (r.pts.length >= 2) { m.pipes.push({ id: AQUA.newId(), role: d.role, mat: r.mat, d: r.d, ins: !!r.ins, pts: r.pts }); n++; }
  if (n) aqCommit(i, m, d.role === "ret" ? "tubo de retorno" : "tubo de água quente");
  else if (Tool && Tool.id === "agua") renderPanel();
}
function aqUndoPoint() {
  const d = Aq.draft;
  if (!d) return;
  const run = d.runs[d.runs.length - 1];
  if (run.pts.length > 1) run.pts.pop();
  else if (d.runs.length > 1) { d.runs.pop(); const r = d.runs[d.runs.length - 1]; Object.assign(AqCfg, { d: r.d, mat: r.mat, ins: r.ins }); renderPanel(); }
  else { Aq.draft = null; ovClear("tool"); aqHideReal(d.page, false); renderPanel(); return; }
  if (Aq.last) aqHover(d.page, Aq.last.raw, null);
}

// ---- teclado

function aqKey(e) {
  const k = e.key, d = Aq.draft;
  if (d) {
    if (/^[0-9]$/.test(k) || ((k === "," || k === ".") && !/[,.]/.test(Aq.typed))) { Aq.typed += k === "." ? "," : k; aqRefresh(); return true; }
    if (k === "Backspace") { if (Aq.typed) Aq.typed = Aq.typed.slice(0, -1); else aqUndoPoint(); aqRefresh(); return true; }
    if (k === "Enter") {
      if (Aq.typed && Aq.cursor) { d.runs[d.runs.length - 1].pts.push(Aq.cursor.slice()); Aq.typed = ""; aqRefresh(); return true; }
      aqFinish(); return true;
    }
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const lower = k.toLowerCase();
  if (lower === "r" && Aq.sel && Aq.sel.kind === "eq") { aqRotateSel(e.shiftKey ? -90 : 90); return true; }
  if (lower === "r" && AqCfg.tab === "draw" && AqCfg.mode === "eq") { Aq.rot = (Aq.rot + (e.shiftKey ? 270 : 90)) % 360; aqRefresh(); renderPanel(); return true; }
  if ((k === "Delete" || k === "Backspace") && Aq.sel) { aqDeleteSel(); return true; }
  return false;
}
function aqRefresh() { if (Aq.last) aqHover(Aq.last.page, Aq.last.raw, { shiftKey: Aq.last.shift }); }

// ---- Editar: escolher, arrastar equipamentos e cantos dos tubos

function aqEditDown(e, i, raw) {
  const o = aqObj(i);
  if (!o) return null;
  if (Aq.split && aqSplitAt(i, raw)) return { up() {} };
  const h = AQUA.hit(o.m, raw, 6 / View.S());
  if (!h) { if (Aq.sel) { Aq.sel = null; ovClear("hover"); renderPanel(); } return null; }
  Aq.sel = { page: i, kind: h.kind, id: h.id };
  renderPanel();
  ovSet(i, "hover", aqHl(o.m, Aq.sel, h.kind === "pipe"));
  const base = o.m;
  // o que anda junto: num equipamento, as pontas de tubo em cima dele; num canto, os cantos de outros tubos no mesmo lugar
  let origin = null;
  if (h.kind === "eq") origin = base.eq.find((x) => x.id === h.id).p;
  else if (h.vertex != null) origin = base.pipes.find((x) => x.id === h.id).pts[h.vertex];
  if (!origin) return { up() {} };
  const moving = [];
  base.pipes.forEach((pp, pi) => pp.pts.forEach((q, qi) => { if (Math.hypot(q[0] - origin[0], q[1] - origin[1]) < 0.3) moving.push([pi, qi]); }));
  let cur = null;
  aqHideReal(i, true);
  return {
    move(ev) {
      const p = ptOn(i, ev);
      const m = JSON.parse(JSON.stringify(base));
      let to;
      if (h.kind === "eq") {
        const sn = aqSnap(i, [origin[0] + p[0] - raw[0], origin[1] + p[1] - raw[1]], { model: base, skip: [origin], noPipe: true });
        to = sn.kind === "tubo" ? sn.p : [origin[0] + p[0] - raw[0], origin[1] + p[1] - raw[1]];
        m.eq.find((x) => x.id === h.id).p = to;
      } else {
        const pp = base.pipes.find((x) => x.id === h.id), nb = pp.pts[h.vertex > 0 ? h.vertex - 1 : 1];
        to = aqSnap(i, p, { model: base, skip: [origin], from: nb, shift: ev.shiftKey }).p;
      }
      for (const [pi, qi] of moving) m.pipes[pi].pts[qi] = [to[0], to[1]];
      cur = m;
      aqDraw(i, m, "", aqHl(m, h, h.kind === "pipe"));
    },
    up(ev, moved) {
      if (!moved || !cur) { aqHideReal(i, false); ovClear("tool"); return; }
      aqCommit(i, cur, h.kind === "eq" ? "equipamento movido" : "tubo alterado").then(() => { aqHideReal(i, false); ovClear("tool"); const o2 = aqObj(i); ovSet(i, "hover", o2 && Aq.sel ? aqHl(o2.m, Aq.sel, Aq.sel.kind === "pipe") : ""); });
    },
    cancel() { aqHideReal(i, false); ovClear("tool"); },
  };
}
/** Onde o clique divide: o ponto em cima do tubo (de preferência o tubo escolhido), encaixado num equipamento ou canto que esteja sobre ele. */
function aqSplitTarget(i, raw) {
  const o = aqObj(i);
  if (!o) return null;
  const tol = 8 / View.S(), net = o.m.pipes.filter((p) => p.role !== "ban"), only = (list) => Object.assign({}, o.m, { pipes: list });
  const selP = Aq.sel && Aq.sel.page === i && Aq.sel.kind === "pipe" ? net.filter((p) => p.id === Aq.sel.id) : [];
  const sn = aqSnap(i, raw, { model: only(net) });
  for (const list of [selP, net]) {
    if (!list.length) continue;
    const exact = sn.kind && sn.kind !== "linha" && sn.kind !== "no tubo" ? AQUA.nearPipe(only(list), sn.p, 1.5) : null;
    const np = exact || AQUA.nearPipe(only(list), raw, tol);
    if (np) return { p: np.p, id: np.pipe.id, kind: exact ? sn.kind : "" };
  }
  return null;
}
/**
 * Divide o tubo no ponto clicado: viram dois trechos e o de depois do ponto fica escolhido, para trocar a bitola dele.
 * quiet: sem aviso quando o ponto cai na ponta (o segundo clique de um duplo clique, por exemplo).
 */
function aqSplitAt(i, raw, quiet) {
  const t = aqSplitTarget(i, raw);
  if (!t) return false;
  const o = aqObj(i), m = JSON.parse(JSON.stringify(o.m));
  const ids = AQUA.splitPipe(m, t.id, t.p);
  if (!ids) { if (!quiet) toast("Para dividir, clique no meio do tubo, não na ponta."); return true; }
  Aq.sel = { page: i, kind: "pipe", id: ids[1] };
  ovClear("tool");
  aqCommit(i, m, "tubo dividido").then(() => { const o2 = aqObj(i); if (o2 && Aq.sel) ovSet(i, "hover", aqHl(o2.m, Aq.sel, true)); });
  toast("Tubo dividido. O trecho depois do ponto está escolhido: troque a bitola dele no painel.", { ms: 5000 });
  return true;
}
function aqSelItem() {
  const s = Aq.sel;
  if (!s) return null;
  const o = aqObj(s.page);
  if (!o) return null;
  const item = (s.kind === "eq" ? o.m.eq : o.m.pipes).find((x) => x.id === s.id);
  return item ? { o, item } : null;
}
function aqEditSel(fn, label) {
  const s = Aq.sel, r = aqSelItem();
  if (!r) return;
  const m = JSON.parse(JSON.stringify(r.o.m));
  const it = (s.kind === "eq" ? m.eq : m.pipes).find((x) => x.id === s.id);
  if (fn(it, m) === false) return;
  aqCommit(s.page, m, label || "água quente alterada").then(() => { const o2 = aqObj(s.page); if (o2 && Aq.sel) ovSet(s.page, "hover", aqHl(o2.m, Aq.sel, Aq.sel.kind === "pipe")); });
}
function aqDeleteSel() {
  const s = Aq.sel, r = aqSelItem();
  if (!r) return;
  const m = JSON.parse(JSON.stringify(r.o.m));
  AQUA.removeItem(m, s.kind, s.id);
  Aq.sel = null; ovClear("hover");
  if (AQUA.isEmpty(m)) { objDelete(s.page, [r.o.id]).then(() => aqLoad(s.page)).then(() => renderPanel()); return; }
  aqCommit(s.page, m, s.kind === "eq" ? "equipamento excluído" : "tubo excluído");
}
/** Muda um dado de um equipamento (aba Dados ou Editar). */
function aqEditEq(i, id, fn, label) {
  const o = aqObj(i);
  if (!o) return;
  const m = JSON.parse(JSON.stringify(o.m)), e = m.eq.find((x) => x.id === id);
  if (!e) return;
  fn(e);
  aqCommit(i, m, label || "dados do equipamento");
}

// ------------------------------------------------------------------ painel

/** Modelo com um equipamento só, numa escala que deixa o desenho com uns 40 pt (para os botões e ícones). */
function aqEqAlone(type, extra) {
  const e = AQUA.newEq(type, [0, 0], 0, extra), m0 = AQUA.empty(0.001);
  m0.eq.push(e);
  const h = AQUA.eqHalf(m0, e), m = AQUA.empty(AQUA.EQ[type].real ? Math.max(h[0], h[1]) * 2 / 1000 / 40 : 0.01);
  m.eq.push(e);
  return m;
}
function aqEqTile(type, on) {
  const m = aqEqAlone(type, aqPlaceExtra(type));
  const g = AQUA.geom(m, { noLabels: true }), r = g.rect, pad = 1;
  const vb = [r[0] - pad, r[1] - pad, r[2] - r[0] + 2 * pad, r[3] - r[1] + 2 * pad].map((v) => Math.round(v * 100) / 100).join(" ");
  const def = AQUA.EQ[type];
  return el("button", { class: "brush aq-tile" + (on ? " on" : ""), title: def.name, "aria-label": def.name, "aria-pressed": String(!!on),
    onclick: () => { AqCfg.eq = type; AqCfg.mode = "eq"; aqSaveCfg(); renderPanel(); } },
  [el("span", { class: "brush-ico", html: `<svg viewBox="${vb}" style="height:30px;width:44px">${AQUA.svg(g)}</svg>` }), el("span", { text: def.name.replace(" de cozinha", "") })]);
}
function aqBitolas(mat, d, onPick) {
  return el("div", { class: "aq-bit" }, AQUA.MATS[mat].sizes.map((s) => {
    const dm = AQUA.dims(mat, s[0]);
    return el("button", { class: dm.d === d ? "on" : "", "aria-pressed": String(dm.d === d), title: AQUA.MATS[mat].name + " " + dm.d + " · externo " + AQUA.fmt(dm.de, 1) + " mm, parede " + AQUA.fmt(dm.e, 1) + " mm", onclick: () => onPick(dm.d) },
      [el("b", { text: String(dm.d) }), el("small", { text: "int. " + AQUA.fmt(dm.di, 1) })]);
  }));
}
function aqKv(label, node, sub) {
  return el("div", { class: "aq-kv" }, [el("span", null, [label, sub ? el("small", { text: sub }) : null]), node]);
}
const aqNum = (v, min, max, step, unit, label, on) => P_.num(Math.round(v * 100) / 100, { min, max, step, unit, label, onChange: on });

/** Campos de um equipamento (aba Dados e modo Editar). */
function aqEqFields(i, e) {
  const def = AQUA.EQ[e.type], set = (k, label) => (v) => aqEditEq(i, e.id, (x) => { x[k] = v; }, label);
  const rows = [];
  if (def.cat === "src" && e.type !== "aquecedor") {
    rows.push(aqKv("Volume (linha Solis)", aqVolSel(e.vol, set("vol", "volume do boiler")), aqBoilerTxt(e.vol)));
    rows.push(aqKv("Temperatura guardada", aqNum(e.t, 35, 85, 1, "°C", "Temperatura do boiler", set("t", "temperatura do boiler"))));
  } else if (e.type === "aquecedor") {
    rows.push(P_.seg(aqHeaterOpts(), e.model || "normal", set("model", "modelo do aquecedor")));
    rows.push(aqKv("Temperatura de saída", aqNum(e.t, 30, 80, 1, "°C", "Temperatura de saída do aquecedor", set("t", "temperatura do aquecedor"))));
    rows.push(aqKv("Tempo para acender", aqNum(e.delay, 0, 60, 1, "s", "Tempo para o aquecedor acender", set("delay", "tempo do aquecedor")), "sem boiler e sem circulação"));
  } else if (e.type === "bomba") {
    rows.push(aqKv("Religa abaixo de", aqNum(e.tOn, 25, 70, 1, "°C", "Temperatura em que a bomba religa", set("tOn", "temperatura da bomba")), "temperatura do retorno"));
    rows.push(aqKv("Vazão da bomba", aqNum(e.q, 0.5, 60, 0.5, "L/min", "Vazão de trabalho da bomba de circulação", set("q", "vazão da bomba")), "só informa o tempo da volta, na apresentação"));
  } else {
    rows.push(aqKv("Número", aqNum(e.n || 1, 1, 99, 1, "", "Número de " + def.label, (v) => aqSetNum(i, e.id, v)), "se já existir, os dois trocam"));
    rows.push(aqKv("Vazão", aqNum(e.q, 1, 80, 0.5, "L/min", "Vazão de " + def.label, set("q", "vazão de " + def.label.toLowerCase()))));
  }
  return rows;
}
/** Muda o número de um ponto de uso; se outro do mesmo tipo já tem esse número, os dois trocam. */
function aqSetNum(i, id, n) {
  n = Math.max(1, Math.round(+n || 1));
  const o = aqObj(i);
  if (!o) return;
  const m = JSON.parse(JSON.stringify(o.m)), e = m.eq.find((x) => x.id === id);
  if (!e || e.n === n) return;
  const other = m.eq.find((x) => x.id !== id && x.type === e.type && x.n === n);
  if (other) other.n = e.n;
  e.n = n;
  aqCommit(i, m, "número de " + AQUA.EQ[e.type].label.toLowerCase());
}
/** Ponto de uso do teste: o escolhido; senão a primeira ducha ligada; senão o primeiro ligado. */
function aqTestIdx(r) {
  const pts = r.points;
  let k = pts.findIndex((p) => p.eq.id === Aq.point);
  if (k < 0) k = pts.findIndex((p) => p.ok && p.eq.type === "ducha");
  if (k < 0) k = pts.findIndex((p) => p.ok);
  return k < 0 ? 0 : k;
}

const aqHeaterOpts = () => Object.entries(AQUA.HEATERS).map(([v, h]) => ({ v, label: h.long }));
function aqVolSel(vol, on) {
  const sel = el("select", { class: "field", "aria-label": "Volume do boiler" }, AQUA.BOILERS.map((b) => el("option", { value: b[0], text: b[0] + " L" })));
  sel.value = String(AQUA.boilerSize(+vol || 200).vol);
  sel.addEventListener("change", () => on(+sel.value));
  return sel;
}
function aqBoilerTxt(vol) { const b = AQUA.boilerSize(+vol || 200); return "Ø " + b.D + " mm · " + b.L + " mm tubo a tubo"; }

/** Gira o equipamento escolhido (graus, + = horário); o próximo a colocar vem no mesmo giro. */
function aqRotateSel(delta, abs) {
  aqEditSel((it) => {
    let r = abs != null ? abs : (it.rot || 0) + delta;
    r = ((r % 360) + 360) % 360;
    it.rot = Math.round(r * 10) / 10;
    Aq.rot = it.rot;
  }, "equipamento girado");
}
/** Botões de girar em cima do equipamento escolhido (logo depois de colocar e no Editar). */
function aqFbUpdate() {
  for (const n of document.querySelectorAll(".aq-fb")) n.remove();
  const s = Aq.sel;
  if (!s || s.kind !== "eq" || !Tool || Tool.id !== "agua" || AqPres.on || AqCfg.tab !== "draw") return;
  const o = aqObj(s.page), st = PV[s.page], pg = Doc.pages[s.page];
  if (!o || !st || !st.el || !pg) return;
  const e = o.m.eq.find((x) => x.id === s.id);
  if (!e) return;
  const h = AQUA.eqHalf(o.m, e);
  const b = (icon, title, fn) => el("button", { class: "aq-fb-b", title, "aria-label": title, onclick: fn }, [ic(icon, 18)]);
  const ang = el("button", { class: "aq-fb-a", title: "Digitar o ângulo", onclick: async () => {
    const v = await promptText({ title: "Girar", label: "Ângulo em graus, no sentido do relógio", value: String(e.rot || 0).replace(".", ","), placeholder: "Ex.: 45" });
    if (v == null) return;
    const n = parseBR(String(v).replace("°", ""));
    if (isFinite(n)) aqRotateSel(0, n);
  } }, [String(Math.round(e.rot || 0)) + "°"]);
  const bar = el("div", { class: "aq-fb", style: { left: (e.p[0] / pg.w * 100) + "%", top: ((e.p[1] - h[1]) / pg.h * 100) + "%" } }, [
    b("rotL", "Girar 90° para a esquerda (Shift+R)", () => aqRotateSel(-90)), ang, b("rotR", "Girar 90° para a direita (R)", () => aqRotateSel(90)),
  ]);
  bar.addEventListener("pointerdown", (ev) => ev.stopPropagation());
  bar.addEventListener("mousedown", (ev) => ev.stopPropagation());
  st.el.append(bar);
}

function aqPanel() {
  setTimeout(aqFbUpdate, 0);
  const i = View.page, o = Doc.open ? aqObj(i) : null, tab = AqCfg.tab;
  const nodes = [];
  nodes.push(P_.seg([{ v: "draw", label: "Desenhar" }, { v: "data", label: "Dados e resultado" }], tab, aqSetTab));
  if (tab === "data") return nodes.concat(aqDataPanel(i, o));

  // escala
  nodes.push(aqScaleSec(i, o));
  nodes.push(P_.sec(null, [el("div", { class: "brush-grid aq-modes" }, AQ_MODES.map((md) => { const on = AqCfg.mode === md.v && !Aq.ban; return el("button", { class: "brush plan-mode" + (on ? " on" : ""), "aria-pressed": String(on), onclick: () => aqSetMode(md.v) }, [el("span", { text: md.label })]); }))]));

  if (AqCfg.mode === "eq") {
    const tiles = (types) => el("div", { class: "brush-grid" }, types.map((t) => aqEqTile(t, AqCfg.eq === t)));
    const t = AqCfg.eq, opts = [];
    if (t === "aquecedor") opts.push(P_.seg(aqHeaterOpts(), AqCfg.heater || "normal", (v) => { AqCfg.heater = v; aqSaveCfg(); renderPanel(); }));
    if (t === "boilerV" || t === "boilerH") opts.push(aqKv("Volume (linha Solis)", aqVolSel(AqCfg.vol, (v) => { AqCfg.vol = v; aqSaveCfg(); renderPanel(); }), aqBoilerTxt(AqCfg.vol)));
    const rotSet = (r) => { Aq.rot = ((r % 360) + 360) % 360; aqRefresh(); renderPanel(); };
    opts.push(el("div", { class: "row rot-row" }, [el("span", { class: "grow", text: "Girar ao colocar" }),
      el("button", { class: "btn icon", title: "Girar 90° para a esquerda", "aria-label": "Girar 90° para a esquerda", onclick: () => rotSet(Aq.rot - 90) }, [ic("rotL", 18)]),
      el("button", { class: "btn rot-val" + (Aq.rot ? " on" : ""), title: "Voltar para 0°", onclick: () => rotSet(0), text: Math.round(Aq.rot) + "°" }),
      el("button", { class: "btn icon", title: "Girar 90° para a direita (R)", "aria-label": "Girar 90° para a direita", onclick: () => rotSet(Aq.rot + 90) }, [ic("rotR", 18)])]));
    nodes.push(P_.sec("Equipamentos", [tiles(["aquecedor", "boilerV", "boilerH", "bomba"]),
      el("div", { class: "sec-title aq-sub" }, ["Pontos de uso"]), tiles(["ducha", "lavatorio", "pia", "banheira"])]));
    nodes.push(P_.sec("Ao colocar: " + AQUA.EQ[t].name.toLowerCase(), [...opts,
      P_.hint("Clique na planta para colocar. O aquecedor e os boilers ficam no tamanho real, na escala da folha. Logo depois de colocar, use os botões <b>↺ ↻</b> em cima do equipamento (ou <kbd>R</kbd>) para girar. A ducha e o lavatório ligam no tubo quando ficam em cima da ponta (ou do meio) do tubo de ida; a bomba fica em cima do tubo de retorno.")]));
  } else if (AqCfg.mode === "pipe") {
    const setP = (k, v) => { AqCfg[k] = v; aqSaveCfg(); if (Aq.draft) aqDraftRestyle(); renderPanel(); };
    if (Aq.ban) nodes.push(P_.sec("Banheiro: trajeto do registro até a ducha", [
      P_.hint("Clique no <b>registro</b> e siga até a <b>ducha</b>, ponto a ponto (termine em cima da ducha). O programa mede a distância na escala da folha. Termine com <kbd>Enter</kbd>, botão direito ou duplo clique. Depois, <b>Simular o banheiro</b> abre a janela com os registros, o misturador e a ducha. Isto é a segunda simulação: não muda os tubos de ida e de retorno nem a espera pela água quente."),
      P_.seg(AQ_MATS, AqCfg.bmat, (v) => { const d = AQUA.equiv(v, AqCfg.bd, AqCfg.bmat); AqCfg.bmat = v; setP("bd", d); }),
      el("div", { class: "sec-title aq-sub" }, ["Bitola do tubo até a ducha"]),
      aqBitolas(AqCfg.bmat, AqCfg.bd, (d) => setP("bd", d)),
      el("div", { class: "row" }, [P_.btn("Cancelar", "", () => { Aq.draft = null; Aq.ban = false; ovClear("tool"); aqHideReal(i, false); renderPanel(); }, "grow")]),
    ]));
    else nodes.push(P_.sec("Tubos", [
      P_.seg(AQ_ROLES, AqCfg.role, (v) => { aqFinish(); AqCfg.role = v; aqSaveCfg(); renderPanel(); }),
      P_.seg(AQ_MATS, AqCfg.mat, (v) => { const d = AQUA.equiv(v, AqCfg.d, AqCfg.mat); AqCfg.mat = v; setP("d", d); }),
      el("div", { class: "sec-title aq-sub" }, ["Bitola do trecho", el("small", { text: Aq.draft ? "troque antes do próximo clique" : "" })]),
      aqBitolas(AqCfg.mat, AqCfg.d, (d) => setP("d", d)),
      P_.check("Tubo com isolamento térmico", !!AqCfg.ins, (v) => setP("ins", v)),
      P_.hint("Clique do boiler (ou do aquecedor) até a ducha, ponto a ponto. Para mudar a bitola no meio, como 28 → 22 no lavatório, escolha a nova antes do próximo clique. Digite o comprimento (ex.: 3,20) e <kbd>Enter</kbd> para dar a medida. <kbd>Shift</kbd> trava em 0°/45°/90°. Termine com <kbd>Enter</kbd>, <b>botão direito do mouse</b>, duplo clique ou <kbd>Esc</kbd>; <kbd>Backspace</kbd> volta um ponto. O retorno sai do último ponto de uso e volta para o boiler."),
    ]));
  } else {
    nodes.push(aqEditPanel(i));
  }
  if (o) nodes.push(aqTrechos(i, o));
  if (o) {
    const r = aqResults(i);
    if (r) nodes.push(aqSummary(i, r));
  }
  if (Doc.open) nodes.push(aqBathSec(i, o));
  nodes.push(aqCrossSec());
  if (o) nodes.push(P_.sec("Aparência", [
    P_.check("Etiquetas (bitola, comprimento, equipamentos)", o.m.st.labels !== false, (v) => { const m = JSON.parse(JSON.stringify(o.m)); m.st.labels = v; aqCommit(i, m, "etiquetas da água quente"); }),
    P_.sizeMm(Math.round((o.m.st.size || 1) * 100) / 10, { min: 5, max: 30, label: "Símbolos", onChange: (v) => { const m = JSON.parse(JSON.stringify(o.m)); m.st.size = v / 10; aqCommit(i, m, "tamanho dos símbolos"); } }),
    P_.btn("Apagar o circuito desta folha", "trash", async () => {
      if (!(await confirmDialog("Apagar a água quente da folha " + (i + 1) + "?", "Tubos, equipamentos e dados desta folha saem. Dá para voltar com Ctrl+Z.", "Apagar", true))) return;
      await objDelete(i, [o.id]); Aq.sel = null; await aqLoad(i); renderPanel();
    }, "danger"),
  ]));
  return nodes;
}

function aqScaleSec(i, o) {
  const sc = o ? { mpp: o.m.mpp, src: (o.m.scale && o.m.scale.src) || "", guess: !!(o.m.scale && o.m.scale.guess) } : (Doc.open ? aqScaleFor(i) : { mpp: PT_MM * 50 / 1000, src: "padrão" });
  const denom = sc.mpp ? Math.round(sc.mpp * 1000 / PT_MM) : 50;
  const scaleSel = el("select", { class: "field", "aria-label": "Escala da folha" }, SCALES.map((s) => el("option", { value: s, text: "1:" + s })));
  if (!SCALES.includes(denom)) scaleSel.prepend(el("option", { value: denom, text: "≈ 1:" + denom }));
  scaleSel.value = String(denom);
  scaleSel.addEventListener("change", () => { const v = +scaleSel.value; aqSetDocScale(i, { kind: "scale", denom: v }, `Escala 1:${v}.`); });
  const nodes = [el("div", { class: "row" }, [scaleSel, el("span", { class: "unit", text: sc.src })])];
  if (sc.guess) nodes.push(el("p", { class: "hint warn", html: "Não achei a escala escrita na folha. Confira: <b>calibre</b> numa medida conhecida (uma cota, uma porta) ou escolha a escala certa." }));
  nodes.push(el("div", { class: "row" }, [P_.btn(Aq.cal ? "Clique nos 2 pontos…" : "Calibrar com uma medida", "ruler", aqCalStart, "grow" + (Aq.cal ? " on" : ""))]));
  const md = areaMpp(i);
  if (o && md && Math.abs(md / o.m.mpp - 1) > 0.005) nodes.push(el("p", { class: "hint warn", html: `O Medir está em ${esc(areaScaleLabel(i) || "outra escala")} e este circuito em ≈ 1:${denom}.` }),
    el("div", { class: "row" }, [P_.btn("Usar a do Medir", "", () => aqSetScale(i, md), "grow"), P_.btn("Usar a do circuito", "", () => aqSetScale(i, o.m.mpp), "grow")]));
  return P_.sec("Escala", nodes);
}
/**
 * A escala é uma só para o PDF: a mesma do Medir. Escolher ou calibrar aqui muda a do Medir, e o que está
 * em escala acompanha (medidas, equipamentos dos carimbos e o circuito, com o aquecedor e os boilers em tamanho real).
 */
async function aqSetDocScale(i, scale, msg) {
  const before = surveySnapshot();
  areasState().scale = scale;
  await areasScaleChanged(before, msg);
  // circuito sem nada a mudar pelo Medir (ex.: a mesma escala) — garante a escala nele
  const o = await aqLoad(i), now = areaMpp(i);
  if (o && now && Math.abs(now / o.m.mpp - 1) > 1e-6) { const m = JSON.parse(JSON.stringify(o.m)); m.mpp = now; m.scale = { src: areaScaleLabel(i) || "" }; await aqCommit(i, m, "escala da água quente"); }
  Aq.cache.clear();
  await aqLoad(i);
  renderPanel();
}
function aqSetScale(i, mpp, src) {
  const denom = Math.round(mpp * 1000 / PT_MM);
  if (SCALES.includes(denom) && Math.abs(PT_MM * denom / 1000 / mpp - 1) < 1e-9) return aqSetDocScale(i, { kind: "scale", denom }, `Escala 1:${denom}.`);
  const written = areaScaleFromPage(i);
  return aqSetDocScale(i, { kind: "cal", mpp, label: "≈ 1:" + denom, page: i, ratio: written ? mpp / (PT_MM * written / 1000) : null }, `Escala calibrada: ≈ 1:${denom}.`);
}
/** Ao abrir um PDF já com circuito calibrado, o Medir passa a usar a mesma calibração (ela fica guardada no circuito). */
function aqAdoptScale(i, o) {
  const st = areasState();
  if (!o || st.scale || st.items.length || !o.m.scale || !o.m.scale.cal) return;
  const c = o.m.scale.cal;
  st.scale = { kind: "cal", mpp: c.mpp || o.m.mpp, label: c.label || "≈ 1:" + Math.round(o.m.mpp * 1000 / PT_MM), page: c.page != null ? c.page : i, ratio: c.ratio || null };
}
function aqCalStart() {
  if (Aq.cal) { Aq.cal = null; ovClear("tool"); renderPanel(); return; }
  aqFinish();
  AqCfg.tab = "draw"; aqSaveCfg();
  Aq.cal = { page: -1, a: null };
  Aq.sel = null;
  toast("Clique no começo e no fim de uma medida conhecida (ex.: uma cota).", { ms: 6000 });
  renderPanel();
}
function aqCalHover(i, raw) {
  const sn = planSnap(i, raw, {}), p = sn.p, c = Aq.cal;
  if (!c.a || c.page !== i) { ovSet(i, "tool", svgDot(p) + svgLabel(p, "começo da medida" + (sn.kind ? " · " + sn.kind : ""))); return; }
  const L = Math.hypot(p[0] - c.a[0], p[1] - c.a[1]) * aqModel(i).mpp;
  ovSet(i, "tool", `<line class="m-draw" x1="${c.a[0]}" y1="${c.a[1]}" x2="${p[0]}" y2="${p[1]}"/>` + svgDot(c.a) + svgDot(p) + svgLabel(p, AQUA.fmt(L) + " m na escala atual" + (sn.kind ? " · " + sn.kind : "")));
}
async function aqCalClick(i, raw) {
  const p = planSnap(i, raw, {}).p, c = Aq.cal;
  if (!c.a || c.page !== i) { Aq.cal = { page: i, a: p }; return; }
  Aq.cal = null;
  ovClear("tool");
  const d = Math.hypot(p[0] - c.a[0], p[1] - c.a[1]);
  if (d < 2) { renderPanel(); return; }
  const L = await calAsk(i, d);
  if (!(L > 0)) { renderPanel(); return; }
  const mpp = L / d, written = areaScaleFromPage(i), denom = Math.round(mpp * 1000 / PT_MM);
  await aqSetDocScale(i, { kind: "cal", mpp, label: "≈ 1:" + denom, page: i, ratio: written ? mpp / (PT_MM * written / 1000) : null }, `Escala calibrada: ≈ 1:${denom}.`);
}

function aqEditPanel(i) {
  const r = aqSelItem();
  if (!r) return P_.sec("Editar", [P_.hint("Clique num tubo ou equipamento para escolher. Arraste um equipamento ou o canto de um tubo para mover: os tubos ligados acompanham. Para mudar a bitola só de uma parte do tubo, dê <b>dois cliques</b> no ponto onde ela muda: o tubo é dividido ali. <kbd>R</kbd> gira o equipamento; <kbd>Delete</kbd> exclui o escolhido.")]);
  const s = Aq.sel, it = r.item, m = r.o.m;
  const del = P_.btn("Excluir", "trash", () => aqDeleteSel(), "danger");
  if (s.kind === "eq") {
    const def = AQUA.EQ[it.type];
    return P_.sec(AQUA.eqName(it, true), [...aqEqFields(i, it), P_.btn("Girar 90° (R)", "rotR", () => aqRotateSel(90)), del]);
  }
  const L = AQUA.pipeLen(m, it), dm = AQUA.dims(it.mat, it.d), vol = Math.PI * Math.pow(dm.di / 1000, 2) / 4 * L * 1000;
  if (it.role === "ban") {
    const inf = AQUA.bathInfo(m, it.id);
    return P_.sec("Banheiro " + it.n, [
      P_.hint(`Do registro até a ducha: <b>${AQUA.fmt(L)} m</b> na planta` + (inf && inf.duc ? ` · alimenta a <b>${esc(AQUA.eqName(inf.duc))}</b>` : "") + "."),
      P_.btn("Simular o banheiro", "play", () => aqBathOpen(i, it.id), "primary full"),
      aqKv("Número", aqNum(it.n || 1, 1, 99, 1, "", "Número do banheiro", (v) => aqSetBathNum(i, it.id, v)), "se já existir, os dois trocam"),
      P_.seg(AQ_MATS, it.mat, (v) => aqEditSel((x) => { x.d = AQUA.equiv(v, x.d, x.mat); x.mat = v; }, "material do tubo")),
      aqBitolas(it.mat, it.d, (d) => aqEditSel((x) => { x.d = d; }, "bitola do tubo")),
      P_.hint("Arraste as pontas para acertar o trajeto. As opções (registro único ou duplos, Y, ducha de parede ou de teto) ficam na janela da simulação."),
      del,
    ]);
  }
  return P_.sec(it.role === "ret" ? "Tubo de retorno" : "Tubo de água quente (ida)", [
    P_.seg(AQ_ROLES, it.role, (v) => aqEditSel((x) => { x.role = v; }, "tubo alterado")),
    P_.seg(AQ_MATS, it.mat, (v) => aqEditSel((x) => { x.d = AQUA.equiv(v, x.d, x.mat); x.mat = v; }, "material do tubo")),
    aqBitolas(it.mat, it.d, (d) => aqEditSel((x) => { x.d = d; }, "bitola do tubo")),
    P_.check("Tubo com isolamento térmico", !!it.ins, (v) => aqEditSel((x) => { x.ins = v; }, "isolamento do tubo")),
    P_.hint(`Comprimento <b>${AQUA.fmt(L)} m</b> · diâmetro interno ${AQUA.fmt(dm.di, 1)} mm · <b>${AQUA.fmt(vol, 2)} L</b> de água dentro.`),
    el("div", { class: "row" }, [P_.btn(Aq.split ? "Clique no tubo onde dividir…" : "Dividir o tubo num ponto", "cut", () => { Aq.split = !Aq.split; ovClear("tool"); renderPanel(); }, "grow" + (Aq.split ? " on" : ""))]),
    P_.hint("Para mudar a bitola só de uma parte: divida o tubo no ponto onde ela muda (o botão e um clique no tubo, ou dois cliques direto no tubo). O trecho depois do ponto fica escolhido para trocar a bitola. Dá para dividir em vários pontos; <kbd>Esc</kbd> sai."),
    del,
  ]);
}

function aqTrechos(i, o) {
  const m = o.m, mixed = new Set(m.pipes.map((p) => p.mat)).size > 1;
  const list = el("div", { class: "mklist" }, m.pipes.map((p) => {
    const on = Aq.sel && Aq.sel.id === p.id;
    return el("div", { class: "mk" + (on ? " on" : "") }, [
      el("span", { class: "mk-dot", style: { background: p.role === "ban" ? "#058066" : p.role === "ret" ? "#ee8418" : "#d71a1f" } }),
      el("button", { class: "mk-t", text: (p.role === "ban" ? "Banheiro " + p.n : p.role === "ret" ? "Retorno" : "Ida") + (mixed ? " · " + AQUA.MATS[p.mat].name : "") + (p.ins ? " · isolado" : ""), title: "Escolher este tubo",
        onclick: () => { AqCfg.mode = "edit"; AqCfg.tab = "draw"; aqSaveCfg(); Aq.sel = { page: i, kind: "pipe", id: p.id }; renderPanel(); ovSet(i, "hover", aqHl(m, Aq.sel, true)); } }),
      el("span", { class: "aq-d", text: String(p.d) }),
      el("span", { class: "mk-v", text: AQUA.fmt(AQUA.pipeLen(m, p)) + " m" }),
    ]);
  }));
  return P_.sec("Trechos", [m.pipes.length ? list : P_.hint("Nenhum tubo ainda.")], m.pipes.length || null);
}

/**
 * Segunda simulação (separada da espera pela água quente): os banheiros traçados na folha, do registro até a ducha,
 * cada um com o botão da simulação, e o botão para traçar outro.
 */
function aqBathSec(i, o) {
  const bs = o ? o.m.pipes.filter((p) => p.role === "ban").sort((a, b) => a.n - b.n) : [];
  const rows = bs.map((p) => {
    const inf = AQUA.bathInfo(o.m, p.id);
    return el("div", { class: "aq-ban" }, [
      el("div", null, [el("b", { text: "Banheiro " + p.n }), el("small", { text: AQUA.fmt(inf.D) + " m do registro até a ducha" + (inf.duc ? " · " + AQUA.eqName(inf.duc) : "") })]),
      P_.btn("Simular", "play", () => aqBathOpen(i, p.id), "primary"),
    ]);
  });
  if (!bs.length) rows.push(P_.hint("Quanto tempo a água leva para chegar na ducha depois de mexer no registro. Trace o trajeto do registro até a ducha dentro do banheiro; os tubos de ida e de retorno ficam como estão."));
  rows.push(el("div", { class: "row" }, [P_.btn(Aq.ban ? "Clique no registro e siga até a ducha…" : "Traçar o trajeto de um banheiro", "plus", aqBanStart, "grow" + (Aq.ban ? " on" : ""))]));
  return P_.sec("Simulação 2 · Banheiro", rows, "ajuste da temperatura");
}
/** Demonstração pronta (não usa a planta): ducha higiênica com os registros abertos. */
function aqCrossSec() {
  return P_.sec("Simulação 3 · Ducha higiênica", [
    P_.btn("Ducha higiênica: quente e fria se misturando", "play", () => aqCrossOpen(), "full"),
    P_.hint("Mostra a água fria passando para o tubo de quente, e a quente para o de fria, quando os registros da ducha higiênica ficam abertos com o gatilho solto. <b>Não precisa desenhar nada.</b>"),
  ], "demonstração pronta");
}
/** Muda o número de um banheiro; se outro já tem esse número, os dois trocam. */
function aqSetBathNum(i, id, n) {
  n = Math.max(1, Math.round(+n || 1));
  const o = aqObj(i);
  if (!o) return;
  const m = JSON.parse(JSON.stringify(o.m)), p = m.pipes.find((x) => x.id === id);
  if (!p || p.n === n) return;
  const other = m.pipes.find((x) => x.id !== id && x.role === "ban" && x.n === n);
  if (other) other.n = p.n;
  p.n = n;
  aqCommit(i, m, "número do banheiro");
}

/** Resumo na aba Desenhar: o que falta e a espera na ducha. */
function aqSummary(i, r) {
  const rows = [];
  for (const s of r.issues) rows.push(el("div", { class: "aq-issue", text: s }));
  for (const p of r.points) {
    if (!p.ok) continue;
    const sp = p.scen.sp, cp = p.scen.cp;
    rows.push(el("div", { class: "aq-sumrow" }, [el("span", { text: p.name }), el("b", { text: AQUA.fmtTime(sp.t) + (cp ? " → " + AQUA.fmtTime(cp.t) : "") })]));
  }
  if (r.points.some((p) => p.ok)) rows.push(el("div", { class: "row" }, [P_.btn("Dados e resultado", "", () => aqSetTab("data"), "grow"), P_.btn("Apresentar", "", () => aqPresent(i), "primary grow")]));
  return P_.sec("Simulação 1 · Espera pela água quente", rows, (r.an.systems || []).some((s) => s.ring) || r.an.ring ? "sem → com circulação" : "do aquecedor até a ducha");
}

function aqDataPanel(i, o) {
  const nodes = [];
  const m = o ? o.m : aqModel(i), par = m.par;
  const setPar = (k, label) => (v) => {
    const mm = JSON.parse(JSON.stringify(m)); mm.par[k] = v;
    if (o) aqCommit(i, mm, label || "dados da água quente");
    else { AqCfg.par = Object.assign({}, mm.par); aqSaveCfg(); renderPanel(); }
  };
  const pSem = (+par.floors) * (+par.mcaFloor);
  nodes.push(P_.sec("Apartamento", [
    aqKv("Andares acima do apartamento", aqNum(par.floors, 0, 80, 1, "andares", "Andares acima", setPar("floors", "andares acima"))),
    el("div", { class: "aq-note", html: `Sem pressurização: ${par.floors} × ${AQUA.fmt(par.mcaFloor, par.mcaFloor % 1 ? 1 : 0)} mca = <b>${AQUA.fmt(pSem, pSem % 1 ? 1 : 0)} mca</b>` }),
    aqKv("Pressão por andar", aqNum(par.mcaFloor, 1, 5, 0.5, "mca", "Pressão por andar", setPar("mcaFloor", "pressão por andar"))),
    aqKv("Com pressurizador", aqNum(par.pPress, 0, 100, 1, "mca", "Pressão com pressurizador", setPar("pPress", "pressão com pressurizador")), "0 = sem pressurizador"),
    aqKv("As vazões valem com", aqNum(par.pRef, 1, 60, 1, "mca", "Pressão das vazões informadas", setPar("pRef", "pressão das vazões")), "pressão da vazão da ducha"),
    aqKv("Ambiente e água fria", aqNum(par.tAmb, 5, 40, 1, "°C", "Temperatura ambiente", setPar("tAmb", "temperatura ambiente")), "forro, parede"),
    aqKv("“Quente” a partir de", aqNum(par.tHot, 25, 60, 1, "°C", "Temperatura de água quente", setPar("tHot", "temperatura de água quente"))),
    aqKv("Tubo parado há", aqNum(par.hours, 0, 48, 0.5, "horas", "Tempo com o tubo parado", setPar("hours", "tempo parado"))),
  ]));
  if (!o) { nodes.push(P_.sec(null, [P_.hint("Desenhe o circuito na aba <b>Desenhar</b> para ver o resultado.")]), aqBathSec(i, o), aqCrossSec()); return nodes; }
  const eqs = m.eq.slice().sort((a, b) => AQUA.EQ_ORDER.indexOf(a.type) - AQUA.EQ_ORDER.indexOf(b.type));
  if (eqs.length) nodes.push(P_.sec("Equipamentos na planta", eqs.map((e) => el("div", { class: "aq-eq" }, [
    el("div", { class: "aq-eqh" }, [el("span", { class: "aq-eqi", html: aqEqIcon(e.type, e) }), el("b", { text: AQUA.eqName(e, true) })]),
    ...aqEqFields(i, e),
  ]))));
  const bathSec = aqBathSec(i, o);
  const r = aqResults(i);
  if (!r) return nodes.concat([bathSec, aqCrossSec()]);
  const res = [];
  for (const s of r.issues) res.push(el("div", { class: "aq-issue", text: s }));
  const k = aqTestIdx(r), cur = r.points[k];
  if (r.points.length > 1) res.push(el("div", { class: "aq-pick", role: "group", "aria-label": "Ponto de uso do teste" }, [
    el("span", { class: "aq-pick-l", text: "Testar" }),
    ...r.points.map((p, j) => el("button", { class: "aq-pick-b" + (j === k ? " on" : "") + (p.ok ? "" : " bad"), "aria-pressed": String(j === k), title: p.ok ? "Ver o teste de " + p.name : p.name + ": " + p.issue, text: p.name,
      onclick: () => { Aq.point = p.eq.id; renderPanel(); } })),
  ]));
  if (cur) res.push(cur.ok ? aqResultCard(m, r, cur) : el("div", { class: "aq-issue", text: cur.name + ": " + cur.issue }));
  nodes.push(P_.sec("Simulação 1 · Espera pela água quente", res, "do aquecedor até a ducha"));
  if (cur && cur.ok) nodes.push(P_.sec(null, [P_.btn(r.points.length > 1 ? "Apresentar ao cliente · " + cur.name : "Apresentar ao cliente", "", () => { Aq.point = cur.eq.id; aqPresent(i); }, "primary full"),
    P_.hint("A apresentação não muda o PDF. Para apresentar de novo depois de salvar e reabrir, salve com <b>Manter textos e marcações editáveis</b>.")]));
  nodes.push(bathSec, aqCrossSec());
  return nodes;
}
/** Por que a circulação não roda (curto, para o quadro e a apresentação). */
function aqRingWhy(an, all) {
  const re = /retorno|bomba de circulação|anel/i;
  const t = (an.issues || []).find((x) => re.test(x)) || (all && all !== an ? all.issues.find((x) => /anel/i.test(x)) : null);
  return t || "Desenhe o tubo de retorno (Tubos › Retorno) da ducha até o boiler e ponha a bomba em cima dele.";
}
/**
 * Aquecedor ligado ao boiler: como o desenho ficou (em série, antes ou depois, ou em paralelo) e, em duas frases, como funciona.
 * Sem dimensionamento: é para o cliente entender. Devolve null quando a fonte está sozinha.
 */
function aqPlantTxt(sys) {
  const pl = sys && sys.plant;
  if (!pl) return null;
  const T = {
    antes: ["Aquecedor a gás em série, antes do boiler", "A água fria passa primeiro pelo aquecedor e já entra quente no boiler. Quem alimenta os pontos de uso é o boiler."],
    depois: ["Aquecedor a gás em série, depois do boiler", "A água sai do boiler e passa pelo aquecedor, que completa a temperatura quando precisa, antes de seguir para os pontos de uso."],
    paralelo: ["Aquecedor a gás em paralelo com o boiler (apoio a gás)", "Uma bomba pequena faz a água do boiler passar pelo aquecedor e voltar mais quente; a resistência elétrica fica desligada. Quem alimenta os pontos de uso é o boiler."],
    serie: ["Boiler e aquecedor ligados em série", "Os dois alimentam pontos de uso: cada ponto recebe a água da fonte que está mais perto dele."],
    varios: ["Várias fontes ligadas entre si", "Cada ponto de uso recebe a água da fonte que está mais perto dele."],
  }[pl.kind];
  return T ? { kind: pl.kind, title: T[0], text: T[1], short: { antes: "aquecedor a gás em série, antes", depois: "boiler em série, antes", paralelo: "aquecedor a gás em paralelo", serie: "em série", varios: "várias fontes" }[pl.kind] } : null;
}
function aqEqIcon(type, extra) {
  const m = aqEqAlone(type, extra);
  const g = AQUA.geom(m, { noLabels: true }), r = g.rect;
  return `<svg viewBox="${[r[0] - 1, r[1] - 1, r[2] - r[0] + 2, r[3] - r[1] + 2].map((v) => Math.round(v * 100) / 100).join(" ")}">${AQUA.svg(g)}</svg>`;
}
function aqResultCard(m, r, p) {
  const s = p.scen, hasC = !!s.cp, hasP = !!s.sP;
  const cell = (x, good) => el("td", { class: good ? "good" : "bad", text: x ? AQUA.fmtTime(x.t) : "—" });
  const head = el("tr", null, [el("th"), el("th", { text: "Sem pressurização" }), hasP ? el("th", { text: "Com pressurização" }) : null]);
  const rows = [el("tr", null, [el("th", { class: "r", text: "Sem circulação" }), cell(s.sp, false), hasP ? cell(s.sP, false) : null])];
  if (hasC) rows.push(el("tr", null, [el("th", { class: "r", text: "Com circulação" }), cell(s.cp, true), hasP ? cell(s.cP, true) : null]));
  const sy = (r.an.systems || [])[p.sys] || r.an, plant = aqPlantTxt(sy);
  if (!hasC) rows.push(el("tr", null, [el("th", { class: "r", text: "Com circulação" }), el("td", { class: "na", colspan: hasP ? 2 : 1, text: aqRingWhy(sy, r.an) })]));
  const line = (a, b) => el("div", { class: "aq-tot" }, [el("span", { text: a }), el("b", { text: b })]);
  const q = (x) => AQUA.fmt(x.q * 60, 1);
  const out = [el("div", { class: "aq-ptitle" }, [el("span", { class: "aq-eqi", html: aqEqIcon(p.eq.type) }), el("b", { text: p.name })]), el("table", { class: "aq-mtx" }, [head, ...rows])];
  // de onde vem a água deste ponto: aparece quando há mais de uma fonte ou um aquecedor ligado ao boiler
  if (sy.source && ((r.an.systems || []).length > 1 || plant)) out.push(line("Alimentada por", AQUA.eqName(sy.source) + (plant ? " · " + plant.short : "")));
  out.push(line("Vazão" + (hasP ? " sem / com pressurização" : ""), q(s.sp) + (hasP ? " / " + q(s.sP) : "") + " L/min"));
  out.push(line("Pressão na saída", AQUA.fmt(s.sp.P - s.sp.hf, 1) + (hasP ? " / " + AQUA.fmt(s.sP.P - s.sP.hf, 1) : "") + " mca"));
  out.push(line("Velocidade da água", p.vel.map((v) => v.d + ": " + AQUA.fmt(v.v, 2)).join(" · ") + " m/s"));
  out.push(line("Água no tubo até aqui", AQUA.fmt(p.V, 1) + " L em " + AQUA.fmt(p.L, 1) + " m"));
  if (s.sp.wasted != null) out.push(line("Água fria no ralo por banho, sem circulação", AQUA.fmt(s.sp.wasted, 1) + " L"));
  if (p.boilerMin) out.push(line("Boiler cheio dá", "~" + Math.round(p.boilerMin) + " min de banho a 40 °C"));
  if (p.vel.some((v) => v.v > 3)) out.push(el("div", { class: "aq-issue", text: "Velocidade acima de 3 m/s (NBR 5626): aumente a bitola." }));
  if (plant) out.push(el("div", { class: "aq-plant" }, [el("b", { text: plant.title }), el("span", { text: plant.text })]));
  return el("div", { class: "aq-card" }, out);
}
