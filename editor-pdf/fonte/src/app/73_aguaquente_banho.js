/*
 * Água quente · simulação do banheiro: uma vista (esquema, não a elevação real) com as chegadas de quente e
 * de fria, os registros, o Y misturador, o tubo até a ducha (de parede ou de teto), o jato proporcional à
 * vazão e uma pessoa no banho. Mexendo num registro, a água nova entra no tubo com outra cor e o cronômetro
 * conta até ela chegar na ducha. O modelo fica em aqua.js (makeBath); as opções ficam guardadas no trajeto
 * do banheiro (ao fechar, se algo mudou, é um passo do Desfazer).
 */

const AqBan = { on: false };
if (/[?&]teste\b/.test(location.search)) window.__aqBan = AqBan;

function aqBathOpen(i, id) {
  if (AqBan.on || AqPres.on) return;
  const o = aqObj(i);
  if (!o) return;
  const m = JSON.parse(JSON.stringify(o.m)), sim = AQUA.makeBath(m, id);
  if (!sim) return;
  if (!(sim.info.D > 0.05)) { toast("Confira a escala da folha: o trajeto do banheiro ficou sem comprimento."); return; }
  aqFinish(); ovClear("tool"); ovClear("hover");
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  sim.comfort(38);
  Object.assign(AqBan, { on: true, i, id, m, sim, dirty: false, raf: 0, last: 0, time: 0, clock: 0, speed: 1, medOpen: false, person: { x: null, out: true, why: "" }, view: null, ui: null });
  aqBanUi();
  window.addEventListener("keydown", aqBanKey, true);
  window.addEventListener("resize", aqBanFit);
  aqBanFit();
  AqBan.raf = requestAnimationFrame(aqBanFrame);
}
function aqBanClose() {
  const B = AqBan;
  if (!B.on) return;
  B.on = false;
  cancelAnimationFrame(B.raf);
  window.removeEventListener("keydown", aqBanKey, true);
  window.removeEventListener("resize", aqBanFit);
  for (const n of Object.values(B.ui.roots)) n.remove();
  B.ui = null;
  if (B.dirty) aqCommit(B.i, B.m, "banheiro " + B.sim.info.n);
  else if (Tool && Tool.id === "agua") renderPanel();
}
function aqBanKey(e) {
  if (!AqBan.on) return;
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); aqBanClose(); return; }
  e.stopPropagation();   // os atalhos do editor ficam parados enquanto a simulação está aberta
}
/** Muda uma opção, altura ou temperatura do banheiro: refaz a simulação com os registros como estavam. */
function aqBanChange(fn) {
  const B = AqBan, p = B.m.pipes.find((x) => x.id === B.id), old = B.sim;
  p.bath = Object.assign({}, p.bath);
  fn(p.bath, B.m.par);
  B.dirty = true;
  const sim = AQUA.makeBath(B.m, B.id);
  sim.set(old.ctl, old.press); sim.fill();
  B.sim = sim;
  B.person.x = null;
  aqBanCard(); aqBanBar(); aqBanFit();
}

// ------------------------------------------------------------------ tela: barra de cima, quadro e registros

