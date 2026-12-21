"use strict";
/*
 * Offset e Arco — dois modos do Medir, como o OFFSET do AutoCAD/Revit.
 * Offset: passe o mouse perto de uma linha (da planta ou desenhada aqui) e clique do lado em que a cópia deve sair;
 *         sai uma linha paralela na distância do campo, gravada no PDF (tracejada, camada "Construção").
 * Arco:   clique no centro, depois onde o arco começa e onde termina; o raio é a mesma distância do Offset.
 * Usa a escala do Medir (escrita na folha, escolhida ou calibrada).
 */

const OFS_LAYER = "Construção";
const OFS = {
  dist: prefs.get("offsetDist", 1),
  color: [0.85, 0.12, 0.55],
  arc: null,                // { page, c, a0, last, sweep, step: 1 = falta o início, 2 = falta o fim }
  segs: new Map(),          // folha → { rect, segs, loading }
};

/** Distância do Offset em pontos do PDF na folha i (ou null sem escala). */
function ofsPt(i) { const m = areaMpp(i); return m && OFS.dist > 0 ? OFS.dist / m : null; }

/** Linhas da planta perto do ponto (pedidas ao motor por janelas, como no Croqui). */
function ofsPdfSegs(i, p) {
  const c = OFS.segs.get(i), R = 160;
  if (c && c.rect && p[0] > c.rect[0] + 30 && p[0] < c.rect[2] - 30 && p[1] > c.rect[1] + 30 && p[1] < c.rect[3] - 30) return c.segs || [];
  if (!c || !c.loading) {
    const rect = [p[0] - R, p[1] - R, p[0] + R, p[1] + R], entry = { rect: c && c.segs ? c.rect : null, segs: c ? c.segs : [], loading: true };
    OFS.segs.set(i, entry);
    Engine.call("segsNear", i, rect, 5000).then((r) => {
      entry.rect = rect; entry.segs = r.segs; entry.loading = false;
      if (Tool === Tools.areas && (Areas.mode === "offset" || Areas.mode === "arc") && OFS.lastHover && OFS.lastHover.page === i) ofsHover(OFS.lastHover.page, OFS.lastHover.p, false);
    }).catch(() => { entry.loading = false; });
  }
  return (c && c.segs) || [];
}
bus.on("doc:pages", (pages) => { for (const i of pages) OFS.segs.delete(i); });
bus.on("doc:struct", () => OFS.segs.clear());
bus.on("doc:open", () => { OFS.segs.clear(); OFS.arc = null; });

/** Linhas feitas no editor nesta folha: traços (inclusive as próprias linhas de construção) e medidas. */
function ofsOwnSegs(i) {
  const out = [], st = PV[i];
  for (const o of (st && st.objList) || []) {
    if (!o.ours || !o.strokes) continue;
    for (const s of o.strokes) for (let k = 1; k < s.length; k++) out.push([s[k - 1][0], s[k - 1][1], s[k][0], s[k][1]]);
  }
  for (const it of areasState().items) {
    if (it.page !== i || !it.pts) continue;
    const P = it.pts, closed = it.kind === "area";
    for (let k = 1; k < P.length; k++) out.push([P[k - 1][0], P[k - 1][1], P[k][0], P[k][1]]);
    if (closed && P.length > 2) out.push([P[P.length - 1][0], P[P.length - 1][1], P[0][0], P[0][1]]);
  }
  return out;
}

/** Linha mais perto do ponto (as feitas aqui têm preferência num empate). */
function ofsNearestSeg(i, p) {
  const tol = 10 / View.S();
  let best = null, bd = tol;
  for (const s of ofsOwnSegs(i)) { const d = distToSeg(p[0], p[1], [s[0], s[1]], [s[2], s[3]]) - 0.5 / View.S(); if (d < bd) { bd = d; best = s; } }
  for (const s of ofsPdfSegs(i, p)) { const d = distToSeg(p[0], p[1], [s[0], s[1]], [s[2], s[3]]); if (d < bd) { bd = d; best = s; } }
  return best;
}

/** Ponto com encaixe nas pontas das linhas (para o centro e as pontas do arco). */
function ofsSnapPoint(i, p) {
  const tol = 9 / View.S();
  let best = null, bd = tol;
  const cand = (x, y) => { const d = Math.hypot(x - p[0], y - p[1]); if (d < bd) { bd = d; best = [x, y]; } };
  for (const s of ofsOwnSegs(i).concat(ofsPdfSegs(i, p))) { cand(s[0], s[1]); cand(s[2], s[3]); }
  return best;
}

