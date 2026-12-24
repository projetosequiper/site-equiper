/*
 * Água quente · apresentação ao cliente: a planta em tela cheia, os tubos com a cor da temperatura,
 * a água fria sendo empurrada quando o chuveiro abre, o cronômetro e a comparação com e sem circulação.
 * Tudo é desenhado num canvas por cima da folha; nada muda no PDF.
 */

const AqPres = { on: false };
if (/[?&]teste\b/.test(location.search)) window.__aqPres = AqPres;

function aqPresent(i) {
  if (AqPres.on) return;
  const o = aqObj(i), r = aqResults(i);
  if (!o || !r) return;
  const oks = r.points.map((p, k) => ({ p, k })).filter((x) => x.p.ok);
  if (!oks.length) { toast("Ligue a ducha ao boiler ou ao aquecedor pelo tubo de ida antes de apresentar."); return; }
  aqFinish(); Aq.sel = null; ovClear("tool"); ovClear("hover");
  // começa no ponto escolhido em Dados e resultado (ou na primeira ducha ligada)
  const du = oks.find((x) => x.p.eq.id === Aq.point) || oks.find((x) => x.p.eq.type === "ducha") || oks[0];
  const v = $("viewer");
  Object.assign(AqPres, {
    on: true, i, m: o.m, r, an: r.an, point: du.k, circ: false, press: false, hours: +o.m.par.hours, speed: 1,
    playing: false, phase: "closed", sim: null, raf: 0, last: 0, coolAnim: null, hotAt: null, after: 0, times: {},
    // a água de todos os tubos: trocar de ducha não mexe nela; só "Esfriar a água no tubo" esfria
    field: AQUA.makeField(o.m, r.an).reset(+o.m.par.hours), fresh: true,
    prev: { zoom: View.zoom, left: v.scrollLeft, top: v.scrollTop, zoomMode: prefs.get("zoomMode", null) }, fs: false,
  });
  aqPresUi();
  document.body.classList.add("aq-pres");
  const root = document.documentElement;
  if (root.requestFullscreen && !document.fullscreenElement) { root.requestFullscreen().then(() => { AqPres.fs = true; }).catch(() => {}); }
  window.addEventListener("keydown", aqPresKey, true);
  window.addEventListener("resize", aqPresOnResize);
  requestAnimationFrame(() => requestAnimationFrame(() => { aqPresFit(); aqPresLoad(); AqPres.raf = requestAnimationFrame(aqPresFrame); }));
}

function aqPresExit() {
  const P = AqPres;
  if (!P.on) return;
  P.on = false;
  cancelAnimationFrame(P.raf);
  window.removeEventListener("keydown", aqPresKey, true);
  window.removeEventListener("resize", aqPresOnResize);
  for (const n of P.ui ? Object.values(P.ui.roots) : []) n.remove();
  if (P.canvas) P.canvas.remove();
  P.canvas = null;
  aqPresHideStatic(false);
  if (PV[P.i] && PV[P.i].el) PV[P.i].el.style.transform = "";
  document.body.classList.remove("aq-pres");
  if (P.fs && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  requestAnimationFrame(() => {
    setZoom(P.prev.zoom);
    const v = $("viewer"); v.scrollLeft = P.prev.left; v.scrollTop = P.prev.top;
    prefs.set("zoomMode", P.prev.zoomMode);
    viewTickSoon();
  });
  if (Tool && Tool.id === "agua") renderPanel();
}

/** Símbolos dos equipamentos (por cima dos tubos animados). */
/** Símbolos e etiquetas (sem os tubos), maiores para a tela: as letras com uns 11 px. */
function aqPresEqGeom(m) {
  const mm = JSON.parse(JSON.stringify(m));
  mm.st = Object.assign({}, mm.st, { labels: true, size: Math.max(m.st.size || 1, Math.min(3, 11 / (5.6 * View.S()))) });
  return AQUA.geom(mm, { noPipeLines: true });
}
/** O desenho do circuito no PDF fica escondido: a apresentação desenha tudo por cima. */
function aqPresHideStatic(hide) {
  const P = AqPres, st = PV[P.i], o = aqObj(P.i);
  if (!st || !o) return;
  const rec = st.objs.get(o.id);
  if (rec && rec.canvas) rec.canvas.style.opacity = hide ? "0" : "";
}

/** Enquadra o circuito na área livre (entre a barra de cima, o quadro da direita e a barra de baixo). */
function aqPresFit() {
  const P = AqPres, g = AQUA.geom(P.m), v = $("viewer");
  if (!g.rect) return;
  const R = g.rect, mx = (R[2] - R[0]) * 0.1 + 20, my = (R[3] - R[1]) * 0.1 + 20;
  const box = [R[0] - mx, R[1] - my, R[2] + mx, R[3] + my];
  P.rect = [R[0] - 30, R[1] - 30, R[2] + 30, R[3] + 30];
  const vr = v.getBoundingClientRect(), card = P.ui.roots.card.getBoundingClientRect(), bar = P.ui.roots.bar.getBoundingClientRect(), top = P.ui.roots.top.getBoundingClientRect();
  const area = { left: vr.left + 16, top: top.bottom + 12, right: Math.min(vr.right, card.left) - 16, bottom: Math.min(vr.bottom, bar.top) - 12 };
  const aw = Math.max(200, area.right - area.left), ah = Math.max(160, area.bottom - area.top);
  const base = View.S() / View.zoom, Sx = aw / (box[2] - box[0]), Sy = ah / (box[3] - box[1]);
  const pel = PV[P.i].el;
  pel.style.transform = "";
  setZoom(Math.min(Sx, Sy) / base);
  const S = View.S(), cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  let pr = pel.getBoundingClientRect();
  v.scrollLeft += pr.left + cx * S - (area.left + aw / 2);
  v.scrollTop += pr.top + cy * S - (area.top + ah / 2);
  // a rolagem pode não alcançar (circuito perto da borda da folha): o resto vai deslocando a folha
  pr = pel.getBoundingClientRect();
  const dx = (area.left + aw / 2) - (pr.left + cx * S), dy = (area.top + ah / 2) - (pr.top + cy * S);
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) pel.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
  P.eqGeom = aqPresEqGeom(P.m);
  const er = P.eqGeom.rect;
  if (er) P.rect = [Math.min(P.rect[0], er[0] - 10), Math.min(P.rect[1], er[1] - 10), Math.max(P.rect[2], er[2] + 10), Math.max(P.rect[3], er[3] + 10)];
  const pad = 150 / S;   // espaço para as etiquetas da ducha e da água chegando
  P.rect = [P.rect[0] - pad, P.rect[1] - pad / 3, P.rect[2] + pad, P.rect[3] + pad / 3];
  viewTick();
}
let aqPresResizeT = 0;
function aqPresOnResize() { clearTimeout(aqPresResizeT); aqPresResizeT = setTimeout(() => { if (AqPres.on) aqPresFit(); }, 150); }

