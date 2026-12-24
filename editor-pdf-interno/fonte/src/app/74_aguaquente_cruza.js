/*
 * Água quente · demonstração pronta da ducha higiênica: uma parede de banheiro (esquema) com o lavatório, a bacia
 * com a ducha higiênica de misturador e o chuveiro. Com os dois registros do misturador abertos e o gatilho solto,
 * o tubo de quente fica ligado ao de fria: abrindo o chuveiro, a água fria entra no tubo de quente; abrindo a
 * torneira de fria, a água quente entra no tubo de fria. A água aparece andando, com a cor da temperatura.
 * Não usa a planta (nada é desenhado nem gravado no PDF). O modelo fica em aqua.js (makeCross).
 */

const AqCrz = { on: false };
if (/[?&]teste\b/.test(location.search)) window.__aqCrz = AqCrz;
let AqCrzPar = null;      // dados da demonstração: valem enquanto o programa está aberto

/** Dados de partida: os da Água quente desta folha (pressão, água fria, aquecimento), quando existem. */
function aqCrossStartPar() {
  const par = {};
  try {
    const o = Doc.open ? aqObj(View.page) : null, p = o ? o.m.par : AqCfg.par;
    if (p) {
      const P = (+p.floors) * (+p.mcaFloor);
      if (P > 0) par.pH = par.pC = P;
      if (+p.tAmb > 0) par.Tc = +p.tAmb;
      if (+p.pRef > 0) par.pRef = +p.pRef;
      if (+p.tMin > 0) par.tMin = +p.tMin;
      if (+p.tMax > 0) par.tMax = +p.tMax;
    }
    if (o) {
      const src = o.m.eq.find((e) => e.type === "aquecedor") || o.m.eq.find((e) => e.type === "boilerV" || e.type === "boilerH");
      if (src) { par.src = src.type === "aquecedor" ? "aquecedor" : "boiler"; if (+src.t > 0) par.Th = +src.t; }
      const duc = o.m.eq.find((e) => e.type === "ducha");
      if (duc && +duc.q > 0) par.qDuc = +duc.q;
    }
  } catch (_) { /* sem desenho nesta folha: valores de partida do modelo */ }
  return AQUA.crossPar(par);
}

function aqCrossOpen() {
  if (AqCrz.on || AqBan.on || AqPres.on) return;
  if (typeof aqFinish === "function") aqFinish();
  ovClear("tool"); ovClear("hover");
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (!AqCrzPar) AqCrzPar = aqCrossStartPar();
  const sim = AQUA.makeCross(AqCrzPar);
  Object.assign(AqCrz, { on: true, sim, raf: 0, last: 0, time: 0, clock: 0, speed: 1, medOpen: false, pre: "", person: { x: null, out: true, why: "", settled: false, wait: 0, warm: false }, view: null, ui: null, hits: [] });
  aqCrzUi();
  window.addEventListener("keydown", aqCrzKey, true);
  window.addEventListener("resize", aqCrzFit);
  aqCrzFit();
  AqCrz.raf = requestAnimationFrame(aqCrzFrame);
}
function aqCrzClose() {
  const B = AqCrz;
  if (!B.on) return;
  B.on = false;
  cancelAnimationFrame(B.raf);
  window.removeEventListener("keydown", aqCrzKey, true);
  window.removeEventListener("resize", aqCrzFit);
  for (const n of Object.values(B.ui.roots)) n.remove();
  B.ui = null;
  if (Tool && Tool.id === "agua") renderPanel();
}
function aqCrzKey(e) {
  if (!AqCrz.on) return;
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); aqCrzClose(); return; }
  e.stopPropagation();   // os atalhos do editor ficam parados enquanto a demonstração está aberta
}

// ------------------------------------------------------------------ o que se abre e fecha

const AQX_CTL = {
  gq: { name: "Registro de quente", on: "aberto", off: "fechado", cls: "q" },
  gf: { name: "Registro de fria", on: "aberto", off: "fechado", cls: "f" },
  trig: { name: "Gatilho", on: "apertado", off: "solto", cls: "" },
  duc: { name: "Chuveiro", on: "aberto", off: "fechado", cls: "" },
  tap: { name: "Torneira de fria", on: "aberta", off: "fechada", cls: "f" },
};
function aqCrzPersonReset() { Object.assign(AqCrz.person, { settled: false, wait: 0, warm: false, out: true, why: "" }); }
function aqCrzSet(patch, keepPre) {
  const B = AqCrz, was = B.sim.ctl.duc;
  B.sim.set(patch);
  if (B.sim.ctl.duc && !was) aqCrzPersonReset();
  if (!keepPre) B.pre = "";
  aqCrzBar(); aqCrzPresets();
}
function aqCrzToggle(k) { aqCrzSet({ [k]: !AqCrz.sim.ctl[k] }); }
/** As duas situações para mostrar ao cliente, já montadas, e o conserto. */
function aqCrzPreset(k) {
  const B = AqCrz, sim = B.sim;
  if (k === "fq") {
    // o banho já está acontecendo, do jeito que a pessoa ajustou; aí alguém deixa os registros abertos
    sim.set({ gq: false, gf: false, trig: false, duc: true, tap: false }); sim.reset(); sim.advance(40);
    Object.assign(B.person, { settled: true, warm: true, wait: 0, out: false, why: "", x: null });
    sim.set({ gq: true, gf: true });
  } else if (k === "qf") {
    sim.set({ gq: false, gf: false, trig: false, duc: false, tap: false }); sim.reset();
    sim.set({ gq: true, gf: true, tap: true });
  } else if (k === "ok") {
    sim.set({ gq: false, gf: false, trig: false });
  } else {
    sim.set({ gq: false, gf: false, trig: false, duc: false, tap: false }); sim.reset();
    aqCrzPersonReset();
  }
  B.pre = k === "zero" ? "" : k;
  aqCrzBar(); aqCrzPresets();
}
function aqCrzParSet(patch) {
  const B = AqCrz;
  B.sim.setPar(patch);
  AqCrzPar = Object.assign({}, B.sim.par);
  if (B.sim.ctl.duc) aqCrzPersonReset();
  aqCrzCard(); aqCrzBar(); aqCrzFit();
}

