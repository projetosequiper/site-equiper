/*
 * Comparar duas versões de uma planta: sobrepõe a versão nova na antiga e gera um PDF novo (numa aba)
 * em que o que saiu fica vermelho, o que entrou fica verde e o que não mudou fica cinza.
 * O editor tenta alinhar sozinho as duas folhas (quando uma veio deslocada).
 */

const Cmp = { oldId: null, newId: null, all: false, align: prefs.get("cmpAlign", true) };

/**
 * Escala de cada versão (1:50, 1:100…). Lida da folha quando está escrita ("ESC.: 1/50"); a pessoa pode escolher outra.
 * Se as duas forem diferentes, a antiga é aumentada ou diminuída para ficar no tamanho da nova antes de comparar.
 */
Cmp.read = new Map();                  // "aba:folha" → escala lida (null = não achou), ou uma Promise enquanto lê
Cmp.pick = { new: 0, old: 0 };         // escala escolhida à mão (0 = a lida da folha)
function cmpReadScale(tabId, page) {
  const key = tabId + ":" + page;
  if (Cmp.read.has(key)) { const v = Cmp.read.get(key); return v instanceof Promise ? undefined : v; }
  if (typeof ScaleSeen !== "undefined" && ScaleSeen.has(key)) { Cmp.read.set(key, ScaleSeen.get(key)); return ScaleSeen.get(key); }
  const p = Engine.callOn(tabId, "words", page).then((r) => areaScaleRead(r)).catch(() => null)
    .then((v) => { Cmp.read.set(key, v); if (Tool === Tools.compare) renderPanel(); return v; });
  Cmp.read.set(key, p);
  return undefined;
}
/** Escala usada para a versão ("new" ou "old"): a escolhida, senão a lida; 0 se não se sabe. */
function cmpScale(which) {
  if (Cmp.pick[which]) return Cmp.pick[which];
  const id = which === "new" ? Cmp.newId : Cmp.oldId, pg = which === "new" ? Cmp.newPage || 0 : Cmp.oldPage || 0;
  return id == null ? 0 : cmpReadScale(id, pg) || 0;
}
/** Quanto a antiga tem de ser multiplicada para ficar do tamanho da nova (1 se não se sabe ou se é igual). */
function cmpScaleRatio() {
  const n = cmpScale("new"), o = cmpScale("old");
  return n && o ? o / n : 1;
}
/** Centro do que está desenhado na folha (imagem de "escuro"), em pontos do PDF; sem nada, o centro da folha. */
function cmpInkCenter(img, k) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y += 2) { const r = y * img.w; for (let x = 0; x < img.w; x += 2) if (img.d[r + x] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return x1 < 0 ? [img.w / 2 / k, img.h / 2 / k] : [(x0 + x1) / 2 / k, (y0 + y1) / 2 / k];
}
/**
 * Alinhamento só pela escala: a antiga aumentada/diminuída com o centro do desenho dela sobre o centro do desenho da nova
 * (aumentar em volta do centro da folha jogava parte do desenho para fora). `cN`, `cO`: centros, em pontos.
 */
function cmpScaleT(pgN, pgO, cN, cO) {
  const f = cmpScaleRatio(), s = 1 / f;                       // ponto na antiga = s · ponto na nova + b
  cN = cN || [pgN.w / 2, pgN.h / 2]; cO = cO || [pgO.w / 2, pgO.h / 2];
  return { A: [s, 0, 0, s], b: [cO[0] - s * cN[0], cO[1] - s * cN[1]] };
}
/** Campo de escala de uma versão, para o painel e para a tela de alinhar. */
function cmpScaleSel(which, onChange) {
  const id = which === "new" ? Cmp.newId : Cmp.oldId, pg = which === "new" ? Cmp.newPage || 0 : Cmp.oldPage || 0;
  const rd = id == null ? null : cmpReadScale(id, pg);
  const s = el("select", { class: "field", "aria-label": "Escala da " + (which === "new" ? "nova" : "antiga") }, [
    el("option", { value: "0", text: rd ? "1:" + rd + " (lida da folha)" : rd === undefined ? "Lendo a escala…" : "Não sei (não muda o tamanho)" }),
    ...SCALES.map((d) => el("option", { value: String(d), text: "1:" + d })),
  ]);
  s.value = String(Cmp.pick[which] || 0);
  if (!s.value) s.value = "0";
  s.addEventListener("change", () => { Cmp.pick[which] = +s.value; onChange(); });
  return s;
}

function cmpTabs() {
  return Tabs.list.map((t) => ({ id: t.id, name: t.id === Tabs.active ? Doc.name : t.state.name, pages: t.id === Tabs.active ? Doc.pages : t.state.pages }));
}

/** Folha em tons de "escuro" (0 = branco, 255 = preto), no tamanho em pixels pedido. */
async function cmpDark(tabId, page, k, pg) {
  const r = await Engine.callOn(tabId, "renderRegion", { page, k, x: 0, y: 0, w: pg.w * k, h: pg.h * k });
  const px = r.pixels, n = r.w * r.h, d = new Uint8Array(n);
  for (let j = 0, q = 0; j < n; j++, q += 4) d[j] = 255 - ((px[q] * 77 + px[q + 1] * 151 + px[q + 2] * 28) >> 8);
  return { d, w: r.w, h: r.h };
}

/** Reduz pegando o mais escuro de cada bloco (assim linhas finas não somem). */
function cmpShrink(img, f) {
  const w = Math.max(1, Math.floor(img.w / f)), h = Math.max(1, Math.floor(img.h / f)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0;
    for (let yy = y * f; yy < y * f + f; yy++) { const row = yy * img.w; for (let xx = x * f; xx < x * f + f; xx++) { const v = img.d[row + xx]; if (v > m) m = v; } }
    out[y * w + x] = m;
  }
  return { d: out, w, h };
}
function cmpScore(a, b, dx, dy) {
  let s = 0;
  const w = a.w, h = a.h;
  for (let y = Math.max(0, -dy); y < Math.min(h, b.h - dy); y++) {
    const ra = y * w, rb = (y + dy) * b.w;
    for (let x = Math.max(0, -dx); x < Math.min(w, b.w - dx); x++) { const va = a.d[ra + x]; if (va > 60) { const vb = b.d[rb + x + dx]; if (vb > 60) s += va * vb; } }
  }
  return s;
}
/** Deslocamento (em pixels da imagem cheia) que melhor encaixa a antiga sobre a nova. */
function cmpAlign(nw, od) {
  const f1 = Math.max(1, Math.round(Math.max(nw.w, nw.h) / 260));
  const a1 = cmpShrink(nw, f1), b1 = cmpShrink(od, f1), R = Math.round(Math.max(a1.w, a1.h) * 0.06);
  const base = cmpScore(a1, b1, 0, 0);
  let best = [0, 0], bs = base;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const s = cmpScore(a1, b1, dx, dy); if (s > bs) { bs = s; best = [dx, dy]; } }
  const f2 = Math.max(1, Math.round(Math.max(nw.w, nw.h) / 1000));
  const a2 = cmpShrink(nw, f2), b2 = cmpShrink(od, f2), c = [Math.round(best[0] * f1 / f2), Math.round(best[1] * f1 / f2)], r2 = Math.ceil(f1 / f2) + 1;
  let best2 = c, bs2 = -1;
  for (let dy = c[1] - r2; dy <= c[1] + r2; dy++) for (let dx = c[0] - r2; dx <= c[0] + r2; dx++) { const s = cmpScore(a2, b2, dx, dy); if (s > bs2) { bs2 = s; best2 = [dx, dy]; } }
  const base2 = cmpScore(a2, b2, 0, 0);
  if (bs2 <= base2 * 1.03) return [0, 0];                       // não melhora de verdade: fica como está
  return [best2[0] * f2, best2[1] * f2];
}
/**
 * Encaixe procurando na folha inteira (para quando a antiga mudou de tamanho e o desenho pode ter ido para qualquer lugar).
 * Primeiro numa imagem pequena (~110 px), depois refina em imagens maiores em volta do melhor.
 */