function aqBanUi() {
  const B = AqBan, brand = (typeof BRAND !== "undefined" && BRAND.short) || "Equiper", inf = B.sim.info;
  const cv = el("canvas", { class: "aqb-cv" });
  const root = el("div", { class: "aqb" }, [cv]);
  const top = el("div", { class: "aqp-top" }, [
    el("b", { class: "aqp-brand", text: brand }), el("span", { class: "aqp-title", text: "Simulação do banheiro" }),
    el("span", { class: "aqp-sub", text: inf.name + (inf.duc ? " · " + AQUA.eqName(inf.duc) : "") + " · " + (Doc.name || "").replace(/\.pdf$/i, "") }), el("span", { class: "sp" }),
    el("button", { class: "aqp-exit", onclick: aqBanClose }, [el("span", { text: "Fechar a simulação" }), el("kbd", { text: "Esc" })]),
  ]);
  const card = el("div", { class: "aqp-card aqb-card" }), bar = el("div", { class: "aqp-bar aqb-bar" });
  document.body.append(root, top, card, bar);
  B.ui = { roots: { root, top, card, bar }, cv, card, bar, live: {} };
  aqBanCard(); aqBanBar();
}
function aqBanCard() {
  const B = AqBan, sim = B.sim, c = sim.cfg, par = sim.info.par, uni = c.reg === "unico", card = B.ui.card;
  const row = (label, seg) => el("div", { class: "aqb-opt" }, [el("span", { text: label }), seg]);
  const segReg = P_.seg([{ v: "unico", label: "Único" }, { v: "duplo", label: "Duplos" }], c.reg, (v) => aqBanChange((b) => { b.reg = v; }));
  const segMix = P_.seg([{ v: "reg", label: "Y nos registros", title: "Y misturador perto dos registros: a água misturada anda o tubo todo até a ducha" },
    { v: "eqp", label: "Solução Equiper", title: "Quente e fria seguem separadas e o Y fica perto da ducha" }], uni ? "" : c.mix, (v) => aqBanChange((b) => { b.mix = v; }));
  if (uni) for (const b of segMix.querySelectorAll("button")) b.disabled = true;
  const segDuc = P_.seg([{ v: "parede", label: "De parede" }, { v: "teto", label: "De teto" }], c.duc, (v) => aqBanChange((b) => { b.duc = v; }));
  const live = B.ui.live = {};
  const mk = (k, tag, cls) => (live[k] = el(tag, { class: cls || "" }));
  // legenda: as cores são de propósito bem diferentes entre si, para a mudança aparecer no tubo
  const stops = [];
  for (let T = 24; T <= 48; T += 2) stops.push(AQUA.cssRgb(AQUA.bathColor(T)) + " " + Math.round((T - 24) / 24 * 100) + "%");
  const leg = el("div", { class: "aqb-leg" }, [el("i", { style: { background: "linear-gradient(90deg, " + stops.join(", ") + ")" } }),
    el("span", { text: "fria" }), el("span", { text: "36 a 40 °C: confortável" }), el("span", { text: "quente" })]);
  const num = (v, min, max, step, unit, label, fn) => aqNum(v, min, max, step, unit, label, (x) => aqBanChange((b, pr) => fn(x, b, pr)));
  const med = el("details", { class: "aqb-med" }, [
    el("summary", { text: "Medidas e temperaturas" }),
    aqKv("Misturador (registros)", num(c.hMix, 0.3, 1.6, 0.05, "m", "Altura do misturador", (x, b) => { b.hMix = x; }), "altura na parede"),
    c.duc === "parede" ? aqKv("Trecho horizontal", num(c.hRun, 0.2, 2.5, 0.05, "m", "Altura do trecho horizontal", (x, b) => { b.hRun = x; })) : null,
    c.duc === "parede" ? aqKv("Ducha", num(c.hDuc, 1.7, 2.6, 0.05, "m", "Altura da ducha", (x, b) => { b.hDuc = x; })) : null,
    aqKv("Forro", num(c.hTeto, 2.2, 4, 0.05, "m", "Altura do forro", (x, b) => { b.hTeto = x; })),
    aqKv("Vazão da ducha", num(sim.q0, 1, 80, 0.5, "L/min", "Vazão da ducha", (x, b) => { b.q = x; }), "com " + AQUA.fmt(+par.pRef, 0) + " mca"),
    aqKv("Água quente", num(sim.Th, 30, 85, 1, "°C", "Temperatura da água quente nos registros", (x, b) => { b.tq = x; }), "nos registros"),
    aqKv("Água fria", el("span", { class: "aqb-ro", text: AQUA.fmt(sim.Tc, 0) + " °C" }), "a de Dados › Ambiente e água fria"),
    aqKv("A pessoa sai abaixo de", num(+par.tMin, 20, 36, 1, "°C", "A pessoa sai abaixo de", (x, b, pr) => { pr.tMin = x; })),
    aqKv("A pessoa sai acima de", num(+par.tMax, 40, 60, 1, "°C", "A pessoa sai acima de", (x, b, pr) => { pr.tMax = x; })),
  ]);
  med.open = !!B.medOpen;
  med.addEventListener("toggle", () => { B.medOpen = med.open; });
  card.textContent = "";
  card.append(
    el("div", { class: "aqb-opts" }, [row("Registro", segReg), row("Mistura", segMix), uni ? el("div", { class: "aqb-optn", text: "Com registro único, a mistura é feita nele mesmo." }) : null, row("Ducha", segDuc)]),
    el("div", { class: "aqp-l", text: "Da mexida no registro até a ducha" }),
    mk("sw", "div", "aqp-t"), mk("swsub", "div", "aqp-s"),
    el("div", { class: "aqp-r" }, [el("span", { text: "Água na ducha" }), mk("tout", "b")]),
    mk("feel", "div", "aqp-s aqb-feel"),
    el("div", { class: "aqp-r" }, [el("span", { text: "Vazão da ducha" }), mk("q", "b")]),
    el("div", { class: "aqp-r" }, [el("span", { text: "Pressão" }), mk("p", "b")]),
    el("div", { class: "aqp-r" }, [el("span", { text: "Água misturada no tubo" }), mk("v", "b")]),
    mk("delay", "div", "aqp-s"),
    leg, med,
  );
}
const AQB_SPEEDS = [{ s: 0.25, l: "¼×", t: "4 vezes mais devagar" }, { s: 0.5, l: "½×", t: "2 vezes mais devagar" }, { s: 1, l: "1×", t: "No tempo real" }, { s: 2, l: "2×", t: "2 vezes mais rápido" }, { s: 5, l: "5×", t: "5 vezes mais rápido" }];
function aqBanBar() {
  const B = AqBan, sim = B.sim, uni = sim.cfg.reg === "unico", bar = B.ui.bar, hasP = +sim.info.par.pPress > 0;
  const slider = (cls, label, key) => {
    const val = el("b"), inp = el("input", { type: "range", min: 0, max: 100, step: 1, value: String(Math.round(sim.ctl[key] * 100)), "aria-label": label });
    const show = () => { val.textContent = key === "x" ? Math.round(B.sim.Tc + (+inp.value / 100) * (B.sim.Th - B.sim.Tc)) + " °C" : inp.value + "%"; };
    inp.addEventListener("input", () => { B.sim.set({ [key]: +inp.value / 100 }); show(); });
    // ao soltar, a água da nova mistura começa a ser cronometrada
    inp.addEventListener("change", () => { B.sim.set({ [key]: +inp.value / 100 }); B.sim.mark(); show(); });
    show();
    return el("div", { class: "aqb-sl " + cls }, [el("label", null, [el("span", { text: label }), val]), inp]);
  };
  const segP = P_.seg([{ v: "s", label: "Sem pressurização" }, { v: "c", label: "Com pressurização", title: hasP ? "" : "Informe a pressão com pressurizador em Dados e resultado" }], sim.press ? "c" : "s",
    (v) => { if (v === "c" && !hasP) return; B.sim.set(null, v === "c"); aqBanBar(); });
  if (!hasP) segP.lastChild.disabled = true;
  // velocidade do tempo, como na apresentação: mais devagar para acompanhar a água no tubo, mais rápido para não esperar
  const speed = el("div", { class: "aqp-speed aqb-speed", role: "group", "aria-label": "Velocidade do tempo" }, AQB_SPEEDS.map((v) => el("button", { class: B.speed === v.s ? "on" : "", "aria-pressed": String(B.speed === v.s), title: v.t, text: v.l, onclick: () => { B.speed = v.s; aqBanBar(); } })));
  const again = el("button", { class: "aqb-again", title: "Volta os registros para um banho a 38 °C, com o tubo já cheio dessa água", onclick: () => { B.sim.comfort(38); aqBanBar(); } }, [ic("refresh", 17), el("span", { text: "Recomeçar" })]);
  bar.textContent = "";
  bar.append(...(uni ? [slider("o", "Abertura do registro", "o"), slider("t", "Temperatura", "x")] : [slider("q", "Registro de quente", "h"), slider("f", "Registro de fria", "c")]), segP, speed, again);
}
/** Números do quadro (só troca o texto quando ele muda). */
function aqBanLive() {
  const B = AqBan, L = B.ui.live, sim = B.sim, f = sim.flow, on = f.q > 0, fmt = AQUA.fmt;
  const set = (n, html, cls) => { if (n.__h !== html) { n.__h = html; n.innerHTML = html; } if (cls != null && n.__c !== cls) { n.__c = cls; n.className = cls; } };
  const mk = sim.marks[sim.marks.length - 1];
  set(L.sw, fmt(mk ? (mk.done ? mk.arr : mk.t) : 0, 1) + "<small> s</small>");
  set(L.swsub, !mk ? "mexa num registro para medir" : mk.done ? `a água a ${Math.round(mk.T)} °C chegou na ducha` : `a água a ${Math.round(mk.T)} °C está a caminho da ducha`, "aqp-s" + (mk && mk.done ? " ok" : ""));
  const feel = on ? AQUA.bathFeel(sim.out, sim.info.par) : null;
  set(L.tout, on ? `<i class="aqb-chip" style="background:${AQUA.cssRgb(AQUA.bathColor(sim.out))}"></i>${fmt(sim.out, 1)} °C` : "—");
  set(L.feel, !on ? "ducha fechada" : feel.label + (feel.out ? ": a pessoa sai de baixo da ducha" : ""), "aqp-s aqb-feel" + (feel ? " " + feel.k : ""));
  set(L.q, on ? fmt(f.lpm, 1) + " L/min · " + AQUA.flowRating(f.lpm).label : "fechada");
  set(L.p, fmt(f.P, f.P % 1 ? 1 : 0) + " mca" + (sim.press ? " · pressurizado" : ""));
  set(L.v, fmt(sim.g.Lmix, 2) + " m · " + fmt(sim.V, 2) + " L");
  set(L.delay, on ? `nesta vazão, a água leva ${fmt(f.delay, 1)} s do Y até a ducha` : "abra um registro");
}