// ------------------------------------------------------------------ tela: barra de cima, quadro e botões

function aqCrzUi() {
  const B = AqCrz, brand = (typeof BRAND !== "undefined" && BRAND.short) || "Equiper";
  const cv = el("canvas", { class: "aqb-cv aqx-cv" });
  const root = el("div", { class: "aqb aqx" }, [cv]);
  const top = el("div", { class: "aqp-top" }, [
    el("b", { class: "aqp-brand", text: brand }), el("span", { class: "aqp-title", text: "Ducha higiênica: quente e fria se misturando" }),
    el("span", { class: "aqp-sub", text: "demonstração pronta · não usa a planta" }), el("span", { class: "sp" }),
    el("button", { class: "aqp-exit", onclick: aqCrzClose }, [el("span", { text: "Fechar a demonstração" }), el("kbd", { text: "Esc" })]),
  ]);
  const card = el("div", { class: "aqp-card aqb-card aqx-card" }), bar = el("div", { class: "aqp-bar aqx-bar" });
  document.body.append(root, top, card, bar);
  B.ui = { roots: { root, top, card, bar }, cv, card, bar, live: {}, pre: null };
  cv.addEventListener("pointerdown", (e) => { const h = aqCrzHit(e); if (h) { e.preventDefault(); h.fn(); } });
  cv.addEventListener("pointermove", (e) => { const h = aqCrzHit(e); cv.style.cursor = h ? "pointer" : ""; cv.title = h ? h.title : ""; });
  aqCrzCard(); aqCrzBar();
}
function aqCrzHit(e) {
  const B = AqCrz, r = B.ui.cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  for (const h of B.hits) if (Math.abs(x - h.x) <= h.w && Math.abs(y - h.y) <= h.h) return h;
  return null;
}
function aqCrzCard() {
  const B = AqCrz, sim = B.sim, p = sim.par, card = B.ui.card;
  const live = B.ui.live = {};
  const mk = (k, tag, cls) => (live[k] = el(tag, { class: cls || "" }));
  const pre = B.ui.pre = el("div", { class: "aqx-pre", role: "group", "aria-label": "Situações para mostrar" });
  const num = (v, min, max, step, unit, label, key) => aqNum(v, min, max, step, unit, label, (x) => aqCrzParSet({ [key]: x }));
  const segSrc = P_.seg([{ v: "aquecedor", label: "Aquecedor a gás", title: "O aquecedor de passagem segura mais a água: entra mais água fria no tubo de quente" }, { v: "boiler", label: "Boiler" }], p.src, (v) => aqCrzParSet({ src: v }));
  const med = el("details", { class: "aqb-med" }, [
    el("summary", { text: "Pressões e temperaturas" }),
    el("div", { class: "aqx-src" }, [segSrc]),
    aqKv("Pressão da água quente", num(p.pH, 1, 100, 1, "mca", "Pressão da água quente", "pH"), "na entrada do aquecimento"),
    aqKv("Pressão da água fria", num(p.pC, 1, 100, 1, "mca", "Pressão da água fria", "pC"), "na entrada do banheiro"),
    aqKv("Água quente", num(p.Th, 36, 85, 1, "°C", "Temperatura da água quente", "Th")),
    aqKv("Água fria", num(p.Tc, 5, 35, 1, "°C", "Temperatura da água fria", "Tc")),
    aqKv("Banho ajustado para", num(p.tBath, 30, 45, 1, "°C", "Temperatura do banho", "tBath"), "com os registros fechados"),
    aqKv("Vazão do chuveiro", num(p.qDuc, 2, 60, 0.5, "L/min", "Vazão do chuveiro", "qDuc"), "com " + AQUA.fmt(p.pRef, 0) + " mca"),
    el("div", { class: "aqx-note", text: "Com pressões iguais, a água só passa de um tubo para o outro enquanto um ponto está aberto. Com pressões diferentes, passa o tempo todo." }),
  ]);
  med.open = !!B.medOpen;
  med.addEventListener("toggle", () => { B.medOpen = med.open; });
  card.textContent = "";
  card.append(
    el("div", { class: "aqp-l", text: "Mostrar ao cliente" }), pre,
    mk("st", "div", "aqx-st"),
    el("div", { class: "aqp-r" }, [el("span", { text: "Pelo misturador" }), mk("cross", "b")]),
    el("div", { class: "aqp-r" }, [el("span", { text: "Chuveiro" }), mk("duc", "b")]),
    mk("ducs", "div", "aqp-s aqx-sub"),
    el("div", { class: "aqp-r" }, [el("span", { text: "Torneira de fria" }), mk("tap", "b")]),
    el("div", { class: "aqp-r" }, [el("span", { text: p.src === "boiler" ? "Saindo do boiler" : "Passando pelo aquecedor" }), mk("src", "b")]),
    el("div", { class: "aqp-leg" }, [el("i"), el("span", { text: "fria · " + AQUA.fmt(p.Tc, 0) + " °C" }), el("span", { text: "quente · " + AQUA.fmt(p.Th, 0) + " °C" })]),
    med,
  );
  aqCrzPresets();
}
function aqCrzPresets() {
  const B = AqCrz, box = B.ui && B.ui.pre;
  if (!box) return;
  const b = (k, n, label, title) => el("button", { class: "aqx-pb" + (B.pre === k ? " on" : "") + " " + k, "aria-pressed": String(B.pre === k), title, onclick: () => aqCrzPreset(k) }, [n ? el("i", { text: n }) : null, el("span", { text: label })]);
  box.textContent = "";
  box.append(
    b("fq", "1", "Fria passando para a quente", "O banho está a " + AQUA.fmt(B.sim.par.tBath, 0) + " °C; os registros da ducha higiênica ficam abertos com o gatilho solto"),
    b("qf", "2", "Quente passando para a fria", "Os registros da ducha higiênica ficam abertos e alguém abre a torneira de fria do lavatório"),
    b("ok", "", "Fechar os registros da ducha higiênica", "O jeito certo: depois de usar, fechar os dois registros na parede"),
  );
}
function aqCrzBar() {
  const B = AqCrz, c = B.sim.ctl, bar = B.ui.bar;
  const tg = (k) => { const d = AQX_CTL[k], on = c[k]; return el("button", { class: "aqx-tg " + d.cls + (on ? " on" : ""), "aria-pressed": String(on), "data-k": k, title: T(on ? "Fechar: {0}" : "Abrir: {0}", I18n.map ? tr(d.name) : d.name.toLowerCase()), onclick: () => aqCrzToggle(k) }, [el("span", { text: d.name }), el("b", { text: on ? d.on : d.off })]); };
  const grp = (label, kids) => el("div", { class: "aqx-grp" }, [el("small", { text: label }), el("div", { class: "aqx-row" }, kids)]);
  const speed = el("div", { class: "aqp-speed aqb-speed", role: "group", "aria-label": "Velocidade do tempo" }, AQB_SPEEDS.map((v) => el("button", { class: B.speed === v.s ? "on" : "", "aria-pressed": String(B.speed === v.s), title: v.t, text: v.l, onclick: () => { B.speed = v.s; aqCrzBar(); } })));
  const again = el("button", { class: "aqb-again", title: "Fecha tudo e volta os tubos para o começo: quente no de quente, fria no de fria", onclick: () => aqCrzPreset("zero") }, [ic("refresh", 17), el("span", { text: "Recomeçar" })]);
  bar.textContent = "";
  bar.append(grp("Ducha higiênica (misturador na parede)", [tg("gq"), tg("gf"), tg("trig")]), grp("No mesmo banheiro", [tg("duc"), tg("tap")]), grp("Tempo", [speed, again]));
}
/** Explicação do que está acontecendo agora: { k, title, text }. */
function aqCrzState() {
  const sim = AqCrz.sim, c = sim.ctl, F = sim.flow, cr = F.cross, p = sim.par, fmt = AQUA.fmt, st = sim.steady;
  const src = p.src === "boiler" ? "boiler" : "aquecedor", anyOut = c.duc || c.tap || c.trig;
  const always = !anyOut ? " As pressões são diferentes: a água passa o tempo todo, mesmo com tudo fechado." : "";
  if (cr.dir === 1) return { k: "fq", title: "Água fria entrando no tubo de água quente",
    text: `${fmt(cr.lpm, 1)} L/min de água fria passam pelo misturador da ducha higiênica para o tubo de quente, sem passar pelo ${src}.` + (c.duc && st.duc != null ? ` O banho, ajustado para ${fmt(p.tBath, 0)} °C, vai para ${fmt(st.duc, 1)} °C.` : "") + always };
  if (cr.dir === -1) return { k: "qf", title: "Água quente entrando no tubo de água fria",
    text: `${fmt(cr.lpm, 1)} L/min de água quente passam pelo misturador da ducha higiênica para o tubo de fria.` + (c.tap && st.tap != null ? ` Da torneira de fria vai sair água a ${fmt(st.tap, 1)} °C.` : "") + always };
  if (F.bridge && c.trig) return { k: "uso", title: "Ducha higiênica em uso", text: "Com o gatilho apertado, a quente e a fria chegam ao misturador e saem juntas pela ducha. Nada passa de um tubo para o outro." };
  if (F.bridge) return { k: "lig", title: "Quente e fria ligadas pelo misturador", text: "Registros abertos e gatilho solto: o misturador liga o tubo de quente ao de fria. Abra o chuveiro ou a torneira de fria para ver a água passar de um para o outro." };
  if (c.gq || c.gf) return { k: "ok", title: "Quente e fria separadas", text: "Um dos registros está fechado: a água não tem como passar de um tubo para o outro." };
  return { k: "ok", title: "Quente e fria separadas", text: "Com os registros da ducha higiênica fechados, cada água fica no seu tubo." };
}
/** Números do quadro (só troca o texto quando ele muda). */
function aqCrzLive() {
  const B = AqCrz, L = B.ui.live, sim = B.sim, F = sim.flow, c = sim.ctl, p = sim.par, fmt = AQUA.fmt, cr = F.cross;
  const set = (n, html, cls) => { if (n.__h !== html) { n.__h = html; n.innerHTML = html; } if (cls != null && n.__c !== cls) { n.__c = cls; n.className = cls; } };
  const chip = (T) => `<i class="aqb-chip" style="background:${AQUA.cssRgb(AQUA.tempColor(T, p.Tc, p.Th))}"></i>`;
  const s = aqCrzState();
  set(L.st, `<b>${esc(s.title)}</b><span>${esc(s.text)}</span>`, "aqx-st " + s.k);
  set(L.cross, cr.dir === 1 ? fmt(cr.lpm, 1) + " L/min · fria → quente" : cr.dir === -1 ? fmt(cr.lpm, 1) + " L/min · quente → fria" : c.trig && F.hig > 0 ? fmt(F.hig, 1) + " L/min pela ducha" : "nada passa", "aqx-v " + (cr.dir === 1 ? "fq" : cr.dir === -1 ? "qf" : ""));
  const Td = sim.out.duc, Tt = sim.out.tap;
  set(L.duc, c.duc ? (Td != null ? chip(Td) + fmt(Td, 1) + " °C" : "abrindo…") : "fechado");
  set(L.ducs, c.duc ? `${fmt(F.duc, 1)} L/min · ajustado para ${fmt(p.tBath, 0)} °C` : "");
  set(L.tap, c.tap ? (Tt != null ? chip(Tt) + fmt(Tt, 1) + " °C" : "abrindo…") : "fechada");
  set(L.src, Math.abs(F.heater) < 0.005 ? "parado" : F.heater < 0 ? fmt(-F.heater, 1) + " L/min voltando" : fmt(F.heater, 1) + " L/min");
}

