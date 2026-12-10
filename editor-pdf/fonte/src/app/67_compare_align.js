/*
 * Alinhar à mão as duas versões antes de comparar.
 * Mostra a nova em verde e a antiga em vermelho, uma sobre a outra (onde coincidem, fica escuro).
 * Arraste a antiga (ou use as setas) até as linhas baterem; ou marque o mesmo ponto nas duas
 * (2 pares de pontos acertam também escala e giro, para plantas exportadas diferente).
 * Guarda: ponto na antiga = A · ponto na nova + b (pontos do PDF), A no formato do canvas [a, b, c, d].
 */

Cmp.T = Cmp.T || new Map();          // "novaAba:folha|antigaAba:folha" → alinhamento
const cmpKey = (nId, nP, oId, oP) => `${nId}:${nP}|${oId}:${oP}`;
function cmpManual() {
  if (!Cmp.useManual) return null;
  return Cmp.T.get(cmpKey(Cmp.newId, Cmp.all ? "*" : Cmp.newPage || 0, Cmp.oldId, Cmp.all ? "*" : Cmp.oldPage || 0)) || Cmp.T.get(cmpKey(Cmp.newId, Cmp.newPage || 0, Cmp.oldId, Cmp.oldPage || 0)) || null;
}
const T_ID = () => ({ A: [1, 0, 0, 1], b: [0, 0] });
const tScale = (T) => Math.hypot(T.A[0], T.A[1]);
const tAngle = (T) => Math.atan2(T.A[1], T.A[0]) * 180 / Math.PI;
const tApply = (T, p) => [T.A[0] * p[0] + T.A[2] * p[1] + T.b[0], T.A[1] * p[0] + T.A[3] * p[1] + T.b[1]];
function tFrom(s, deg, keepNew, keepOld) {
  const r = deg * Math.PI / 180, a = s * Math.cos(r), b = s * Math.sin(r);
  const A = [a, b, -b, a];
  return { A, b: [keepOld[0] - (A[0] * keepNew[0] + A[2] * keepNew[1]), keepOld[1] - (A[1] * keepNew[0] + A[3] * keepNew[1])] };
}