// ------------------------------------------------------------------ simulação do cenário

/**
 * Simulação do ponto escolhido, começando da água que está nos tubos (P.field). Usada ao trocar de ducha,
 * de circulação ou de pressurização: nada disso esfria a água; o chuveiro fica fechado e o cronômetro zera.
 */
/** O sistema (fonte, bomba, anel) que alimenta o ponto em teste: com mais de uma fonte, cada ducha tem o seu. */
function aqPresSys() { return AQUA.sysOf(AqPres.an, AqPres.point); }
function aqPresLoad() {
  const P = AqPres;
  if (P.sim && P.sim.fieldLink) P.field.store(P.sim);
  if (P.circ && !aqPresSys().ring) P.circ = false;   // a ducha escolhida é de uma fonte sem circulação
  const sim = AQUA.makeSim(P.m, P.an, P.point, { circ: P.circ, press: P.press });
  if (sim.circ) P.field.hold(sim.Tring);
  P.field.link(sim, P.an.points[P.point]);
  P.field.load(sim);
  P.sim = sim;
  P.phase = "closed"; P.playing = false; P.hotAt = null; P.after = 0;
  P.tHot = sim.timeToHot(600);
  aqPresTimes();
  aqPresUiState();
}
/** Tempos de referência do quadro (tubo parado há P.hours, sem e com circulação). */
function aqPresTimes() {
  const P = AqPres;
  P.times = {};
  for (const c of aqPresSys().ring ? [false, true] : [false]) {
    const s = AQUA.makeSim(P.m, P.an, P.point, { circ: c, press: P.press }).reset(P.hours);
    P.times[c ? "c" : "s"] = s.timeToHot(600);
  }
}
/**
 * Esfriar a água no tubo: fecha o chuveiro e, em 5 s, a água parada em todos os tubos esfria até o tempo de "Tubo parado há".
 * Se ainda não abriu nenhum chuveiro, mostra desde logo depois de um banho.
 */
function aqPresCool() {
  const P = AqPres;
  if (P.coolAnim || !P.sim) return;
  if (P.hours <= 0) { P.hours = 2; P.ui.hours.value = "2"; }
  if (P.fresh) { P.field.reset(0); if (P.sim.circ) P.field.hold(P.sim.Tring); P.field.load(P.sim); }
  Object.assign(P.sim, { t: 0, wasted: 0, acc: 0 });
  P.playing = false; P.phase = "closed"; P.hotAt = null; P.after = 0;
  P.coolAnim = { t: 0, dur: 5, to: P.hours, done: 0 };
  aqPresUiState();
}
/** "Tubo parado há": com a água ainda parada desde o começo, refaz os tubos; depois de um banho, só vale para o Esfriar. */
function aqPresSetHours(h) {
  const P = AqPres;
  P.hours = h;
  if (P.fresh) { P.field.reset(h); P.sim = null; aqPresLoad(); }
  else { aqPresTimes(); aqPresUiState(); }
}