// ------------------------------------------------------------------ enquadramento e animação

function aqCrzFit() {
  const B = AqCrz;
  if (!B.on || !B.ui) return;
  const cv = B.ui.cv, dpr = window.devicePixelRatio || 1, W = window.innerWidth, H = window.innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const card = B.ui.card.getBoundingClientRect(), bar = B.ui.bar.getBoundingClientRect();
  const area = { l: 22, t: 54 + 14, r: card.left - 20, b: bar.top - 14 };
  const g = B.sim.g, x0 = -1.12, x1 = g.xHead + 0.9, z0 = -0.36, z1 = g.zTeto + 0.16;
  const aw = Math.max(240, area.r - area.l), ah = Math.max(180, area.b - area.t);
  const S = Math.min(aw / (x1 - x0), ah / (z1 - z0), 230);
  const ox = area.l + (aw - (x1 - x0) * S) / 2 - x0 * S, oy = area.t + (ah + (z1 - z0) * S) / 2 + z0 * S;
  B.view = { S, dpr, W, H, x0, x1, z0, z1, area, X: (x) => ox + x * S, Y: (z) => oy - z * S };
}
function aqCrzFrame(ts) {
  const B = AqCrz;
  if (!B.on) return;
  const dt = B.last ? Math.min(0.1, (ts - B.last) / 1000) : 0;
  B.last = ts; B.time += dt;
  B.clock += dt * B.speed;
  B.sim.advance(dt * B.speed);
  aqCrzPerson(dt, dt * B.speed);
  aqCrzDraw();
  aqCrzLive();
  B.raf = requestAnimationFrame(aqCrzFrame);
}
/**
 * A pessoa entra no banho quando a água chega boa. Se depois a água esfria (ou esquenta) uns 2 °C, ela reclama;
 * abaixo de tMin ou acima de tMax, sai de baixo do chuveiro.
 */