function cmpAlignWide(nw, od) {
  const big = Math.max(nw.w, nw.h);
  const levels = [Math.max(1, Math.round(big / 110)), Math.max(1, Math.round(big / 400)), Math.max(1, Math.round(big / 1200))];
  let best = [0, 0], prevF = 0;
  for (const f of levels) {
    const a = cmpShrink(nw, f), b = cmpShrink(od, f);
    let c, r;
    if (!prevF) { c = [0, 0]; r = Math.round(Math.max(a.w, a.h) * 0.5); }
    else { c = [Math.round(best[0] / f), Math.round(best[1] / f)]; r = Math.ceil(prevF / f) + 1; }
    let bs = -1, bb = c;
    for (let dy = c[1] - r; dy <= c[1] + r; dy++) for (let dx = c[0] - r; dx <= c[0] + r; dx++) { const s = cmpScore(a, b, dx, dy); if (s > bs) { bs = s; bb = [dx, dy]; } }
    best = [bb[0] * f, bb[1] * f]; prevF = f;
  }
  return best;
}

/** Engrossa 1 pixel (máximo 3×3), para não acusar diferença por meio pixel de deslocamento. */
function cmpDilate(img) {
  const { w, h, d } = img, t = new Uint8Array(w * h), o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const r = y * w; for (let x = 0; x < w; x++) { let m = d[r + x]; if (x > 0 && d[r + x - 1] > m) m = d[r + x - 1]; if (x < w - 1 && d[r + x + 1] > m) m = d[r + x + 1]; t[r + x] = m; } }
  for (let y = 0; y < h; y++) { const r = y * w; for (let x = 0; x < w; x++) { let m = t[r + x]; if (y > 0 && t[r - w + x] > m) m = t[r - w + x]; if (y < h - 1 && t[r + w + x] > m) m = t[r + w + x]; o[r + x] = m; } }
  return { d: o, w, h };
}