function aqPresFrame(ts) {
  const P = AqPres;
  if (!P.on) return;
  const dt = P.last ? Math.min(0.1, (ts - P.last) / 1000) : 0;
  P.last = ts;
  if (P.coolAnim) {
    const ca = P.coolAnim, sim = P.sim;
    ca.t += dt;
    const f = Math.min(1, ca.t / ca.dur), h = ca.to * f;
    const dsec = (h - ca.done) * 3600;
    sim.cool(dsec); P.field.cool(dsec, sim.circ); P.field.store(sim); ca.done = h;
    sim.out = sim.N ? sim.Tw[sim.N - 1] : sim.Ta;
    P.hours = h;
    P.ui.hours.value = String(h);
    if (f >= 1) { P.coolAnim = null; P.hours = ca.to; P.fresh = true; P.tHot = sim.timeToHot(600); aqPresTimes(); }
    aqPresUiState();
  }
  if (P.playing && P.sim) {
    P.sim.advance(dt * P.speed);
    P.field.store(P.sim);
    if (P.hotAt == null && P.sim.out >= +P.m.par.tHot) P.hotAt = P.tHot && P.tHot.t != null ? P.tHot.t : P.sim.t;
    if (P.hotAt != null) { P.after += dt * P.speed; if (P.after > 4) { P.playing = false; P.phase = "done"; aqPresUiState(); } }
    if (P.sim.t > 600 && P.hotAt == null) { P.playing = false; P.phase = "done"; aqPresUiState(); }
  }
  aqPresDraw(ts / 1000);
  aqPresCard();
  P.raf = requestAnimationFrame(aqPresFrame);
}

// ------------------------------------------------------------------ desenho