// ------------------------------------------------------------------ enquadramento e animação

function aqBanFit() {
  const B = AqBan;
  if (!B.on || !B.ui) return;
  const cv = B.ui.cv, dpr = window.devicePixelRatio || 1, W = window.innerWidth, H = window.innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const card = B.ui.card.getBoundingClientRect(), bar = B.ui.bar.getBoundingClientRect();
  const area = { l: 28, t: 54 + 16, r: card.left - 24, b: bar.top - 16 };
  const g = B.sim.g, x0 = -1.0, x1 = g.head.x + 1.35, z0 = -0.38, z1 = g.cfg.hTeto + 0.5;
  const aw = Math.max(200, area.r - area.l), ah = Math.max(160, area.b - area.t);
  const S = Math.min(aw / (x1 - x0), ah / (z1 - z0), 240);
  const ox = area.l + (aw - (x1 - x0) * S) / 2 - x0 * S, oy = area.t + (ah + (z1 - z0) * S) / 2 + z0 * S;
  B.view = { S, dpr, W, H, x0, x1, z0, z1, area, X: (x) => ox + x * S, Y: (z) => oy - z * S };
}
function aqBanFrame(ts) {
  const B = AqBan;
  if (!B.on) return;
  const dt = B.last ? Math.min(0.1, (ts - B.last) / 1000) : 0;
  B.last = ts; B.time += dt;
  // o tempo da simulação anda mais devagar ou mais rápido (o cronômetro conta esse tempo); a pessoa se mexe no tempo real
  B.clock += dt * B.speed;
  B.sim.advance(dt * B.speed);
  aqBanPerson(dt);
  aqBanDraw();
  aqBanLive();
  B.raf = requestAnimationFrame(aqBanFrame);
}
/** A pessoa fica embaixo da ducha enquanto a água está suportável; fria ou quente demais, sai de lado e reclama. */
function aqBanPerson(dt) {
  const B = AqBan, sim = B.sim, P = B.person, par = sim.info.par, on = sim.flow.q > 0, T = sim.out;
  const lo = +par.tMin || 33, hi = +par.tMax || 44;
  if (!on) { P.out = true; P.why = ""; }
  else if (T < lo) { P.out = true; P.why = "fria"; }
  else if (T > hi) { P.out = true; P.why = "quente"; }
  else if (P.out && (P.why === "" || (P.why === "fria" && T >= lo + 0.5) || (P.why === "quente" && T <= hi - 0.5))) { P.out = false; P.why = ""; }
  const under = sim.g.head.x, target = P.out ? under + 0.85 : under;
  if (P.x == null) P.x = target;
  const step = 1.8 * dt;
  P.x = Math.abs(target - P.x) <= step ? target : P.x + Math.sign(target - P.x) * step;
}