/** Monta a imagem comparada de uma folha. Devolve JPEG (bytes), tamanho e quanto mudou. */
async function cmpPage(newTab, newPage, oldTab, oldPage, pageW, pageH, oldPg) {
  let k = 3600 / Math.max(pageW, pageH);
  if (pageW * pageH * k * k > 11e6) k = Math.sqrt(11e6 / (pageW * pageH));
  const nw = await cmpDark(newTab, newPage, k, { w: pageW, h: pageH });
  let od = await cmpDark(oldTab, oldPage, k, oldPg), dx = 0, dy = 0;
  const T = cmpManual();
  if (T) od = cmpWarp(od, T, k, nw.w, nw.h);                     // alinhamento feito à mão
  else {
    // escalas diferentes (1:50 × 1:100): a antiga vai para o tamanho da nova, centrada; depois o encaixe fino
    if (Math.abs(cmpScaleRatio() - 1) > 0.001) {
      // muda o tamanho, procura o encaixe na folha toda e refaz a mudança já na posição final (assim nada fica cortado na borda)
      const t0 = cmpScaleT({ w: pageW, h: pageH }, oldPg, cmpInkCenter(nw, k), cmpInkCenter(od, k));
      const [sx, sy] = cmpAlignWide(nw, cmpWarp(od, t0, k, nw.w, nw.h)), ux = sx / k, uy = sy / k;
      od = cmpWarp(od, { A: t0.A, b: [t0.b[0] + t0.A[0] * ux + t0.A[2] * uy, t0.b[1] + t0.A[1] * ux + t0.A[3] * uy] }, k, nw.w, nw.h);
      if (Cmp.align) [dx, dy] = cmpAlign(nw, od);                // ajuste fino
    } else if (Cmp.align) [dx, dy] = cmpAlign(nw, od);
  }
  let nwD = cmpDilate(nw), odD = cmpDilate(od);
  // a antiga aumentada fica com a linha mais grossa (e a diminuída, mais fina): dá mais folga para não pintar a borda da linha
  const rs = T ? 1 : cmpScaleRatio(), extra = Math.min(4, Math.round(Math.max(rs, 1 / rs)) - 1);
  for (let n = 0; n < extra; n++) { if (rs > 1) nwD = cmpDilate(nwD); else odD = cmpDilate(odD); }
  const W = nw.w, H = nw.h, TH = 70;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), im = g.createImageData(W, H), out = im.data;
  let added = 0, removed = 0;
  for (let y = 0; y < H; y++) {
    const oy = y + dy, inY = oy >= 0 && oy < od.h;
    for (let x = 0; x < W; x++) {
      const j = y * W + x, q = j * 4, ox = x + dx, inside = inY && ox >= 0 && ox < od.w, oj = oy * od.w + ox;
      const dn = nw.d[j], dO = inside ? od.d[oj] : 0, dOd = inside ? odD.d[oj] : 0, dnd = nwD.d[j];
      let R, G, B;
      if (dn > TH && dOd <= TH) { const a = dn / 255; R = 255 - a * 255; G = 255 - a * 115; B = 255 - a * 200; added++; }          // entrou: verde
      else if (dO > TH && dnd <= TH) { const a = dO / 255; R = 255 - a * 40; G = 255 - a * 225; B = 255 - a * 220; removed++; }    // saiu: vermelho
      else { const v = 255 - Math.max(dn, dO) * 0.5; R = G = B = v; }                                                             // igual: cinza
      out[q] = R; out[q + 1] = G; out[q + 2] = B; out[q + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  // legenda no canto
  const fs = Math.max(14, Math.round(W / 95)), pad = fs * 0.7;
  g.font = `600 ${fs}px Arial, Helvetica, sans-serif`;
  const items = [["#d71a1f", tr("Saiu (só na antiga)")], ["#008c3c", tr("Entrou (só na nova)")], ["#9a9a9a", tr("Igual")]];
  const tw = items.reduce((a, it) => a + g.measureText(it[1]).width + fs * 2.2, 0) + pad;
  g.fillStyle = "rgba(255,255,255,.94)"; g.strokeStyle = "#333"; g.lineWidth = Math.max(1, fs / 12);
  g.fillRect(pad, pad, tw, fs * 2); g.strokeRect(pad, pad, tw, fs * 2);
  let x = pad * 2;
  for (const [c, t] of items) { g.fillStyle = c; g.fillRect(x, pad + fs * 0.5, fs, fs); x += fs * 1.4; g.fillStyle = "#111"; g.fillText(t, x, pad + fs * 1.36); x += g.measureText(t).width + fs * 0.8; }
  const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9));
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), w: W, h: H, added, removed, shift: T ? [0, 0] : [dx / k, dy / k] };
}