function aqPresDraw(time) {
  const P = AqPres, st = PV[P.i];
  if (!st || !st.near || !P.rect || !P.sim || !P.eqGeom) return;
  aqPresHideStatic(true);
  const S = View.S(), dpr = window.devicePixelRatio || 1, R = P.rect;
  if (!P.canvas || P.canvas.parentNode !== st.el) {
    if (P.canvas) P.canvas.remove();
    P.canvas = el("canvas", { class: "aq-pres-cv" });
    st.el.append(P.canvas);
  }
  const cv = P.canvas, wCss = (R[2] - R[0]) * S, hCss = (R[3] - R[1]) * S;
  const W = Math.round(wCss * dpr), H = Math.round(hCss * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  Object.assign(cv.style, { left: R[0] * S + "px", top: R[1] * S + "px", width: wCss + "px", height: hCss + "px" });
  const ctx = cv.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(dpr * S, 0, 0, dpr * S, -R[0] * dpr * S, -R[1] * dpr * S);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const m = P.m, sim = P.sim, an = P.an, Ta = +m.par.tAmb, Tsrc = sim.Tsrc, Tc = Ta, Th = Math.max(+m.par.tHot, Ta + 4);
  const col = (T) => AQUA.cssRgb(AQUA.tempColor(T, Tc, Th));
  const wOf = (d, mat) => Math.max(AQUA.pipeW({ d, mat }) * 1.8, 2.6 / S);
  const onPath = new Set(an.points[P.point].pieces.map((pc) => pc.pipe));
  const sysNow = aqPresSys(), circOn = P.circ && sysNow.ring, systems = an.systems || [];
  const ringOn = (e) => { const s = systems[e.sys]; return !!(P.circ && s && s.ring); }, TringOf = (e) => { const s = systems[e.sys]; return s && s.Tring ? s.Tring : sim.Tring; };
  // 1) retorno, trecho a trecho. Com a circulação ligada, o trecho por onde a água volta fica na temperatura do anel e os traços
  //    andam; o que não circula (retorno solto, ou o que fica depois da ligação mais perto quando o retorno liga na ida em mais de
  //    um ponto) mostra a água parada, que esfria. Sem circulação, o retorno todo fica cinza.
  const along = new Map();
  for (const e of P.field.ret) {
    const w = wOf(e.d, e.mat), at = along.get(e.pipe) || 0, on = ringOn(e), live = on && e.live;
    along.set(e.pipe, at + Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]));
    if (e.link) continue;   // tubo entre o boiler e o aquecedor: desenhado mais abaixo
    ctx.beginPath(); ctx.moveTo(e.a[0], e.a[1]); ctx.lineTo(e.b[0], e.b[1]);
    ctx.setLineDash([]); ctx.strokeStyle = "#fff"; ctx.lineWidth = w + 2.2; ctx.stroke();
    ctx.setLineDash([5, 3]); ctx.lineDashOffset = at - (live ? time * 9 : 0);
    ctx.strokeStyle = !on ? "rgb(150,156,164)" : col(live ? TringOf(e) - 2 : e.Tw); ctx.lineWidth = w; ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  // tubos de ida fora do caminho: a água que está em cada um (a de outra ducha continua quente até esfriar)
  for (const e of P.field.edges) {
    ctx.strokeStyle = "#fff"; ctx.lineWidth = wOf(e.d, e.mat) + 2.2;
    ctx.beginPath(); ctx.moveTo(e.a[0], e.a[1]); ctx.lineTo(e.b[0], e.b[1]); ctx.stroke();
  }
  for (const e of P.field.edges) {
    ctx.lineWidth = wOf(e.d, e.mat);
    const dx = (e.b[0] - e.a[0]) / e.K, dy = (e.b[1] - e.a[1]) / e.K;
    for (let k = 0; k < e.K;) {
      const c = col(e.Tw[k]);
      let k2 = k + 1;
      while (k2 < e.K && Math.abs(e.Tw[k2] - e.Tw[k]) < 0.4) k2++;
      ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(e.a[0] + dx * k, e.a[1] + dy * k); ctx.lineTo(e.a[0] + dx * k2, e.a[1] + dy * k2); ctx.stroke();
      k = k2;
    }
  }
  // 2) o caminho até o ponto de uso, fatia a fatia
  const geo = sim.S.geo, N = sim.N;
  ctx.strokeStyle = "#fff";
  for (let s = 0; s < N; s++) for (const g of geo[s]) { ctx.lineWidth = wOf(g[2], g[3]) + 2.2; ctx.beginPath(); ctx.moveTo(g[0][0], g[0][1]); ctx.lineTo(g[1][0], g[1][1]); ctx.stroke(); }
  for (let s = 0; s < N; s++) {
    ctx.strokeStyle = col(sim.Tw[s]);
    for (const g of geo[s]) { ctx.lineWidth = wOf(g[2], g[3]); ctx.beginPath(); ctx.moveTo(g[0][0], g[0][1]); ctx.lineTo(g[1][0], g[1][1]); ctx.stroke(); }
  }
  // 3) setinhas andando quando a água corre
  if (P.phase !== "closed" && P.playing && sim.dt < Infinity) {
    const segs = [];
    let total = 0;
    for (let s = 0; s < N; s++) for (const g of geo[s]) { const L = Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]); if (L > 1e-6) { segs.push({ g, L, at: total }); total += L; } }
    const step = 16, speed = Math.min(60, 10 + sim.flow.q * 120), a = 1.4;
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 0.9;
    let j = 0;
    for (let d = (time * speed) % step; d < total; d += step) {
      while (j < segs.length - 1 && segs[j].at + segs[j].L < d) j++;
      const sg = segs[j], t = d - sg.at, ux = (sg.g[1][0] - sg.g[0][0]) / sg.L, uy = (sg.g[1][1] - sg.g[0][1]) / sg.L;
      const x = sg.g[0][0] + ux * t, y = sg.g[0][1] + uy * t;
      ctx.beginPath(); ctx.moveTo(x - ux * a - uy * a, y - uy * a + ux * a); ctx.lineTo(x, y); ctx.lineTo(x - ux * a + uy * a, y - uy * a - ux * a); ctx.stroke();
    }
  }
  // 3b) aquecedor ligado ao boiler: os tubos entre os dois, com a água andando no sentido em que ela anda
  //     em série, só quando a ducha desse sistema está aberta; em paralelo, a bombinha fica circulando
  const drawing = P.phase !== "closed" && P.playing && sim.dt < Infinity;
  const plantOn = (s) => !!(s.plant && s.plant.flows.length && (s.plant.kind === "paralelo" ? !!s.plant.pump : drawing && s === sysNow));
  for (const s of systems) {
    const pl = s.plant;
    if (!pl || !pl.flows.length) continue;
    const on = plantOn(s), Tb = pl.boiler ? +pl.boiler.t : 50, Thh = pl.heater ? +pl.heater.t : 50;
    for (const fl of pl.flows) {
      // de onde a água vem: em série antes, do aquecedor; em série depois e na ida do paralelo, do boiler; na volta do paralelo, do aquecedor
      const T = pl.kind === "antes" || fl.dir === "volta" ? Math.max(Thh, pl.kind === "paralelo" ? Tb : 0) : Tb;
      const pts = [];
      let w = 0, ret = false;
      for (const st of fl.steps) {
        const ed = st.ed, a = st.from === ed.u ? ed.a : ed.b, b = st.from === ed.u ? ed.b : ed.a;
        if (!pts.length) pts.push(a);
        pts.push(b);
        w = Math.max(w, wOf(ed.pipe.d, ed.pipe.mat)); ret = ret || ed.role === "ret";
        // a água que passou fica no tubo (e esfria com o resto, no Esfriar)
        const fe = P.field.byEdge.get(ed.i) || P.field.ret.find((x) => x.i === ed.i);
        if (on && fe) { if (fe.Tw.fill) { fe.Tw.fill(T); fe.Tm.fill(T); } else { fe.Tw = T; fe.Tm = T; } }
      }
      const fe0 = P.field.byEdge.get(fl.steps[0].ed.i) || P.field.ret.find((x) => x.i === fl.steps[0].ed.i);
      const Tnow = on ? T : fe0 ? (fe0.Tw.length ? fe0.Tw[0] : fe0.Tw) : Ta;
      ctx.beginPath(); pts.forEach((q, k) => k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
      ctx.setLineDash([]); ctx.strokeStyle = "#fff"; ctx.lineWidth = w + 2.2; ctx.stroke();
      if (ret) ctx.setLineDash([5, 3]);
      ctx.strokeStyle = col(Tnow); ctx.lineWidth = w; ctx.stroke();
      ctx.setLineDash([]);
      if (!on) continue;
      // setinhas no sentido da água
      const step = 14, speed = 22, a = 1.4;
      let total = 0;
      const segs = [];
      for (let k = 1; k < pts.length; k++) { const L = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); if (L > 1e-6) { segs.push({ p: pts[k - 1], q: pts[k], L, at: total }); total += L; } }
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 0.9;
      let j = 0;
      for (let d = (time * speed) % step; d < total; d += step) {
        while (j < segs.length - 1 && segs[j].at + segs[j].L < d) j++;
        const sg = segs[j], t = d - sg.at, ux = (sg.q[0] - sg.p[0]) / sg.L, uy = (sg.q[1] - sg.p[1]) / sg.L, x = sg.p[0] + ux * t, y = sg.p[1] + uy * t;
        ctx.beginPath(); ctx.moveTo(x - ux * a - uy * a, y - uy * a + ux * a); ctx.lineTo(x, y); ctx.lineTo(x - ux * a + uy * a, y - uy * a - ux * a); ctx.stroke();
      }
    }
  }
  // 4) equipamentos por cima
  const eg = P.eqGeom;
  for (const it of eg.items) {
    if (it.pts.length < 2) continue;
    ctx.beginPath(); it.pts.forEach((q, k) => k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
    if (it.closed) ctx.closePath();
    if (it.fill) { ctx.fillStyle = AQUA.cssRgb(it.fill); ctx.fill(); }
    if (it.stroke && it.w > 0) { ctx.strokeStyle = AQUA.cssRgb(it.stroke); ctx.lineWidth = it.w; ctx.stroke(); }
  }
  for (const t of eg.texts) {
    ctx.save();
    ctx.translate(t.p[0], t.p[1]); ctx.rotate(Math.atan2(t.r[1], t.r[0]));
    ctx.font = `700 ${t.size}px Arial, Helvetica, sans-serif`; ctx.textAlign = t.align === "l" ? "left" : "center";
    ctx.lineWidth = t.size * 0.35; ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.strokeText(t.s, 0, 0);
    ctx.fillStyle = AQUA.cssRgb(t.color || [0, 0, 0]); ctx.fillText(t.s, 0, 0);
    ctx.restore();
  }
  // bomba parada fica cinza (a de circulação de cada sistema)
  for (const s of systems.length ? systems : [an]) {
    if (!s.pump || (P.circ && s.ring)) continue;
    const e = s.pump, h = AQUA.eqHalf(m, e);
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.arc(e.p[0], e.p[1], Math.max(h[0], h[1]), 0, Math.PI * 2); ctx.fill();
  }
  // 5) etiquetas
  const fs = 11 / S;
  const pill = (x, y, txt, bg, anchor) => {
    txt = tr(txt);
    ctx.font = `700 ${fs}px Arial, Helvetica, sans-serif`;
    const w = ctx.measureText(txt).width + fs * 1.2, h = fs * 1.7, x0 = anchor === "r" ? x - w : anchor === "c" ? x - w / 2 : x;
    ctx.fillStyle = bg; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0, y - h / 2, w, h, h / 2); else ctx.rect(x0, y - h / 2, w, h); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, x0 + w / 2, y + fs * 0.05); ctx.textBaseline = "alphabetic";
  };
  const pe = an.points[P.point].eq, ph = AQUA.eqHalf(m, pe), Tout = N ? sim.Tw[N - 1] : Ta;
  const hot = Tout >= +m.par.tHot;
  pill(pe.p[0] + ph[0] + 4 / S, pe.p[1], AQUA.eqName(pe) + " · " + Math.round(Tout) + " °C", hot ? "#d71a1f" : "#2f7fe0");
  // retorno ligado à ida em mais de um ponto: a circulação volta pela ligação mais perto do aquecimento (o resto não circula)
  for (const s of systems.length ? systems : [an]) if (P.circ && s.ring && s.short) pill(s.short.p[0] + 5 / S, s.short.p[1] + 22 / S, "a circulação volta por aqui", "#b45f06");
  // aquecedor ligado ao boiler: avisa quando o aquecedor está trabalhando
  for (const s of systems) {
    const pl = s.plant;
    if (!pl || !pl.heater || !plantOn(s)) continue;
    const hh = AQUA.eqHalf(m, pl.heater), boost = pl.kind !== "depois" || +pl.heater.t >= +pl.boiler.t;
    pill(pl.heater.p[0], pl.heater.p[1] - hh[1] - 9 / S, boost ? "aquecedor ligado" : "aquecedor em espera", boost ? "#d71a1f" : "#6b7280", "c");
  }
  P.frontAt = null;
  if (P.phase === "open" && P.hotAt == null) {
    // a frente da água quente que chega primeiro na ducha: a última fatia quente antes da água fria que ainda está no fim do tubo.
    // (Não é a primeira água quente a partir do aquecedor: trocando de ducha, o tronco já está quente; e o aquecedor,
    // enquanto acende, manda um pouco de água fria atrás dessa água quente.)
    let front = N - 1;
    while (front >= 0 && sim.Tw[front] < +m.par.tHot) front--;
    if (front >= 0 && front < N - 1) {
      const g = geo[front][geo[front].length - 1];
      let Tf = sim.Tw[front];
      for (let s = Math.max(0, front - 10); s < front; s++) if (sim.Tw[s] > Tf) Tf = sim.Tw[s];
      if (g) { P.frontAt = [g[1][0], g[1][1]]; pill(g[1][0] + 5 / S, g[1][1] - 6 / S, "água quente chegando · " + Math.round(Tf) + " °C", "#d71a1f"); }
    }
  }
}