/** Folha em cores para a sobreposição: escuro vira `rgb` (multiplica bem com a outra). */
function cmpTint(img, rgb) {
  const cv = document.createElement("canvas");
  cv.width = img.w; cv.height = img.h;
  const g = cv.getContext("2d"), im = g.createImageData(img.w, img.h), o = im.data;
  for (let j = 0, q = 0; j < img.d.length; j++, q += 4) {
    const a = Math.min(1, img.d[j] / 170);
    o[q] = 255 - a * (255 - rgb[0]); o[q + 1] = 255 - a * (255 - rgb[1]); o[q + 2] = 255 - a * (255 - rgb[2]); o[q + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return cv;
}

async function cmpAligner() {
  const tabs = cmpTabs(), nw = tabs.find((t) => t.id === Cmp.newId), od = tabs.find((t) => t.id === Cmp.oldId);
  if (!nw || !od || nw.id === od.id) { toast("Escolha duas versões diferentes.", { kind: "warn" }); return; }
  const nP = clamp(Cmp.newPage || 0, 0, nw.pages.length - 1), oP = clamp(Cmp.oldPage || 0, 0, od.pages.length - 1);
  const pgN = nw.pages[nP], pgO = od.pages[oP];
  let kp = 2600 / Math.max(pgN.w, pgN.h);
  if (pgN.w * pgN.h * kp * kp > 6e6) kp = Math.sqrt(6e6 / (pgN.w * pgN.h));
  busy("Preparando as duas versões…", null);
  let dn, dO;
  try { dn = await cmpDark(nw.id, nP, kp, pgN); dO = await cmpDark(od.id, oP, kp, pgO); }
  catch (e) { busyDone(); toast("Não foi possível preparar: " + e.message, { kind: "warn" }); return; }
  busyDone();
  const imgN = cmpTint(dn, [0, 150, 60]), imgO = cmpTint(dO, [220, 30, 35]);
  const key = cmpKey(nw.id, nP, od.id, oP);
  /** Sem alinhamento guardado: a diferença de escala e, se as escalas forem diferentes, o melhor encaixe na folha toda. */
  const startT = () => {
    const t = cmpScaleT(pgN, pgO, cmpInkCenter(dn, kp), cmpInkCenter(dO, kp));
    if (Math.abs(cmpScaleRatio() - 1) <= 0.001) return t;
    const [dx, dy] = cmpAlignWide(dn, cmpWarp(dO, t, kp, dn.w, dn.h)), ux = dx / kp, uy = dy / kp;
    return { A: t.A, b: [t.b[0] + t.A[0] * ux + t.A[2] * uy, t.b[1] + t.A[1] * ux + t.A[3] * uy] };
  };
  let T = Cmp.T.get(key) ? JSON.parse(JSON.stringify(Cmp.T.get(key))) : startT();

  // ---- tela
  const cv = el("canvas", { class: "al-cv" });
  // escala de cada versão: mudar uma refaz o tamanho da antiga, mantendo o ponto no meio da tela no lugar
  const onScl = () => { T = startT(); sync(); renderPanel(); };
  const sclN = cmpScaleSel("new", () => onScl()), sclO = cmpScaleSel("old", () => onScl());
  const scaleIn = el("input", { class: "field", type: "number", step: "0.1", min: "10", max: "1000", "aria-label": "Tamanho da antiga (%)" });
  const rotIn = el("input", { class: "field", type: "number", step: "0.1", min: "-180", max: "180", "aria-label": "Giro da antiga (graus)" });
  const info = el("span", { class: "al-info" });
  const ptsBtn = el("button", { class: "btn" }, [ic("target", 15), el("span", { text: "Marcar pontos" })]);
  const hint = el("div", { class: "al-hint" });
  const root = el("div", { id: "aligner", role: "dialog", "aria-label": "Alinhar as versões" }, [
    el("div", { class: "al-bar" }, [
      el("b", { text: "Alinhar as versões" }),
      el("span", { class: "al-leg" }, [el("i", { class: "g" }), "nova: " + nw.name + " (folha " + (nP + 1) + ")", el("i", { class: "r" }), "antiga: " + od.name + " (folha " + (oP + 1) + ")", el("i", { class: "k" }), "igual"]),
      el("span", { class: "grow" }),
      el("label", { class: "al-f", title: "Escala do desenho de cada versão. Escolher aqui acerta o tamanho da antiga." }, ["Nova", sclN, "Antiga", sclO]),
      el("span", { class: "al-f", title: "Tamanho da antiga. Teclas + e − (Shift: passo maior); Alt + roda do mouse." }, ["Tamanho",
        el("button", { class: "btn al-step", title: "Diminuir a antiga (tecla −)", onclick: () => grow(-1, false) }, [el("span", { text: "−" })]),
        scaleIn, "%",
        el("button", { class: "btn al-step", title: "Aumentar a antiga (tecla +)", onclick: () => grow(1, false) }, [el("span", { text: "+" })])]),
      el("label", { class: "al-f" }, ["Giro", rotIn, "°"]),
      ptsBtn,
      el("button", { class: "btn", onclick: () => auto() }, [ic("compare", 15), el("span", { text: "Automático" })]),
      el("button", { class: "btn", onclick: () => { T = startT(); sync(); } }, [el("span", { text: "Zerar" })]),
      el("button", { class: "btn", onclick: () => close(false) }, [el("span", { text: "Cancelar" })]),
      el("button", { class: "btn primary", onclick: () => close(true) }, [ic("check", 15), el("span", { text: "Comparar assim" })]),
    ]),
    el("div", { class: "al-stage" }, [cv, hint, info]),
  ]);
  document.body.append(root);
  hydrateIcons(root);
  const stage = root.querySelector(".al-stage");
  const V = { z: 1, x: 0, y: 0 };                         // tela = V.z · pixel da nova + (V.x, V.y)
  let pts = null, pair = [];                               // modo pontos: pares [nova, antiga] em pontos do PDF
  const fit = () => {
    const r = stage.getBoundingClientRect();
    V.z = Math.min(r.width / dn.w, r.height / dn.h) * 0.96;
    V.x = (r.width - dn.w * V.z) / 2; V.y = (r.height - dn.h * V.z) / 2;
  };
  const draw = () => {
    const r = stage.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    const g = cv.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#f3f3f3"; g.fillRect(0, 0, cv.width, cv.height);
    g.imageSmoothingEnabled = V.z < 2;
    const s = V.z * dpr;
    g.setTransform(s, 0, 0, s, V.x * dpr, V.y * dpr);
    g.drawImage(imgN, 0, 0);
    g.globalCompositeOperation = "multiply";
    const M = cmpInv(T, kp);                                // antiga (px) → nova (px)
    g.transform(M[0], M[1], M[2], M[3], M[4], M[5]);
    g.drawImage(imgO, 0, 0);
    g.globalCompositeOperation = "source-over";
    // pontos marcados
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mark = (p, col, n) => {
      const x = p[0] * kp * V.z + V.x, y = p[1] * kp * V.z + V.y;
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.moveTo(x - 14, y); g.lineTo(x + 14, y); g.moveTo(x, y - 14); g.lineTo(x, y + 14); g.stroke();
      g.fillStyle = col; g.font = "700 12px Arial"; g.fillText(String(n), x + 11, y - 9);
    };
    if (pts) pts.forEach((pr, n) => { if (pr[0]) mark(pr[0], "#008c3c", n + 1); if (pr[1]) mark(pr[1].shown, "#d71a1f", n + 1); });
  };
  const sync = () => {
    scaleIn.value = (100 / tScale(T)).toFixed(1);             // tamanho da antiga na tela: 200% = aumentada 2×
    const ang = tAngle(T);
    rotIn.value = (Math.abs(ang) < 0.005 ? 0 : ang).toFixed(2);
    const mm = (v) => (v * 25.4 / 72).toFixed(1).replace(".", ",");
    info.textContent = `Antiga deslocada ${mm(-T.b[0])} mm × ${mm(-T.b[1])} mm`;
    draw();
  };
  const hintSet = () => {
    if (!pts) { hint.innerHTML = "Arraste a planta <b>vermelha</b> até as linhas baterem (setas: 1 pixel; <kbd>Shift</kbd>+setas: 10). <b>Tamanho</b>: botões − e +, teclas <kbd>+</kbd> e <kbd>−</kbd> ou <kbd>Alt</kbd>+roda (no ponto do mouse). Roda do mouse: zoom; botão do meio ou <kbd>Espaço</kbd>+arrastar: andar. Onde ficou igual, as linhas ficam escuras."; return; }
    const n = pts.length, last = pts[n - 1];
    hint.innerHTML = !last || last[1] ? `Ponto ${n + (last && last[1] ? 1 : 0)}: clique num canto ou cruzamento da planta <b style="color:#008c3c">verde</b>.` : `Agora clique no <b>mesmo</b> ponto na planta <b style="color:#d71a1f">vermelha</b>.`;
    if (n === 2 && pts[1][1]) hint.innerHTML = "Pronto: 2 pares de pontos acertaram posição, escala e giro. Ajuste fino arrastando, ou clique em <b>Comparar assim</b>.";
  };
  const viewCenterNew = () => { const r = stage.getBoundingClientRect(); return [((r.width / 2 - V.x) / V.z) / kp, ((r.height / 2 - V.y) / V.z) / kp]; };
  const setSR = () => {
    const s = 100 / parseFloat(String(scaleIn.value).replace(",", ".")), d = parseFloat(String(rotIn.value).replace(",", "."));
    if (!(s > 0.05) || !(s < 20) || !isFinite(d)) return;
    const c = viewCenterNew();
    T = tFrom(s, d, c, tApply(T, c));
    sync();
  };
  scaleIn.addEventListener("change", setSR); rotIn.addEventListener("change", setSR);
  /** Aumenta ou diminui a antiga em volta de um ponto (o meio da tela, ou o mouse). Passo 0,5% (Shift: 5%). */
  const grow = (d, big, at) => {
    const f = Math.pow(big ? 1.05 : 1.005, d), c = at || viewCenterNew();
    T = tFrom(tScale(T) / f, tAngle(T), c, tApply(T, c));   // antiga maior na tela = menos pontos da antiga por ponto da nova
    sync();
  };
  const auto = () => {
    busy("Procurando o encaixe…", null);
    setTimeout(() => {
      try { const [dx, dy] = cmpAlign(dn, dO); T = { A: [1, 0, 0, 1], b: [dx / kp, dy / kp] }; sync(); toast(dx || dy ? "Encaixe automático aplicado. Confira e ajuste se precisar." : "O automático não achou um encaixe melhor. Ajuste à mão."); }
      finally { busyDone(); }
    }, 30);
  };
  ptsBtn.addEventListener("click", () => { pts = pts ? null : []; ptsBtn.classList.toggle("primary", !!pts); hintSet(); draw(); });

  // ---- mouse e teclado
  const toNew = (e) => { const r = stage.getBoundingClientRect(); return [((e.clientX - r.left - V.x) / V.z) / kp, ((e.clientY - r.top - V.y) / V.z) / kp]; };
  let space = false;
  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (e.altKey) { grow(e.deltaY < 0 ? 1 : -1, e.shiftKey, toNew(e)); return; }
    const r = stage.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const f = Math.exp(-e.deltaY * 0.0015), z = clamp(V.z * f, 0.05, 40);
    V.x = mx - (mx - V.x) * z / V.z; V.y = my - (my - V.y) * z / V.z; V.z = z;
    draw();
  }, { passive: false });
  cv.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    const panning = e.button === 1 || e.button === 2 || space;
    const x0 = e.clientX, y0 = e.clientY, V0 = { ...V }, T0 = JSON.parse(JSON.stringify(T));
    let moved = false;
    const mv = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (Math.hypot(dx, dy) > 3) moved = true;
      if (panning) { V.x = V0.x + dx; V.y = V0.y + dy; draw(); return; }
      if (pts) return;
      // arrastar a antiga: o desenho vermelho anda junto com o mouse
      const ux = dx / V.z / kp, uy = dy / V.z / kp;
      T = { A: T0.A, b: [T0.b[0] - (T0.A[0] * ux + T0.A[2] * uy), T0.b[1] - (T0.A[1] * ux + T0.A[3] * uy)] };
      sync();
    };
    const up = (ev) => {
      cv.removeEventListener("pointermove", mv); cv.removeEventListener("pointerup", up);
      if (!pts || panning || moved) return;
      const p = toNew(ev), last = pts[pts.length - 1];
      if (!last || last[1]) { if (pts.length === 2) pts = []; pts.push([p, null]); }
      else {
        last[1] = { shown: p, old: tApply(T, p) };          // onde o ponto está na antiga
        if (pts.length === 1) { const n1 = last[0], o1 = last[1].old; T = { A: T.A, b: [o1[0] - (T.A[0] * n1[0] + T.A[2] * n1[1]), o1[1] - (T.A[1] * n1[0] + T.A[3] * n1[1])] }; }
        else {
          const [n1, o1] = [pts[0][0], pts[0][1].old], [n2, o2] = [pts[1][0], pts[1][1].old];
          const vn = [n2[0] - n1[0], n2[1] - n1[1]], vo = [o2[0] - o1[0], o2[1] - o1[1]], ln = Math.hypot(vn[0], vn[1]);
          if (ln > 1) T = tFrom(Math.hypot(vo[0], vo[1]) / ln, (Math.atan2(vo[1], vo[0]) - Math.atan2(vn[1], vn[0])) * 180 / Math.PI, n1, o1);
        }
        // depois de encaixar, o ponto vermelho passa a ficar sobre o verde
        for (const pr of pts) if (pr[1]) pr[1].shown = pr[0];
      }
      hintSet(); sync();
    };
    cv.addEventListener("pointermove", mv); cv.addEventListener("pointerup", up);
  });
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  const onKey = (e) => {
    if (e.target.tagName === "INPUT") { if (e.key === "Enter") e.target.blur(); return; }
    if (e.key === " ") { space = e.type === "keydown"; e.preventDefault(); return; }
    if (e.type !== "keydown") return;
    if (e.key === "Escape") { e.preventDefault(); if (pts) { pts = null; ptsBtn.classList.remove("primary"); hintSet(); draw(); } else close(false); return; }
    const st = (e.shiftKey ? 10 : 1) / V.z / kp, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") { e.preventDefault(); grow(e.key === "+" || e.key === "=" ? 1 : -1, e.shiftKey); return; }
    if (mv) { e.preventDefault(); T = { A: T.A, b: [T.b[0] - (T.A[0] * mv[0] + T.A[2] * mv[1]), T.b[1] - (T.A[1] * mv[0] + T.A[3] * mv[1])] }; sync(); }
  };
  window.addEventListener("keydown", onKey, true); window.addEventListener("keyup", onKey, true);
  const onResize = () => draw();
  window.addEventListener("resize", onResize);
  let done;
  const finished = new Promise((r) => { done = r; });
  function close(ok) {
    window.removeEventListener("keydown", onKey, true); window.removeEventListener("keyup", onKey, true); window.removeEventListener("resize", onResize);
    root.remove();
    if (ok) {
      Cmp.T.set(key, T);
      if (Cmp.all) Cmp.T.set(cmpKey(nw.id, "*", od.id, "*"), T);
      Cmp.useManual = true;
    }
    done(ok);
  }
  requestAnimationFrame(() => { fit(); hintSet(); sync(); });
  const ok = await finished;
  renderPanel();
  if (ok) cmpRun();
}