/** A cópia paralela de um trecho, do lado em que está o ponto p. */
function ofsParallel(s, p, d) {
  const dx = s[2] - s[0], dy = s[3] - s[1], L = Math.hypot(dx, dy);
  if (L < 1e-6) return null;
  const side = Math.sign(dx * (p[1] - s[1]) - dy * (p[0] - s[0])) || 1;
  const nx = -dy / L * d * side, ny = dx / L * d * side;
  return [[s[0] + nx, s[1] + ny], [s[2] + nx, s[3] + ny]];
}

function ofsArcPts(c, r, a0, sweep) {
  const n = Math.max(8, Math.min(240, Math.ceil(Math.abs(sweep) * r / 3)));
  const pts = [];
  for (let k = 0; k <= n; k++) { const a = a0 + sweep * k / n; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  return pts;
}

const ofsLabel = (x, y, t) => `<text class="m-area-t seg" x="${x}" y="${y}" font-size="${sheetFs(View.page)}">${t}</text>`;
const ofsPoly = (pts, cls, style) => `<polyline class="${cls}" ${style ? `style="${style}"` : ""} points="${pts.map((q) => q.join(",")).join(" ")}"/>`;
const OFS_STYLE = "stroke:#d91f8c;stroke-width:2;stroke-dasharray:6 4";

/** Mostra o que vai sair quando o mouse passa na folha. */
function ofsHover(i, p, shift) {
  OFS.lastHover = { page: i, p };
  const S = 1 / View.S(), d = ofsPt(i);
  if (Areas.mode === "offset") {
    if (!d) { ovSet(i, "tool", ""); setCursor("not-allowed"); return; }
    const s = ofsNearestSeg(i, p);
    if (!s) { ovSet(i, "tool", ""); setCursor("cross"); return; }
    const q = ofsParallel(s, p, d);
    setCursor("pointer");
    ovSet(i, "tool", ofsPoly([[s[0], s[1]], [s[2], s[3]]], "m-draw", "stroke:#2f6fdb;stroke-width:3;stroke-dasharray:none;opacity:.6")
      + (q ? ofsPoly(q, "m-draw", OFS_STYLE) + ofsLabel((q[0][0] + q[1][0]) / 2 + 6 * S, (q[0][1] + q[1][1]) / 2 - 6 * S, fmtLen(OFS.dist) + " m") : ""));
    return;
  }
  // arco
  setCursor(d ? "cross" : "not-allowed");
  if (!d) { ovSet(i, "tool", ""); return; }
  const A = OFS.arc;
  if (!A || A.page !== i) {
    const sp = ofsSnapPoint(i, p) || p;
    ovSet(i, "tool", `<circle class="m-draw" style="${OFS_STYLE};opacity:.45" cx="${sp[0]}" cy="${sp[1]}" r="${d}"/><circle class="m-vtx" cx="${sp[0]}" cy="${sp[1]}" r="${4 * S}"/>`);
    return;
  }
  const ang = Math.atan2(p[1] - A.c[1], p[0] - A.c[0]);
  let html = `<circle class="m-vtx" cx="${A.c[0]}" cy="${A.c[1]}" r="${4 * S}"/>`;
  if (A.step === 1) {
    const e = [A.c[0] + d * Math.cos(ang), A.c[1] + d * Math.sin(ang)];
    html += `<circle class="m-draw" style="${OFS_STYLE};opacity:.35" cx="${A.c[0]}" cy="${A.c[1]}" r="${d}"/>` + ofsPoly([A.c, e], "m-draw") + ofsLabel(e[0] + 6 * S, e[1] - 6 * S, "R " + fmtLen(OFS.dist) + " m");
  } else {
    let delta = ang - A.last;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta <= -Math.PI) delta += 2 * Math.PI;
    A.sweep = clamp(A.sweep + delta, -2 * Math.PI, 2 * Math.PI); A.last = ang;
    const pts = ofsArcPts(A.c, d, A.a0, A.sweep), e = pts[pts.length - 1];
    html += ofsPoly([pts[0], A.c, e], "m-draw") + ofsPoly(pts, "m-draw", OFS_STYLE)
      + ofsLabel(e[0] + 6 * S, e[1] - 6 * S, "R " + fmtLen(OFS.dist) + " m · " + Math.round(Math.abs(A.sweep) * 180 / Math.PI) + "°");
  }
  ovSet(i, "tool", html);
}