// ------------------------------------------------------------------ tela: barras e quadro

function aqPresUi() {
  const P = AqPres, brand = (typeof BRAND !== "undefined" && BRAND.short) || "Equiper";
  const pts = P.r.points.map((p, k) => ({ p, k })).filter((x) => x.p.ok);
  // escolher em qual ducha (ou outro ponto) fazer o teste
  const pick = pts.length > 1 ? el("div", { class: "aqp-pick", role: "group", "aria-label": "Ponto de uso do teste" }, [el("span", { text: "Testar" }),
    ...pts.map((x) => el("button", { "data-k": x.k, text: x.p.name, onclick: () => { if (P.point === x.k || P.coolAnim) return; P.point = x.k; Aq.point = x.p.eq.id; aqPresLoad(); } }))]) : null;
  const top = el("div", { class: "aqp-top" }, [
    el("b", { class: "aqp-brand", text: brand }), el("span", { class: "aqp-title", text: "Circulação de água quente" }),
    el("span", { class: "aqp-sub", text: (Doc.name || "").replace(/\.pdf$/i, "") }), el("span", { class: "sp" }),
    el("button", { class: "aqp-exit", onclick: aqPresExit }, [el("span", { text: "Sair da apresentação" }), el("kbd", { text: "Esc" })]),
  ]);
  const body = el("div", { "aria-live": "polite" });
  const card = el("div", { class: "aqp-card" }, [pick, body]);
  const play = el("button", { class: "aqp-play", onclick: aqPresPlay });
  const cool = el("button", { class: "aqp-esfriar", onclick: aqPresCool, title: "A água que ficou no tubo esfria até o tempo escolhido em “Tubo parado há”" });
  const segC = el("div", { class: "seg" });
  const segP = el("div", { class: "seg" });
  const hours = el("input", { type: "range", min: 0, max: 12, step: 0.25, value: String(P.hours), "aria-label": "Tubo parado há (horas)" });
  hours.addEventListener("input", () => { if (!P.coolAnim) aqPresSetHours(+hours.value); });
  const hoursLbl = el("span", { class: "aqp-hl" });
  const speed = el("div", { class: "aqp-speed" }, [1, 2, 5].map((s) => el("button", { "data-s": s, text: s + "×", onclick: () => { P.speed = s; aqPresUiState(); } })));
  // junto do botão "Com circulação": quanto tempo a água leva para dar a volta (só informa)
  const loop = el("div", { class: "aqp-loop", hidden: true });
  const bar = el("div", { class: "aqp-bar" }, [play, cool, el("div", { class: "aqp-circ" }, [segC, loop]), segP, el("div", { class: "aqp-sl" }, [hoursLbl, hours]), speed]);
  document.body.append(top, card, bar);
  P.ui = { roots: { top, card, bar }, play, cool, pick, segC, loop, segP, hours, hoursLbl, speed, card: body };
}
function aqPresPlay() {
  const P = AqPres;
  if (P.coolAnim) return;
  // depois de um banho, abrir de novo começa da água que ficou no tubo (para esfriar, o botão Esfriar)
  if (P.phase === "done") { Object.assign(P.sim, { t: 0, wasted: 0, acc: 0 }); P.tHot = P.sim.timeToHot(600); P.phase = "closed"; }
  if (P.phase === "closed") { P.phase = "open"; P.playing = true; P.hotAt = null; P.after = 0; P.fresh = false; }
  else P.playing = !P.playing;
  aqPresUiState();
}
/** "1 min 12 s", "38 s" */
function aqDurTxt(sec) {
  const s = Math.max(0, Math.round(sec));
  if (s < 90) return s + " s";
  const mi = Math.floor(s / 60), r = s % 60;
  return mi + " min" + (r ? " " + r + " s" : "");
}
/**
 * Com a circulação ligada, mostra junto do botão o tempo que a água leva, com a bomba andando, do boiler/aquecedor até o tê onde
 * começa o retorno e até a bomba (volume do tubo ÷ vazão da bomba). É só informação: não entra na simulação.
 */