/**
 * Passa a versão antiga para a "grade" da nova, com o alinhamento feito à mão.
 * T: ponto na antiga = A · ponto na nova + b (em pontos do PDF); A = [a, c; b2, d] (escala e giro).
 */
function cmpWarp(od, T, k, W, H) {
  const src = document.createElement("canvas");
  src.width = od.w; src.height = od.h;
  const sg = src.getContext("2d"), si = sg.createImageData(od.w, od.h);
  for (let j = 0, q = 0; j < od.d.length; j++, q += 4) { const v = 255 - od.d[j]; si.data[q] = si.data[q + 1] = si.data[q + 2] = v; si.data[q + 3] = 255; }
  sg.putImageData(si, 0, 0);
  const dst = document.createElement("canvas");
  dst.width = W; dst.height = H;
  const g = dst.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  const M = cmpInv(T, k);
  g.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
  g.drawImage(src, 0, 0);
  const px = g.getImageData(0, 0, W, H).data, d = new Uint8Array(W * H);
  for (let j = 0, q = 0; j < d.length; j++, q += 4) d[j] = 255 - px[q];
  return { d, w: W, h: H };
}
/** Matriz do canvas que leva pixels da antiga para pixels da nova (mesmo k nas duas). */
function cmpInv(T, k) {
  const [a, b, c, d] = T.A, det = a * d - b * c;
  const ia = d / det, ib = -b / det, ic = -c / det, id = a / det;          // A⁻¹ (A = [a c; b d], formato do canvas)
  const ex = -(ia * T.b[0] + ic * T.b[1]) * k, ey = -(ib * T.b[0] + id * T.b[1]) * k;
  return [ia, ib, ic, id, ex, ey];
}