function ofsNoScale() {
  toast("Para usar o Offset, a folha precisa de escala: escolha no painel ou calibre numa cota.", { kind: "warn" });
}

async function ofsAddLine(i, pts, label) {
  const id = await objAdd(i, { kind: "pen", brush: "dash", pts, color: OFS.color, width: 1, smooth: false, layer: OFS_LAYER }, label);
  if (id) { OFS.segs.delete(i); renderPanel(); }
  return id;
}

/** Clique na folha nos modos Offset e Arco. */
async function ofsClick(i, p) {
  const d = ofsPt(i);
  if (!d) { ofsNoScale(); return; }
  if (Areas.mode === "offset") {
    const s = ofsNearestSeg(i, p);
    if (!s) { toast("Clique perto de uma linha, do lado em que a cópia deve sair."); return; }
    const q = ofsParallel(s, p, d);
    if (q) await ofsAddLine(i, q, "linha de offset de " + fmtLen(OFS.dist) + " m");
    return;
  }
  const A = OFS.arc;
  if (!A || A.page !== i) {
    OFS.arc = { page: i, c: ofsSnapPoint(i, p) || p, step: 1 };
    toast("Agora clique onde o arco começa.");
    ofsHover(i, p);
    return;
  }
  const ang = Math.atan2(p[1] - A.c[1], p[0] - A.c[0]);
  if (A.step === 1) {
    if (Math.hypot(p[0] - A.c[0], p[1] - A.c[1]) < 1) return;
    Object.assign(A, { step: 2, a0: ang, last: ang, sweep: 0 });
    toast("Gire o mouse no sentido do arco e clique onde ele termina.");
    return;
  }
  ofsHover(i, p);
  if (Math.abs(A.sweep) < 0.02) { toast("Gire o mouse para abrir o arco antes de clicar."); return; }
  OFS.arc = null;
  ovSet(i, "tool", "");
  await ofsAddLine(i, ofsArcPts(A.c, d, A.a0, A.sweep), "arco de raio " + fmtLen(OFS.dist) + " m");
}

function ofsCancel() {
  if (!OFS.arc) return false;
  const i = OFS.arc.page;
  OFS.arc = null;
  ovSet(i, "tool", "");
  return true;
}

/** Painel dos dois modos. */
function ofsPanel(i) {
  const f = el("input", { class: "field num", type: "text", inputmode: "decimal", "aria-label": "Distância do offset em metros" });
  f.value = fmtLen(OFS.dist).replace(/,00$/, "");
  const apply = () => {
    const v = parseBR(f.value.replace(/\s*m$/i, "").trim());
    if (v > 0) { OFS.dist = v; prefs.set("offsetDist", v); f.classList.remove("bad"); }
    else f.classList.add("bad");
  };
  f.addEventListener("input", apply);
  f.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); apply(); f.blur(); } });
  const quick = el("div", { class: "pg-quick" }, [0.05, 0.1, 0.15, 0.6, 0.8, 1, 1.5].map((v) =>
    el("button", { class: "btn sm" + (Math.abs(v - OFS.dist) < 1e-9 ? " on" : ""), text: fmtLen(v).replace(/,?0+$/, "").replace(/,$/, "") || "0", onclick: () => { OFS.dist = v; prefs.set("offsetDist", v); renderPanel(); } })));
  const d = ofsPt(i);
  return [
    el("label", { class: "lbl", text: Areas.mode === "arc" ? "Raio (a mesma distância do Offset)" : "Distância do offset" }),
    el("div", { class: "row ofs-row" }, [f, el("span", { class: "hint", text: "m" })]),
    quick,
    !d ? el("p", { class: "hint warn", html: "Sem escala nesta folha: escolha a escala abaixo ou <b>calibre</b> numa cota." }) : null,
    P_.hint(Areas.mode === "offset"
      ? "Passe o mouse perto de uma linha (da planta ou desenhada aqui): aparece a cópia paralela. <b>Clique do lado</b> em que ela deve sair. Pode repetir em outras linhas e fazer offset do offset."
      : "Clique no <b>centro</b> (encaixa nas pontas das linhas), depois onde o arco <b>começa</b>, gire o mouse no sentido que quiser e clique onde ele <b>termina</b>. <kbd>Esc</kbd> cancela."),
    P_.hint(`As linhas saem tracejadas, em rosa, na camada “${OFS_LAYER}”: dá para esconder em Camadas, mover ou apagar com Selecionar.`),
  ];
}