function aqPresLoopInfo() {
  const P = AqPres, u = P.ui, sy = aqPresSys(), lp = sy.loop, box = u && u.loop;
  if (!box) return;
  // sem anel não há o que informar; com anel, a linha guarda o lugar (a barra não muda de altura ao ligar a circulação)
  box.hidden = !(sy.ring && lp);
  box.textContent = "";
  if (box.hidden) return;
  box.style.visibility = P.circ ? "" : "hidden";
  const src = sy.source ? AQUA.EQ[sy.source.type].label.toLowerCase() : "aquecimento", lit = (v) => AQUA.fmt(v, v < 10 ? 1 : 0) + " L";
  const parts = [el("span", null, [document.createTextNode("tê do retorno em "), el("b", { text: aqDurTxt(lp.tee.t) })])];
  if (lp.pump) parts.push(el("span", null, [document.createTextNode("bomba em "), el("b", { text: aqDurTxt(lp.pump.t) })]));
  parts.push(el("small", { text: "(a " + AQUA.fmt(lp.q, lp.q % 1 ? 1 : 0) + " L/min)" }));
  box.append(...parts);
  box.title = `Tempo de percurso da água com a bomba ligada (volume do tubo ÷ vazão da bomba): ${lit(lp.tee.V)} do ${src} até o tê onde começa o retorno` +
    (lp.pump ? `; ${lit(lp.pump.V)} até a bomba${lp.pump.on === "ret" ? ", pelo retorno" : ""}` : "") + `. A volta inteira tem ${lit(lp.total.V)} (${aqDurTxt(lp.total.t)}). É só informação: não muda a simulação. A vazão se ajusta na bomba, em Desenhar › Editar.`;
}
function aqPresUiState() {
  const P = AqPres, u = P.ui;
  if (!u) return;
  u.play.textContent = "";
  const lbl = P.phase === "closed" || P.phase === "done" ? ["play", "Abrir o chuveiro"] : P.playing ? ["pause", "Pausar"] : ["play", "Continuar"];
  u.play.append(ic(lbl[0], 20), el("span", { text: lbl[1] }));
  u.play.disabled = !!P.coolAnim;
  u.cool.textContent = "";
  u.cool.append(ic("snow", 18), el("span", { text: P.coolAnim ? "Esfriando…" : "Esfriar a água no tubo" }));
  u.cool.disabled = !!P.coolAnim;
  if (u.pick) for (const b of u.pick.querySelectorAll("button")) { const on = +b.dataset.k === P.point; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
  const segBtn = (on, label, fn, dis, title) => el("button", { class: on ? "on" : "", "aria-pressed": String(on), disabled: dis || false, title: title || "", onclick: fn, text: label });
  u.segC.textContent = "";
  const sy = aqPresSys(), noRing = !sy.ring;
  const cBtn = segBtn(P.circ, "Com circulação", () => { if (noRing) { aqPresNote(aqRingWhy(sy, P.an)); return; } if (P.coolAnim) return; P.circ = true; aqPresLoad(); }, false, noRing ? aqRingWhy(sy, P.an) : "");
  if (noRing) cBtn.classList.add("off");
  u.segC.append(segBtn(!P.circ, "Sem circulação", () => { if (P.coolAnim) return; P.circ = false; aqPresLoad(); }), cBtn);
  aqPresLoopInfo();
  u.segP.textContent = "";
  u.segP.hidden = !(+P.m.par.pPress > 0);
  u.segP.append(segBtn(!P.press, "Sem pressurização", () => { if (P.coolAnim) return; P.press = false; aqPresLoad(); }), segBtn(P.press, "Com pressurização", () => { if (P.coolAnim) return; P.press = true; aqPresLoad(); }));
  u.hoursLbl.textContent = P.fresh || P.coolAnim ? "Tubo parado há " + aqHoursTxt(P.hours) : "Ao esfriar: " + aqHoursTxt(P.hours, true) + " parado";
  u.hours.disabled = !!P.coolAnim;
  for (const b of u.speed.children) b.classList.toggle("on", +b.dataset.s === P.speed);
}
/** Aviso dentro da apresentação (os avisos normais ficam escondidos nela). */
function aqPresNote(text) {
  const P = AqPres;
  if (!P.ui) return;
  if (P.ui.note) P.ui.note.remove();
  const n = el("div", { class: "aqp-note", role: "status", text });
  document.body.append(n);
  P.ui.note = n; P.ui.roots.note = n;
  setTimeout(() => { if (P.ui && P.ui.note === n) { n.remove(); P.ui.note = null; delete P.ui.roots.note; } }, 6000);
}
function aqHoursTxt(h, short) {
  if (h <= 0) return short ? "0 min" : "0 min (logo depois de um banho)";
  if (h < 1) return Math.round(h * 60) + " min";
  const H = Math.floor(h), M = Math.round((h - H) * 60);
  return H + " h" + (M ? " " + String(M).padStart(2, "0") : "");
}
function aqPresCard() {
  const P = AqPres, c = P.ui && P.ui.card, sim = P.sim;
  if (!c || !sim) return;
  const m = P.m, N = sim.N, Tout = N ? sim.Tw[N - 1] : +m.par.tAmb, name = AQUA.eqName(P.an.points[P.point].eq);
  const tH = P.tHot && P.tHot.t;
  const t = P.phase === "closed" ? 0 : sim.t;
  const s = P.times.s, cc = P.times.c;
  const sec = (v) => v == null ? "—" : v < 1 ? "na hora" : AQUA.fmtTime(v);
  let sub;
  if (P.coolAnim) sub = "a água parada no tubo está esfriando";
  else if (P.phase === "closed") sub = tH == null ? "a água quente não chega (sem pressão?)" : tH < 1 ? "a água já sai quente" : "a água quente vai levar " + AQUA.fmtTime(tH);
  else if (P.hotAt != null) sub = "água quente chegou em " + (P.hotAt < 1 ? "menos de 1 s" : AQUA.fmt(P.hotAt, 1) + " s");
  else sub = tH != null ? "a água quente chega em ~" + Math.max(0, Math.ceil(tH - t)) + " s" : "esperando…";
  const prog = tH ? Math.min(1, t / tH) : (P.hotAt != null ? 1 : 0);
  const key = [P.phase, Math.floor(t * 10), Math.round(Tout), P.hotAt != null, P.circ, P.press, P.point, P.hours, !!P.coolAnim].join("|");
  if (c.dataset.k === key) return;
  c.dataset.k = key;
  const hot = Tout >= +m.par.tHot;
  const rows = [
    `<div class="aqp-l">${P.phase === "closed" ? "Chuveiro fechado" : "Chuveiro aberto há"}</div>`,
    `<div class="aqp-t">${P.phase === "closed" ? "0" : Math.floor(t)}<small> s</small></div>`,
    `<div class="aqp-bar2"><i style="width:${Math.round(prog * 100)}%"></i></div>`,
    `<div class="aqp-s${P.hotAt != null ? " ok" : ""}">${sub}</div>`,
    `<div class="aqp-r"><span>Água na ${name.toLowerCase()}</span><b style="color:${hot ? "#d71a1f" : "#2f7fe0"}">${Math.round(Tout)} °C</b></div>`,
    `<div class="aqp-r"><span>Água fria jogada fora</span><b>${AQUA.fmt(P.phase === "closed" ? 0 : Math.min(sim.wasted, P.hotAt != null && P.tHot.wasted != null ? P.tHot.wasted : sim.wasted), 1)} L</b></div>`,
    `<div class="aqp-r"><span>Vazão · pressão</span><b>${AQUA.fmt(sim.flow.q * 60, 1)} L/min · ${AQUA.fmt(sim.P, 0)} mca</b></div>`,
    `<div class="aqp-cmp"><span class="aqp-cmph">Tubo parado há ${aqHoursTxt(P.coolAnim ? P.coolAnim.to : P.hours, true)}</span><span>Sem circulação</span><b class="r">${sec(s && s.t)}</b>`,
  ];
  if (cc) {
    rows.push(`<span>Com circulação</span><b class="g">${sec(cc.t)}</b>`);
    if (s && s.wasted != null && cc.wasted != null) rows.push(`<span>Economia por banho</span><b>${AQUA.fmt(Math.max(0, s.wasted - cc.wasted), 1)} L</b>`);
  }
  rows.push("</div>");
  const sy = aqPresSys(), plant = aqPlantTxt(sy);
  if (plant) rows.push(`<div class="aqp-plant"><b>${escapeHtml(plant.title)}</b>${escapeHtml(plant.text)}</div>`);
  if (sy.short) rows.push(`<div class="aqp-short"><b>Retorno ligado à ida em ${sy.short.count} pontos.</b> A circulação volta pela ligação mais perto do aquecimento; o que fica depois dela não circula e esfria.</div>`);
  rows.push(`<div class="aqp-leg"><i></i><span>fria · ${Math.round(+m.par.tAmb)} °C</span><span>quente · ${Math.round(+m.par.tHot)} °C ou mais</span></div>`);
  c.innerHTML = rows.join("");
}

function aqPresKey(e) {
  if (!AqPres.on) return;
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); aqPresExit(); return; }
  if (e.key === " " && !(e.target && /^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName) && e.target.type !== "range")) { e.preventDefault(); e.stopPropagation(); aqPresPlay(); return; }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { e.stopPropagation(); }
  if (e.key === "Delete" || e.key === "Backspace") { e.stopPropagation(); e.preventDefault(); }
}
document.addEventListener("fullscreenchange", () => { if (AqPres.on && !document.fullscreenElement && AqPres.fs) { AqPres.fs = false; aqPresExit(); } });