function aqCrzPerson(dt, sdt) {
  const B = AqCrz, sim = B.sim, P = B.person, p = sim.par, on = sim.ctl.duc && sim.flow.duc > 0.2, T = sim.out.duc;
  if (!on || T == null) { P.out = true; P.why = ""; }
  else {
    if (!P.settled) {
      P.wait += sdt;
      if (T >= p.tBath - 1) { P.settled = true; P.warm = true; }
      else if (P.wait > 12) P.settled = true;            // a água boa não veio: ela entra assim mesmo e reclama
    }
    if (!P.settled) { P.out = true; P.why = ""; }
    else if (T < p.tMin) { P.out = true; P.why = "fria"; }
    else if (T > p.tMax) { P.out = true; P.why = "quente"; }
    else {
      P.out = false;
      P.why = T <= p.tBath - 2 ? (P.warm ? "esfriou" : "morna") : T >= p.tBath + 2 ? "esquentou" : "";
      if (!P.why) P.warm = true;
    }
  }
  const under = sim.g.xHead, target = P.out ? under + 0.55 : under;
  if (P.x == null) P.x = target;
  const step = 1.8 * dt;
  P.x = Math.abs(target - P.x) <= step ? target : P.x + Math.sign(target - P.x) * step;
}

// ------------------------------------------------------------------ desenho