/** PDF simples com uma imagem JPEG por página. */
function jpegPdf(pages) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0;
  const put = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body, stream) => {
    offs[n] = len;
    put(`${n} 0 obj\n${body}\n`);
    if (stream) { put("stream\n"); put(stream); put("\nendstream\n"); }
    put("endobj\n");
  };
  put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const N = pages.length, kids = pages.map((_, k) => `${3 + k * 3} 0 R`).join(" ");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${N} >>`);
  pages.forEach((p, k) => {
    const pn = 3 + k * 3, cn = pn + 1, inum = pn + 2, w = +p.pw.toFixed(3), h = +p.ph.toFixed(3);
    const content = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`);
    obj(pn, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${inum} 0 R >> >> /Contents ${cn} 0 R >>`);
    obj(cn, `<< /Length ${content.length} >>`, content);
    obj(inum, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const total = 3 + N * 3, xref = len;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let n = 1; n < total; n++) x += String(offs[n]).padStart(10, "0") + " 00000 n \n";
  put(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len);
  let o = 0;
  for (const b of parts) { out.set(b, o); o += b.length; }
  return out;
}

async function cmpRun() {
  const tabs = cmpTabs(), nw = tabs.find((t) => t.id === Cmp.newId), od = tabs.find((t) => t.id === Cmp.oldId);
  if (!nw || !od || nw.id === od.id) { toast("Escolha duas versões diferentes.", { kind: "warn" }); return; }
  const pairs = [];
  if (Cmp.all) { for (let i = 0; i < Math.min(nw.pages.length, od.pages.length); i++) pairs.push([i, i]); }
  else pairs.push([clamp(Cmp.newPage || 0, 0, nw.pages.length - 1), clamp(Cmp.oldPage || 0, 0, od.pages.length - 1)]);
  const out = [];
  let added = 0, removed = 0, shifted = false;
  try {
    for (let k = 0; k < pairs.length; k++) {
      busy(pairs.length > 1 ? `Comparando… folha ${k + 1} de ${pairs.length}` : "Comparando as duas versões…", pairs.length > 1 ? k / pairs.length : null);
      await new Promise((r) => setTimeout(r, 30));
      const [pn, po] = pairs[k], pg = nw.pages[pn];
      const r = await cmpPage(nw.id, pn, od.id, po, pg.w, pg.h, od.pages[po]);
      out.push({ jpeg: r.jpeg, w: r.w, h: r.h, pw: pg.w, ph: pg.h });
      added += r.added; removed += r.removed;
      if (Math.hypot(r.shift[0], r.shift[1]) > 0.5) shifted = true;
    }
  } catch (e) {
    console.error(e);
    busyDone();
    toast("Não foi possível comparar: " + (e.message || e), { kind: "warn", ms: 8000 });
    return;
  }
  busyDone();
  const bytes = jpegPdf(out);
  const name = T("Comparação - {0} x {1}.pdf", nw.name.replace(/\.pdf$/i, ""), od.name.replace(/\.pdf$/i, ""));
  const ok = await openPdfBytes(bytes, name, null);
  if (!ok) return;
  logAction(`Comparação: ${nw.name} × ${od.name}`);
  const rs = cmpManual() ? 1 : cmpScaleRatio();
  toast(!added && !removed ? "Não achei diferença entre as duas versões." : `Comparação pronta: em vermelho o que saiu, em verde o que entrou.${Math.abs(rs - 1) > 0.001 ? ` A antiga (1:${cmpScale("old")}) foi ${rs > 1 ? "aumentada" : "diminuída"} para a escala da nova (1:${cmpScale("new")}).` : ""}${shifted ? " As folhas estavam deslocadas e foram alinhadas." : ""}`, { ms: 8000 });
}

Tools.compare = {
  id: "compare", label: "Comparar versões", short: "Comparar", icon: "compare", cursor: "",
  enter() {
    const tabs = cmpTabs();
    if (!tabs.some((t) => t.id === Cmp.newId)) Cmp.newId = Tabs.active;
    if (!tabs.some((t) => t.id === Cmp.oldId) || Cmp.oldId === Cmp.newId) { const o = tabs.find((t) => t.id !== Cmp.newId); Cmp.oldId = o ? o.id : null; }
    Cmp.newPage = View.page; Cmp.oldPage = View.page;
    Cmp.pick = { new: 0, old: 0 };
    renderPanel();                       // setTool desenha o painel antes de chamar enter: redesenha com as versões escolhidas
  },
  panel() {
    const tabs = cmpTabs();
    const sel = (val, on) => {
      const s = el("select", { class: "field" }, tabs.map((t) => el("option", { value: String(t.id), text: t.name })));
      s.value = String(val);
      s.addEventListener("change", () => { on(+s.value); Cmp.pick = { new: 0, old: 0 }; renderPanel(); });
      return s;
    };
    const nw = tabs.find((t) => t.id === Cmp.newId), od = tabs.find((t) => t.id === Cmp.oldId);
    const few = tabs.length < 2;
    return [
      P_.sec(null, [P_.hint("Sobrepõe duas versões da mesma planta e gera um PDF novo, numa aba: <b style='color:#d71a1f'>vermelho</b> é o que saiu, <b style='color:#008c3c'>verde</b> é o que entrou e cinza é o que ficou igual.")]),
      few ? P_.sec(null, [el("p", { class: "hint warn", text: "Abra também a outra versão do arquivo (as duas ficam em abas)." }), P_.btn("Abrir a outra versão…", "open", pickAndOpen, "primary full")]) : null,
      !few ? P_.sec("Versão nova", [sel(Cmp.newId, (v) => { Cmp.newId = v; }),
        !Cmp.all && nw ? P_.num((Cmp.newPage || 0) + 1, { min: 1, max: nw.pages.length, label: "Folha da nova", unit: `folha (de ${nw.pages.length})`, onChange: (v) => { Cmp.newPage = v - 1; Cmp.pick.new = 0; renderPanel(); } }) : null,
        el("div", { class: "row" }, [el("span", { class: "unit", text: "Escala" }), cmpScaleSel("new", renderPanel)])]) : null,
      !few ? P_.sec("Versão antiga", [sel(Cmp.oldId, (v) => { Cmp.oldId = v; }),
        !Cmp.all && od ? P_.num((Cmp.oldPage || 0) + 1, { min: 1, max: od.pages.length, label: "Folha da antiga", unit: `folha (de ${od.pages.length})`, onChange: (v) => { Cmp.oldPage = v - 1; Cmp.pick.old = 0; renderPanel(); } }) : null,
        el("div", { class: "row" }, [el("span", { class: "unit", text: "Escala" }), cmpScaleSel("old", renderPanel)])]) : null,
      !few && Math.abs(cmpScaleRatio() - 1) > 0.001 ? P_.sec(null, [el("p", { class: "hint", html: `Escalas diferentes: a antiga (1:${cmpScale("old")}) vai ser <b>${cmpScaleRatio() > 1 ? "aumentada" : "diminuída"} ${fmt2(cmpScaleRatio())}×</b> para ficar do tamanho da nova (1:${cmpScale("new")}).` })]) : null,
      !few ? P_.sec(null, [
        P_.check("Comparar todas as folhas (1 com 1, 2 com 2…)", Cmp.all, (v) => { Cmp.all = v; renderPanel(); }),
        P_.check("Alinhar sozinho se uma versão vier deslocada", Cmp.align, (v) => { Cmp.align = v; prefs.set("cmpAlign", v); }),
        P_.btn("Comparar", "compare", cmpRun, "primary full", { disabled: Cmp.oldId == null || Cmp.oldId === Cmp.newId }),
        P_.btn("Alinhar à mão e comparar…", "compare", cmpAligner, "full", { disabled: Cmp.oldId == null || Cmp.oldId === Cmp.newId, title: "Mova a versão antiga sobre a nova até achar um ponto em comum" }),
        cmpManual() ? el("p", { class: "hint", html: `Usando o alinhamento feito à mão (tamanho da antiga ${fmt2(100 / tScale(cmpManual()))}%, giro ${fmt2(tAngle(cmpManual()))}°). <a href="#" data-cmp-clear>Voltar ao automático</a>` }) : null,
        P_.hint("Funciona melhor com PDFs exportados do mesmo projeto (mesmo tamanho de folha). Marcações feitas no editor não entram na comparação."),
      ]) : null,
    ];
  },
  hover(e, at) { setCursor(""); },
  down(e, at) { return startPan(e); },
};
document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("[data-cmp-clear]"); if (a) { e.preventDefault(); Cmp.useManual = false; renderPanel(); } });
bus.on("doc:open", () => { if (Tool === Tools.compare) { Tools.compare.enter(); renderPanel(); } });
bus.on("doc:close", () => { if (Tool === Tools.compare) { Tools.compare.enter(); renderPanel(); } });