// ------------------------------------------------------------------ desenho

function aqBanDraw() {
  const B = AqBan, V = B.view, sim = B.sim, g = sim.g, c = g.cfg, ctx = B.ui.cv.getContext("2d");
  if (!V) return;
  const { S, X, Y } = V, time = B.time, clock = B.clock, f = sim.flow, on = f.q > 0, fmt = AQUA.fmt;
  const css = (T) => AQUA.cssRgb(AQUA.bathColor(T));
  const FONT = "Arial, Helvetica, sans-serif";
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  ctx.clearRect(0, 0, V.W, V.H);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const pw = clamp(S * 0.045, 5, 9);
  const path = (pts) => { ctx.beginPath(); pts.forEach((q, k) => (k ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); };
  const line = (pts, color, w) => { path(pts); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); };
  const text = (s, x, y, o) => {
    o = o || {}; s = tr(s);
    ctx.font = `${o.bold ? 700 : 500} ${o.size || 11.5}px ${FONT}`; ctx.textAlign = o.align || "left"; ctx.textBaseline = o.base || "middle";
    if (o.halo !== false) { ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.strokeText(s, x, y); }
    ctx.fillStyle = o.color || "#5d6673"; ctx.fillText(s, x, y);
    ctx.textBaseline = "alphabetic";
  };
  const rrect = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  /** Etiqueta arredondada; a letra fica escura em fundo claro (amarelo). */
  const pill = (x, y, txt, rgb, anchor) => {
    txt = tr(txt);
    ctx.font = `700 12px ${FONT}`;
    const w = ctx.measureText(txt).width + 16, h = 21, x0 = anchor === "r" ? x - w : anchor === "c" ? x - w / 2 : x;
    ctx.fillStyle = AQUA.cssRgb(rgb); rrect(x0, y - h / 2, w, h, h / 2); ctx.fill();
    ctx.fillStyle = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] > 0.62 ? "#222" : "#fff";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, x0 + w / 2, y + 0.5); ctx.textBaseline = "alphabetic";
    return w;
  };

  // 1) o cômodo: parede, forro e piso
  const xl = X(V.x0 + 0.12), xr = X(V.x1 - 0.05), yf = Y(0), yc = Y(c.hTeto);
  ctx.fillStyle = "#eef1f5"; ctx.fillRect(xl, Y(V.z1 - 0.06), xr - xl, yc - Y(V.z1 - 0.06));
  ctx.fillStyle = "#f8f9fb"; ctx.fillRect(xl, yc, xr - xl, yf - yc);
  ctx.strokeStyle = "#aab2bd"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xl, yc); ctx.lineTo(xr, yc); ctx.stroke();
  ctx.fillStyle = "#8d96a3"; ctx.fillRect(xl, yf, xr - xl, 7);
  // alturas (régua à esquerda)
  const marks = [[c.hMix, "registros"], [c.hTeto, "forro"]];
  if (!g.teto) marks.push([c.hRun, "trecho horizontal"], [c.hDuc, "ducha"]);
  for (const [z, name] of marks) {
    ctx.strokeStyle = "#c3c9d2"; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(xl, Y(z)); ctx.lineTo(X(-0.45), Y(z)); ctx.stroke(); ctx.setLineDash([]);
    text(fmt(z, 2) + " m", xl + 6, Y(z) - 8, { size: 11, bold: true, color: "#7a8492" });
    text(name, xl + 6, Y(z) + 8, { size: 10.5, color: "#98a1ad" });
  }
  // distância medida na planta
  const yd = Y(-0.2);
  ctx.strokeStyle = "#058066"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(0), yd); ctx.lineTo(X(g.D), yd);
  for (const x of [0, g.D]) { ctx.moveTo(X(x), yd - 5); ctx.lineTo(X(x), yd + 5); }
  ctx.stroke();
  text(fmt(sim.info.D, 2) + " m do registro até a ducha (medido na planta)", (X(0) + X(g.D)) / 2, yd + 13, { align: "center", bold: true, color: "#058066", size: 11.5 });

  // 2) chegadas e tubos separados (quente e fria puras)
  const colH = css(sim.Th), colC = css(sim.Tc);
  for (const sp of g.supply.concat(g.branch)) line(sp.pts, "#fff", pw + 3);
  for (const sp of g.supply.concat(g.branch)) line(sp.pts, sp.k === "q" ? colH : colC, pw);
  const hx = g.supply[0].pts[0][0], cx0 = g.supply[1].pts[0][0];
  text("quente " + fmt(sim.Th, 0) + " °C", X(hx) - pw - 5, Y(0.3), { align: "right", bold: true, color: colH });
  text("fria " + fmt(sim.Tc, 0) + " °C", X(cx0) + pw + 5, Y(0.3), { bold: true, color: colC });

  // 3) tubo com a água misturada: cada fatia com a cor da sua temperatura
  line(g.mixed, "#fff", pw + 3);
  const geo = sim.S.geo, N = sim.N;
  ctx.lineWidth = pw;
  for (let s = 0; s < N; s++) {
    ctx.strokeStyle = css(sim.Tw[s]);
    for (const q of geo[s]) { ctx.beginPath(); ctx.moveTo(X(q[0][0]), Y(q[0][1])); ctx.lineTo(X(q[1][0]), Y(q[1][1])); ctx.stroke(); }
  }
  // setinhas na velocidade da água
  const segs = [];
  let total = 0;
  for (let k = 1; k < g.mixed.length; k++) { const a = [X(g.mixed[k - 1][0]), Y(g.mixed[k - 1][1])], b = [X(g.mixed[k][0]), Y(g.mixed[k][1])], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 0.5) { segs.push({ a, b, L, at: total }); total += L; } }
  const along = (d) => { let j = 0; while (j < segs.length - 1 && segs[j].at + segs[j].L < d) j++; const sg = segs[j], t = clamp((d - sg.at) / sg.L, 0, 1); return { x: sg.a[0] + (sg.b[0] - sg.a[0]) * t, y: sg.a[1] + (sg.b[1] - sg.a[1]) * t, ux: (sg.b[0] - sg.a[0]) / sg.L, uy: (sg.b[1] - sg.a[1]) / sg.L }; };
  if (on && total > 30) {
    const vel = f.q / (sim.V / g.Lmix) * S, step = 26, a = pw * 0.36;
    ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.lineWidth = 1.6;
    for (let d = (clock * vel) % step; d < total; d += step) { const p = along(d); ctx.beginPath(); ctx.moveTo(p.x - p.ux * a - p.uy * a, p.y - p.uy * a + p.ux * a); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x - p.ux * a + p.uy * a, p.y - p.uy * a - p.ux * a); ctx.stroke(); }
  }
  // marcas das mudanças a caminho da ducha
  sim.marks.forEach((mk, k) => {
    if (mk.done || !on || !(sim.V > 0)) return;
    const p = along(mk.v / sim.V * total);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#111"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, pw * 0.72, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (k >= sim.marks.length - 2) pill(p.x + (Math.abs(p.uy) > 0.5 ? -pw - 6 : 0), p.y - (Math.abs(p.uy) > 0.5 ? 0 : pw + 14), Math.round(mk.T) + " °C", AQUA.bathColor(mk.T), Math.abs(p.uy) > 0.5 ? "r" : "c");
  });

  // 4) Y misturador e registros
  const R = clamp(S * 0.085, 11, 17);
  if (!g.uni) {
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(X(g.y[0]), Y(g.y[1]), pw * 0.62, 0, Math.PI * 2); ctx.fill();
    if (g.eqp) text("Y misturador", X(g.y[0]) - pw - 8, Y(g.y[1]) + (g.teto ? 16 : 0), { align: "right", bold: true, color: "#222" });
    else text("Y misturador", X(g.valves[1].p[0]) + R + 4, Y(g.y[1] - 0.03), { bold: true, color: "#222" });
  }
  for (const v of g.valves) {
    const x = X(v.p[0]), y = Y(v.p[1]), open = v.k === "q" ? sim.ctl.h : v.k === "f" ? sim.ctl.c : sim.ctl.o;
    const col = v.k === "q" ? colH : v.k === "f" ? colC : "#333";
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#d5d9df"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (open > 0.005) { ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(open, 0, 1)); ctx.stroke(); }
    text(v.k === "q" ? "Q" : v.k === "f" ? "F" : "M", x, y + 0.5, { align: "center", bold: true, size: 12, color: col, halo: false });
    if (v.k === "mono") text("registro único · " + Math.round(open * 100) + "%", x + R + 8, y, { bold: true, color: "#222" });
    else text(Math.round(open * 100) + "%", x + (v.k === "q" ? -R - 7 : R + 7), y, { align: v.k === "q" ? "right" : "left", bold: true, color: col });
  }

  // 5) ducha
  const hp = g.head.p, dl = Math.hypot(g.head.dir[0], g.head.dir[1]), dir = [g.head.dir[0] / dl, g.head.dir[1] / dl], perp = [-dir[1], dir[0]];
  const hl = g.teto ? 0.07 : 0.12, w0 = g.teto ? 0.05 : 0.04, w1 = g.teto ? 0.15 : 0.11;
  const at = (t, u) => [hp[0] + dir[0] * t + perp[0] * u, hp[1] + dir[1] * t + perp[1] * u];
  path([at(0, -w0), at(hl, -w1), at(hl, w1), at(0, w0)]); ctx.closePath(); ctx.fillStyle = "#59626e"; ctx.fill();
  if (g.teto) text("2 joelhos de 45° + 1 de 90°", X(g.D - 0.2), Y(c.hTeto + 0.36), { align: "center", size: 10.5, color: "#7a8492" });

  // 6) a pessoa
  const P = B.person, feel = on ? AQUA.bathFeel(sim.out, sim.info.par) : null, complain = on && P.out && P.why;
  const px = X(P.x == null ? g.head.x : P.x) + (complain && P.why === "fria" ? Math.sin(time * 38) * 1.6 : 0), u = S;
  const hotOut = complain && P.why === "quente";            // água quente demais: sai com os braços para cima
  P.armsUp = !!hotOut;
  const bodyCol = complain ? (P.why === "fria" ? "#9dbcec" : "#f1a59c") : "#b3bac4";
  ctx.fillStyle = bodyCol;
  ctx.beginPath(); ctx.arc(px, yf - 1.6 * u, 0.105 * u, 0, Math.PI * 2); ctx.fill();
  rrect(px - 0.17 * u, yf - 1.46 * u, 0.34 * u, 0.64 * u, 0.08 * u); ctx.fill();
  if (hotOut) {
    const wave = Math.sin(time * 9) * 0.03;
    ctx.strokeStyle = bodyCol; ctx.lineWidth = 0.07 * u;
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(px + sd * 0.2 * u, yf - 1.4 * u); ctx.lineTo(px + sd * (0.33 + sd * wave) * u, yf - 1.93 * u); ctx.stroke(); }
  } else {
    rrect(px - 0.255 * u, yf - 1.44 * u, 0.07 * u, 0.56 * u, 0.035 * u); ctx.fill();
    rrect(px + 0.185 * u, yf - 1.44 * u, 0.07 * u, 0.56 * u, 0.035 * u); ctx.fill();
  }
  rrect(px - 0.15 * u, yf - 0.86 * u, 0.135 * u, 0.86 * u, 0.05 * u); ctx.fill();
  rrect(px + 0.015 * u, yf - 0.86 * u, 0.135 * u, 0.86 * u, 0.05 * u); ctx.fill();

  // 7) jato: quanto mais vazão, mais fios, mais abertos e mais grossos
  if (on) {
    const n = clamp(Math.round(f.lpm * 0.75), 2, 26), spread = clamp(4 + f.lpm * 0.45, 5, 20) * Math.PI / 180;
    const col = AQUA.bathColor(sim.out);
    ctx.strokeStyle = `rgba(${Math.round(col[0] * 255)},${Math.round(col[1] * 255)},${Math.round(col[2] * 255)},.82)`;
    ctx.lineWidth = clamp(1.2 + f.lpm * 0.035, 1.4, 2.8);
    ctx.setLineDash([7, 6]); ctx.lineDashOffset = -clock * clamp(60 + f.lpm * 6, 80, 260);
    for (let k = 0; k < n; k++) {
      const uu = n > 1 ? k / (n - 1) * 2 - 1 : 0, a = uu * spread, d = [dir[0] * Math.cos(a) - dir[1] * Math.sin(a), dir[0] * Math.sin(a) + dir[1] * Math.cos(a)];
      const st = at(hl, uu * w1 * 0.9), t = d[1] < -0.05 ? st[1] / -d[1] : 0;
      ctx.beginPath(); ctx.moveTo(X(st[0]), Y(st[1])); ctx.lineTo(X(st[0] + d[0] * t), Y(0)); ctx.stroke();
    }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }

  // 8) etiquetas: vazão na ducha, temperatura no jato, a reclamação
  const hx0 = X(hp[0]), hy0 = Y(hp[1]);
  const qTxt = on ? fmt(f.lpm, 1) + " L/min · " + AQUA.flowRating(f.lpm).label : "ducha fechada";
  if (g.teto) pill(hx0 - 22, hy0 + 22, qTxt, [0.11, 0.11, 0.11], "r"); else pill(hx0 - 6, hy0 - 22, qTxt, [0.11, 0.11, 0.11], "c");
  if (on) pill(X(g.head.x) + (P.out ? 0 : 0.3 * u), Y(0.42), fmt(sim.out, 1) + " °C", AQUA.bathColor(sim.out), P.out ? "c" : "l");
  if (complain) {
    const msg = tr(P.why === "fria" ? "Tá fria!" : "Tá quente demais!");
    ctx.font = `700 14px ${FONT}`;
    const w = ctx.measureText(msg).width + 22, h = 30;
    // o balão fica acima da pessoa (com os braços para cima, mais alto), sem passar do quadro da direita
    const bx = Math.min(px + 0.14 * u, V.area.r - w), by = yf - (hotOut ? 2.04 : 1.8) * u - h;
    const tx = clamp(px + 0.1 * u, bx + 14, bx + w - 14);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = P.why === "fria" ? "#2f7fe0" : "#d71a1f"; ctx.lineWidth = 2;
    rrect(bx, by, w, h, 10); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx - 7, by + h - 1); ctx.lineTo(px + 0.05 * u, yf - 1.73 * u); ctx.lineTo(tx + 7, by + h - 1); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.fillRect(tx - 6, by + h - 4, 12, 3.5);
    ctx.fillStyle = P.why === "fria" ? "#1f5fae" : "#b3151b"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(msg, bx + w / 2, by + h / 2 + 0.5); ctx.textBaseline = "alphabetic";
  } else if (on && !P.out && feel && feel.k === "boa") {
    text("♪", px + 0.2 * u, yf - 1.78 * u - Math.sin(time * 3) * 3, { size: 17, bold: true, color: "#1e8a4c", halo: false });
  }
}