function aqCrzDraw() {
  const B = AqCrz, V = B.view, sim = B.sim, G = sim.g, p = sim.par, c = sim.ctl, F = sim.flow, q = F.q, ctx = B.ui.cv.getContext("2d");
  if (!V) return;
  const { S, X, Y } = V, time = B.time, clock = B.clock, fmt = AQUA.fmt;
  const rgb = (T) => AQUA.tempColor(T, p.Tc, p.Th), css = (T) => AQUA.cssRgb(rgb(T));
  const FONT = "Arial, Helvetica, sans-serif";
  const hits = B.hits = [];
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  ctx.clearRect(0, 0, V.W, V.H);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const pw = clamp(S * 0.045, 5, 9);
  const wOf = (e) => (e.di < 10 ? pw * 0.55 : e.di < 14 ? pw * 0.8 : pw);
  const path = (pts) => { ctx.beginPath(); pts.forEach((k, j) => (j ? ctx.lineTo(X(k[0]), Y(k[1])) : ctx.moveTo(X(k[0]), Y(k[1])))); };
  const line = (pts, color, w) => { path(pts); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); };
  const text = (s, x, y, o) => {
    o = o || {}; s = tr(s);
    ctx.font = `${o.bold ? 700 : 500} ${o.size || 11.5}px ${FONT}`; ctx.textAlign = o.align || "left"; ctx.textBaseline = o.base || "middle";
    if (o.halo !== false) { ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.strokeText(s, x, y); }
    ctx.fillStyle = o.color || "#5d6673"; ctx.fillText(s, x, y);
    ctx.textBaseline = "alphabetic";
  };
  const rrect = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  const pill = (x, y, txt, col, anchor) => {
    txt = tr(txt);
    ctx.font = `700 12px ${FONT}`;
    const w = ctx.measureText(txt).width + 16, h = 21, x0 = anchor === "r" ? x - w : anchor === "c" ? x - w / 2 : x;
    ctx.fillStyle = AQUA.cssRgb(col); rrect(x0, y - h / 2, w, h, h / 2); ctx.fill();
    ctx.fillStyle = 0.299 * col[0] + 0.587 * col[1] + 0.114 * col[2] > 0.62 ? "#222" : "#fff";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, x0 + w / 2, y + 0.5); ctx.textBaseline = "alphabetic";
    return w;
  };
  /** Setinhas andando numa poligonal (em metros), no sentido dos pontos. */
  const chev = (pts, lps, di, w) => {
    const segs = [];
    let total = 0;
    for (let k = 1; k < pts.length; k++) { const a = [X(pts[k - 1][0]), Y(pts[k - 1][1])], b = [X(pts[k][0]), Y(pts[k][1])], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 0.5) { segs.push({ a, b, L, at: total }); total += L; } }
    if (total < 14) return;
    const vel = clamp(lps / 1000 / (Math.PI * di * di / 4e6) * S, 24, 300), step = 26, a = w * 0.36;
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 1.6;
    for (let d = (clock * vel) % step; d < total; d += step) {
      let j = 0;
      while (j < segs.length - 1 && segs[j].at + segs[j].L < d) j++;
      const sg = segs[j], t = clamp((d - sg.at) / sg.L, 0, 1), ux = (sg.b[0] - sg.a[0]) / sg.L, uy = (sg.b[1] - sg.a[1]) / sg.L, x = sg.a[0] + (sg.b[0] - sg.a[0]) * t, y = sg.a[1] + (sg.b[1] - sg.a[1]) * t;
      ctx.beginPath(); ctx.moveTo(x - ux * a - uy * a, y - uy * a + ux * a); ctx.lineTo(x, y); ctx.lineTo(x - ux * a + uy * a, y - uy * a - ux * a); ctx.stroke();
    }
  };

  // 1) o banheiro: parede, forro e piso
  const xl = X(V.x0 + 0.08), xr = X(V.x1 - 0.05), yf = Y(0), yc = Y(G.zTeto);
  ctx.fillStyle = "#eef1f5"; ctx.fillRect(xl, Y(V.z1 - 0.04), xr - xl, yc - Y(V.z1 - 0.04));
  ctx.fillStyle = "#f8f9fb"; ctx.fillRect(xl, yc, xr - xl, yf - yc);
  ctx.strokeStyle = "#aab2bd"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xl, yc); ctx.lineTo(xr, yc); ctx.stroke();
  ctx.fillStyle = "#8d96a3"; ctx.fillRect(xl, yf, xr - xl, 7);

  // 2) as peças (de frente, só para situar): lavatório, bacia e o piso do box
  const piece = "#e4e8ee", edge = "#bcc3cd";
  const shape = (fn) => { ctx.fillStyle = piece; ctx.strokeStyle = edge; ctx.lineWidth = 1.5; fn(); ctx.fill(); ctx.stroke(); };
  // lavatório: cuba e coluna
  shape(() => rrect(X(G.xL - 0.06), Y(0.74), 0.2 * S, 0.74 * S, 4));
  shape(() => { ctx.beginPath(); ctx.moveTo(X(G.xL - 0.34), Y(0.9)); ctx.lineTo(X(G.xL + 0.5), Y(0.9)); ctx.lineTo(X(G.xL + 0.4), Y(0.7)); ctx.lineTo(X(G.xL - 0.24), Y(0.7)); ctx.closePath(); });
  // bacia: caixa acoplada e vaso
  const bx = G.xG - 0.98;
  shape(() => rrect(X(bx - 0.2), Y(0.86), 0.4 * S, 0.42 * S, 5));
  shape(() => { ctx.beginPath(); ctx.moveTo(X(bx - 0.21), Y(0.44)); ctx.lineTo(X(bx + 0.21), Y(0.44)); ctx.quadraticCurveTo(X(bx + 0.2), Y(0.1), X(bx + 0.1), Y(0)); ctx.lineTo(X(bx - 0.1), Y(0)); ctx.quadraticCurveTo(X(bx - 0.2), Y(0.1), X(bx - 0.21), Y(0.44)); ctx.closePath(); });
  // box do chuveiro: uma divisória de vidro
  ctx.strokeStyle = "#cfd6de"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(G.xD - 0.42), Y(0)); ctx.lineTo(X(G.xD - 0.42), Y(1.95)); ctx.stroke();
  const cap = (s, x) => text(s, X(x), yf + 21, { align: "center", bold: true, size: 12, color: "#5d6673", halo: false });
  cap("Lavatório", G.xL + 0.08); cap("Bacia com ducha higiênica", G.xG - 0.45); cap("Chuveiro", G.xD + 0.3);

  // 3) de onde vem a água: a fria e o aquecimento (aquecedor a gás ou boiler)
  const same = Math.abs(p.pH - p.pC) < 0.05, hx = -0.62, boiler = p.src === "boiler";
  const zb = boiler ? 1.1 : 1.42, zt = boiler ? 2.05 : 2.02, hw = boiler ? 0.27 : 0.21, xe = V.x0 + 0.08, zAl = 0.64;
  const qh = q.h1, qc = q.c1;
  const Th0 = qh < 0 ? sim.tempAt("h1", 0) : p.Th, Tc0 = qc < 0 ? sim.tempAt("c1", 0) : p.Tc, Tin = qh < 0 ? Th0 : p.Tc;
  const deco = [
    { pts: [[hx, zt], [hx, G.zH], [G.x0, G.zH]], T: Th0, q: qh },
    { pts: same ? [[hx, G.zC], [hx, zb]] : [[xe, zAl], [hx, zAl], [hx, zb]], T: Tin, q: qh },
    { pts: [[same ? hx : xe, G.zC], [G.x0, G.zC]], T: Tc0, q: qc },
  ];
  if (same) deco.push({ pts: [[xe, G.zC], [hx, G.zC]], T: qc + qh < 0 ? Tc0 : p.Tc, q: qc + qh });
  for (const d of deco) line(d.pts, "#fff", pw + 3);
  for (const d of deco) line(d.pts, css(d.T), pw);
  for (const d of deco) if (Math.abs(d.q) > 1e-5) chev(d.q > 0 ? d.pts : d.pts.slice().reverse(), Math.abs(d.q), 18, pw);
  // o aparelho
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#222"; ctx.lineWidth = 2.5;
  rrect(X(hx - hw), Y(zt), 2 * hw * S, (zt - zb) * S, boiler ? hw * S * 0.55 : 6); ctx.fill(); ctx.stroke();
  if (boiler) text("BL", X(hx), Y((zt + zb) / 2), { align: "center", bold: true, size: 15, color: "#222", halo: false });
  else { const fx = X(hx), fy = Y((zt + zb) / 2) + 4, u = clamp(S * 0.06, 6, 10); ctx.fillStyle = "#d71a1f"; ctx.beginPath(); ctx.moveTo(fx, fy - 1.5 * u); ctx.bezierCurveTo(fx + 1.3 * u, fy - 0.2 * u, fx + 0.9 * u, fy + 1.1 * u, fx, fy + 1.1 * u); ctx.bezierCurveTo(fx - 0.9 * u, fy + 1.1 * u, fx - 1.1 * u, fy + 0.1 * u, fx - 0.35 * u, fy - 0.45 * u); ctx.bezierCurveTo(fx - 0.2 * u, fy - 0.1 * u, fx + 0.15 * u, fy - 0.5 * u, fx, fy - 1.5 * u); ctx.fill(); }
  text(boiler ? "Boiler" : "Aquecedor a gás", X(hx + hw) + 9, Y((zt + zb) / 2), { bold: true, size: 12, color: "#222" });
  text("água quente · " + fmt(p.Th, 0) + " °C · " + fmt(p.pH, p.pH % 1 ? 1 : 0) + " mca", X(G.x0 + 0.06), Y(G.zH) - pw - 9, { bold: true, color: css(p.Th) });
  text("água fria · " + fmt(p.Tc, 0) + " °C · " + fmt(p.pC, p.pC % 1 ? 1 : 0) + " mca", X(hx) + pw + 8, Y(G.zC) - pw - 9, { bold: true, color: css(p.Tc) });
  if (!same) text("alimentação do " + (boiler ? "boiler" : "aquecedor"), X(hx) + pw + 8, Y(zAl) + 1, { size: 11, bold: true, color: "#7a8492" });

  // 4) os tubos, cada pedaço com a cor da água que está dentro
  for (const e of sim.edges) line(e.path, "#fff", wOf(e) + 3);
  for (const e of sim.edges) {
    const w = wOf(e);
    let acc = 0;
    for (const pl of e.plugs) {
      const f0 = acc / e.vol, f1 = (acc + pl.v) / e.vol;
      acc += pl.v;
      if (f1 - f0 < 1e-6) continue;
      line(AQUA.pathSlice(e.path, f0, Math.min(1, f1)), css(pl.T), w);
    }
  }
  for (const e of sim.edges) if (e.q) chev(e.q > 0 ? e.path : e.path.slice().reverse(), Math.abs(e.q), e.di, wOf(e));

  // 5) avisos de temperatura nos tubos principais: água quente no tubo de fria, água morna no de quente
  for (const id of ["h1", "h2", "c1", "c2", "c3"]) {
    const e = sim.byId[id], T = sim.tempAt(id, 0.5), hot = e.kind === "q", base = hot ? p.Th : p.Tc;
    if (Math.abs(T - base) < 1.5) continue;
    const m = AQUA.pathAt(e.path, 0.5).p;
    pill(X(m[0]), Y(m[1]) + pw + 15, Math.round(T) + " °C no tubo de " + (hot ? "quente" : "fria"), rgb(T), "c");
  }

  // 6) registros
  const R = clamp(S * 0.075, 10, 15);
  const valve = (x, z, letter, open, col, hit) => {
    const px = X(x), py = Y(z);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#d5d9df"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(px, py, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (open > 0.005) { ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(px, py, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(open, 0.08, 1)); ctx.stroke(); }
    else { ctx.strokeStyle = "#8d96a3"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px - R * 0.72, py + R * 0.72); ctx.lineTo(px + R * 0.72, py - R * 0.72); ctx.stroke(); }
    text(letter, px, py + 0.5, { align: "center", bold: true, size: 12, color: open > 0.005 ? col : "#98a1ad", halo: open <= 0.005 });
    if (hit) hits.push(Object.assign({ x: px, y: py, w: R + 6, h: R + 6 }, hit));
  };
  const colH = css(p.Th), colC = css(p.Tc), xq = G.xG - G.dq, xf = G.xG + G.dq;
  // misturador da ducha higiênica: os dois registros e o corpo que liga um ao outro
  const cr = F.cross, link = F.bridge && !c.trig;
  if (link) {
    const pad = R + 9, pulse = cr.dir ? 0.55 + 0.45 * Math.sin(time * 6) : 1;
    ctx.strokeStyle = cr.dir === 1 ? `rgba(31,95,174,${pulse})` : cr.dir === -1 ? `rgba(215,26,31,${pulse})` : "#b45f06"; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]);
    rrect(X(xq) - pad, Y(G.zG) - pad, X(xf) - X(xq) + 2 * pad, 2 * pad, pad); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(X(G.xG), Y(G.zG), pw * 0.62, 0, Math.PI * 2); ctx.fill();
  valve(xq, G.zG, "Q", c.gq ? 1 : 0, colH, { title: (c.gq ? "Fechar" : "Abrir") + " o registro de quente da ducha higiênica", fn: () => aqCrzToggle("gq") });
  valve(xf, G.zG, "F", c.gf ? 1 : 0, colC, { title: (c.gf ? "Fechar" : "Abrir") + " o registro de fria da ducha higiênica", fn: () => aqCrzToggle("gf") });
  const lx = X(xf) + R + 14;
  text("Misturador da ducha higiênica", lx, Y(G.zG) - 17, { bold: true, color: "#222", size: 12 });
  text(c.gq && c.gf ? "os dois registros abertos" : !c.gq && !c.gf ? "registros fechados" : c.gq ? "só o de quente aberto" : "só o de fria aberto", lx, Y(G.zG), { color: c.gq && c.gf ? "#b45f06" : "#1e8a4c", bold: true, size: 11.5 });
  if (cr.dir) pill(lx, Y(G.zG) + 21, (cr.dir === 1 ? "fria → quente · " : "quente → fria · ") + fmt(cr.lpm, 1) + " L/min", cr.dir === 1 ? [0.12, 0.37, 0.68] : [0.84, 0.1, 0.12], "l");
  else if (link) pill(lx, Y(G.zG) + 21, "quente e fria ligadas", [0.71, 0.37, 0.02], "l");
  // registros do chuveiro (ficam como a pessoa ajustou o banho)
  const xdq = G.xD - G.dq, xdf = G.xD + G.dq, shHit = { title: (c.duc ? "Fechar" : "Abrir") + " o chuveiro", fn: () => aqCrzToggle("duc") };
  ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(X(G.xD), Y(G.zR), pw * 0.62, 0, Math.PI * 2); ctx.fill();
  valve(xdq, G.zR, "Q", c.duc ? sim.shower.oH : 0, colH, shHit);
  valve(xdf, G.zR, "F", c.duc ? sim.shower.oC : 0, colC, shHit);

  // 7) gatilho da ducha higiênica (na ponta da mangueira): cabo em pé, bico em cima virado para a bacia
  const hose = sim.byId.g, tip = hose.path[hose.path.length - 1], tx = X(tip[0]), ty = Y(tip[1]), tilt = -0.3;
  ctx.save(); ctx.translate(tx, ty); ctx.rotate(tilt);
  ctx.fillStyle = "#59626e"; rrect(-0.026 * S, -0.15 * S, 0.052 * S, 0.17 * S, 0.02 * S); ctx.fill();
  rrect(-0.075 * S, -0.2 * S, 0.1 * S, 0.06 * S, 0.02 * S); ctx.fill();
  ctx.fillStyle = c.trig ? "#d71a1f" : "#98a1ad"; rrect(0.03 * S, -0.12 * S, (c.trig ? 0.02 : 0.04) * S, 0.085 * S, 0.01 * S); ctx.fill();
  ctx.restore();
  const hpx = tx + (-0.075 * Math.cos(tilt) + 0.17 * Math.sin(tilt)) * S, hpy = ty + (-0.075 * Math.sin(tilt) - 0.17 * Math.cos(tilt)) * S;
  hits.push({ x: tx - 0.03 * S, y: ty - 0.09 * S, w: 0.11 * S, h: 0.14 * S, title: c.trig ? "Soltar o gatilho" : "Apertar o gatilho", fn: () => aqCrzToggle("trig") });
  if (q.g > 0) {
    const Tg = sim.out.hig != null ? sim.out.hig : p.Tc, col = rgb(Tg);
    ctx.strokeStyle = `rgba(${Math.round(col[0] * 255)},${Math.round(col[1] * 255)},${Math.round(col[2] * 255)},.88)`; ctx.lineWidth = 1.7;
    ctx.setLineDash([6, 5]); ctx.lineDashOffset = -clock * 150;
    for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(hpx, hpy); ctx.quadraticCurveTo(hpx - (0.2 - k * 0.03) * S, hpy - (0.05 + k * 0.03) * S, X(bx + 0.06 + k * 0.07), Y(0.45)); ctx.stroke(); }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  text(c.trig ? "gatilho apertado" + (q.g > 0 && sim.out.hig != null ? " · " + fmt(sim.out.hig, 1) + " °C" : "") : "gatilho solto", X(xq) - R - 10, Y(G.zG + 0.34), { align: "right", bold: true, size: 11.5, color: c.trig ? "#d71a1f" : "#5d6673" });

  // 8) torneira de fria do lavatório
  const tap = sim.byId.cl, tp = tap.path[tap.path.length - 1], tpx = X(tp[0]), tpy = Y(tp[1]);
  ctx.strokeStyle = "#59626e"; ctx.lineWidth = pw * 0.9; ctx.beginPath(); ctx.moveTo(tpx - 2, tpy); ctx.lineTo(tpx + 0.05 * S, tpy); ctx.lineTo(tpx + 0.05 * S, tpy + 0.05 * S); ctx.stroke();
  ctx.fillStyle = c.tap ? css(p.Tc) : "#98a1ad"; rrect(tpx - 0.07 * S, tpy - 0.085 * S, 0.1 * S, 0.035 * S, 3); ctx.fill();
  hits.push({ x: tpx, y: tpy - 0.01 * S, w: 0.13 * S, h: 0.12 * S, title: (c.tap ? "Fechar" : "Abrir") + " a torneira de fria", fn: () => aqCrzToggle("tap") });
  if (q.cl > 0) {
    const Tt = sim.out.tap != null ? sim.out.tap : p.Tc;
    ctx.strokeStyle = css(Tt); ctx.lineWidth = clamp(pw * 0.5, 2.5, 4); ctx.setLineDash([8, 5]); ctx.lineDashOffset = -clock * 170;
    ctx.beginPath(); ctx.moveTo(tpx + 0.05 * S, tpy + 0.06 * S); ctx.lineTo(tpx + 0.05 * S, Y(0.76)); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    pill(tpx + 0.02 * S, tpy - 0.2 * S, "torneira de fria · " + fmt(Tt, 1) + " °C", rgb(Tt), "c");
  } else pill(tpx + 0.02 * S, tpy - 0.2 * S, "torneira de fria · fechada", [0.36, 0.4, 0.45], "c");

  // 9) chuveiro, a pessoa e o jato
  const hp = [G.xHead, G.zDuc], hl = 0.1, w0 = 0.04, w1 = 0.13;
  path([[hp[0] - w0, hp[1]], [hp[0] - w1, hp[1] - hl], [hp[0] + w1, hp[1] - hl], [hp[0] + w0, hp[1]]]); ctx.closePath(); ctx.fillStyle = "#59626e"; ctx.fill();
  hits.push(Object.assign({ x: X(hp[0]), y: Y(hp[1] - hl / 2), w: 0.18 * S, h: 0.12 * S }, shHit));
  const P = B.person, on = c.duc && F.duc > 0.2, Td = sim.out.duc, u = S;
  if (c.duc) {
    const complain = on && !!P.why, cold = P.why === "fria" || P.why === "esfriou" || P.why === "morna", hotOut = P.why === "quente";
    const px = X(P.x == null ? G.xHead : P.x) + (complain && cold ? Math.sin(time * 38) * 1.6 : 0);
    const bodyCol = complain ? (cold ? "#9dbcec" : "#f1a59c") : "#b3bac4";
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
    if (complain) {
      const msg = tr({ fria: "Tá fria!", esfriou: "Esfriou!", morna: "Não esquenta!", quente: "Tá quente demais!", esquentou: "Esquentou!" }[P.why]);
      ctx.font = `700 14px ${FONT}`;
      const w = ctx.measureText(msg).width + 22, h = 30;
      const bx0 = Math.min(px + 0.2 * u, V.area.r - w), by = yf - (hotOut ? 2.04 : 1.62) * u - h / 2, tx0 = bx0 + 12;
      ctx.fillStyle = "#fff"; ctx.strokeStyle = cold ? "#2f7fe0" : "#d71a1f"; ctx.lineWidth = 2;
      rrect(bx0, by, w, h, 10); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tx0, by + h - 9); ctx.lineTo(px + 0.11 * u, yf - 1.62 * u + 4); ctx.lineTo(tx0, by + h - 1); ctx.stroke();
      ctx.fillStyle = cold ? "#1f5fae" : "#b3151b"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(msg, bx0 + w / 2, by + h / 2 + 0.5); ctx.textBaseline = "alphabetic";
    }
  }
  if (on) {
    const lpm = F.duc, n = clamp(Math.round(lpm * 0.75), 2, 26), spread = clamp(4 + lpm * 0.45, 5, 20) * Math.PI / 180, col = rgb(Td != null ? Td : p.Tc);
    ctx.strokeStyle = `rgba(${Math.round(col[0] * 255)},${Math.round(col[1] * 255)},${Math.round(col[2] * 255)},.82)`;
    ctx.lineWidth = clamp(1.2 + lpm * 0.035, 1.4, 2.8);
    ctx.setLineDash([7, 6]); ctx.lineDashOffset = -clock * clamp(60 + lpm * 6, 80, 260);
    for (let k = 0; k < n; k++) {
      const uu = n > 1 ? k / (n - 1) * 2 - 1 : 0, a = uu * spread, sx = hp[0] + uu * w1 * 0.9, sz = hp[1] - hl;
      ctx.beginPath(); ctx.moveTo(X(sx), Y(sz)); ctx.lineTo(X(sx + Math.tan(a) * sz), Y(0)); ctx.stroke();
    }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  const hxp = X(hp[0]), hyp = Y(hp[1]);
  if (on && Td != null) pill(hxp, hyp - 20, "chuveiro · " + fmt(Td, 1) + " °C", rgb(Td), "c");
  else pill(hxp, hyp - 20, c.duc ? "chuveiro · abrindo" : "chuveiro · fechado", [0.36, 0.4, 0.45], "c");
}
