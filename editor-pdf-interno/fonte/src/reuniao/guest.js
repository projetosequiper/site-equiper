/*
 * Reunião — página do convidado. Abre pelo link que o apresentador manda (…/reuniao/?s=<código>): mostra a folha que ele
 * está mostrando, acompanha o zoom e a posição dele, e deixa riscar e apontar. Leve de propósito: sem o motor de PDF.
 * O núcleo comum (canal, traços) está em src/meet.js, colado nesta mesma página pela montagem.
 */
(() => {
  "use strict";
  const CFG = /*__CFG__*/{};
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const q = new URLSearchParams(location.search), code = q.get("s") || "";
  const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { /* sem armazenamento: segue */ } return null; };

  /** De onde vem o serviço: o desta versão do programa; nos testes, o canal local ou um servidor na própria máquina. */
  function chanCfg() {
    if (q.get("canal") === "local") return { kind: "local" };
    const over = q.get("db");
    if (over && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(over)) return { kind: "firebase", url: over };
    return CFG.db ? { kind: "firebase", url: CFG.db } : null;
  }

  const G = {
    chan: null, room: MEET.room(), uid: "", name: "", color: "", joined: false, ended: false, got: false,
    tool: "pen", follow: true, fit: null, view: null, imgFor: -1, detFor: "",
    local: {}, order: [], cur: null, n: 0, flushT: 0,
    ptrSeen: {}, ptrSent: 0, ptrOff: 0, myPtr: null, hbAt: 0, hbVal: null, raf: 0, timers: [],
  };
  if (q.has("teste")) window.__guest = G;

  const stage = $("gStage"), sheet = $("gSheet"), ov = $("gOv");

  // ------------------------------------------------------------------ começo

  function start() {
    const cfg = chanCfg();
    if (!MEET.isCode(code) || !cfg) { finish("Link incompleto", "Peça ao apresentador para mandar o link de novo."); return; }
    G.uid = store("eqp.meet.uid." + code) || MEET.code(10);
    store("eqp.meet.uid." + code, G.uid);
    G.chan = MEET.channel(Object.assign({ code, onError: (kind) => { if (kind === "denied" && G.got) finish(); } }, cfg));
    G.room.on(onData);
    G.room.attach(G.chan, "/", "");
    try { $("gName").value = localStorage.getItem("eqp.meet.name") || ""; } catch (e) { /* idem */ }
    $("gForm").addEventListener("submit", (e) => { e.preventDefault(); join($("gName").value); });
    $("gPen").addEventListener("click", () => setTool("pen"));
    $("gPtr").addEventListener("click", () => setTool("ptr"));
    $("gUndo").addEventListener("click", undo);
    $("gFollow").addEventListener("click", () => { G.follow = !G.follow; ui(); layout(); });
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("pointerleave", () => { if (G.tool === "ptr") ptrClearSoon(400); });
    stage.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("resize", () => { layout(true); ui(); });
    window.addEventListener("pagehide", () => { if (G.joined && !G.ended && G.cur) flush(true); });
    G.timers = [setInterval(beat, 10000), setInterval(tick, 1000)];
    state("connecting");
  }

  function join(name) {
    name = MEET.cleanName(name);
    if (!name || G.ended) return;
    try { localStorage.setItem("eqp.meet.name", name); } catch (e) { /* idem */ }
    const users = G.room.get("/users") || {};
    G.name = name;
    G.color = MEET.colorFor(Object.keys(users).filter((id) => id !== G.uid && users[id] && !users[id].out).map((id) => users[id].color));
    G.joined = true;
    G.chan.put("/users/" + G.uid, { name, color: G.color, t: Date.now() });
    $("gJoin").hidden = true;
    ui(); layout(true);
  }

  // ------------------------------------------------------------------ dados que chegam

  function onData(path, ev) {
    if (G.ended) return;
    if (ev && ev.type === "state") {
      if (ev.state === "denied") { finish(); return; }
      state(ev.state === "open" ? (G.got ? "live" : "connecting") : "retry");
      return;
    }
    const meta = G.room.get("/meta");
    if (path === "/" || path === "") {
      // primeira leitura (ou a sessão inteira mudou)
      if (!meta || typeof meta !== "object") { finish(G.got ? null : "Esta reunião não existe mais", G.got ? null : "Ela já foi encerrada, ou o link está incompleto."); return; }
      G.got = true;
      const me = G.room.get("/users/" + G.uid);
      if (me && me.out) { finish("Você saiu da reunião", "O apresentador encerrou a sua participação."); return; }
      if (!G.joined && me && me.name) { G.name = MEET.cleanName(me.name); G.color = MEET.isColor(me.color) ? me.color : MEET.colorFor([]); G.joined = true; }
      $("gJoin").hidden = G.joined;
      if (!G.joined) setTimeout(() => $("gName").focus(), 80);
      G.hbAt = performance.now(); G.hbVal = meta.hb;
    }
    if (!meta || typeof meta !== "object" || meta.end) { if (G.got) finish(); return; }
    if (meta.hb !== G.hbVal) { G.hbVal = meta.hb; G.hbAt = performance.now(); }
    const me = G.room.get("/users/" + G.uid);
    if (G.joined && me && me.out) { finish("Você saiu da reunião", "O apresentador encerrou a sua participação."); return; }
    if (path.startsWith("/users")) {
      const ks = path.split("/").filter(Boolean);
      if (ks.length >= 2 && (ks[2] === "ptr" || (ks.length === 2 && ev.data && typeof ev.data === "object" && "ptr" in ev.data))) G.ptrSeen[ks[1]] = performance.now();
    }
    if (path === "/strokes" && ev.data == null) { G.local = {}; G.order = []; G.cur = null; }
    head(meta);
    if (path === "/" || path === "" || path.startsWith("/view") || path.startsWith("/img") || path.startsWith("/det")) layout(path === "/" || path === "");
    ui();
    paintSoon();
    state("live");
  }

  function head(meta) {
    const title = MEET.cleanName(String(meta.title || "").replace(/\.pdf$/i, "")) || "Reunião", host = MEET.cleanName(meta.host);
    $("gFile").textContent = title;
    $("gHost").textContent = (host ? "com " + host + " · " : "") + (MEET.cleanName(meta.brand) || CFG.product || "");
    $("gJoinTitle").textContent = title;
    $("gJoinText").textContent = (host || "O apresentador") + " convidou você a desenhar na folha que está mostrando.";
    document.title = "Reunião · " + title;
  }

  // ------------------------------------------------------------------ a folha na tela

  function curView() {
    const v = G.room.get("/view");
    if (!v || typeof v !== "object" || v.pause || !(+v.w > 0) || !(+v.h > 0)) return null;
    return { p: v.p | 0, w: +v.w, h: +v.h, r: MEET.cleanRect(v.r, +v.w, +v.h), n: v.n | 0 };
  }
  function hint(text) { const h = $("gHint"); h.hidden = !text; if (text) h.textContent = text; }
  /** Posição e tamanho da folha na tela: a parte que o apresentador vê (seguindo) ou a folha inteira. */
  function layout(snap) {
    const v = G.view = curView(), raw = G.room.get("/view");
    if (!v) { sheet.hidden = true; hint(G.got ? (raw && raw.pause ? "O apresentador está em outro arquivo. A folha volta quando ele voltar." : "Esperando o apresentador mostrar uma folha…") : ""); return; }
    const img = G.room.get("/img"), el = $("gImg"), key = v.p + ":" + (img ? img.rev : "-");
    if (!img || typeof img.d !== "string" || (img.p | 0) !== v.p) { sheet.hidden = true; hint("Carregando a folha " + (v.p + 1) + (v.n ? " de " + v.n : "") + "…"); return; }
    if (G.imgFor !== key) { G.imgFor = key; el.src = /^data:image\/(webp|jpeg|png);base64,/.test(img.d) ? img.d : ""; snap = true; }
    hint("");
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const f = G.fit = MEET.fitRect(G.follow ? v.r : [0, 0, v.w, v.h], sw, sh, 10);
    sheet.classList.toggle("snap", !!snap || sheet.hidden);
    sheet.hidden = false;
    sheet.style.left = f.ox + "px"; sheet.style.top = f.oy + "px"; sheet.style.width = v.w * f.s + "px"; sheet.style.height = v.h * f.s + "px";
    ov.setAttribute("viewBox", `0 0 ${v.w} ${v.h}`);
    // detalhe (mais nítido) da parte que o apresentador ampliou
    const det = G.room.get("/det"), de = $("gDet");
    const ok = det && typeof det.d === "string" && (det.p | 0) === v.p && det.rev === img.rev && !!MEET.toArr(det.r) && /^data:image\/(webp|jpeg|png);base64,/.test(det.d);
    if (ok) {
      const r = MEET.cleanRect(det.r, v.w, v.h), dk = v.p + ":" + det.rev + ":" + r.join(",");
      if (G.detFor !== dk) { G.detFor = dk; de.src = det.d; }
      de.style.left = r[0] / v.w * 100 + "%"; de.style.top = r[1] / v.h * 100 + "%"; de.style.width = (r[2] - r[0]) / v.w * 100 + "%"; de.style.height = (r[3] - r[1]) / v.h * 100 + "%";
    }
    de.hidden = !ok;
    paintSoon();
  }
  function paintSoon() { if (!G.raf) G.raf = requestAnimationFrame(() => { G.raf = 0; paint(); }); }
  /** Riscos e apontadores da folha atual. */
  function paint() {
    const v = G.view;
    if (!v || !G.fit) { ov.innerHTML = ""; return; }
    const S = G.fit.s, now = performance.now(), users = G.room.get("/users") || {};
    let html = "";
    const seen = new Set();
    for (const s of MEET.strokesOf(G.room.tree, v.p)) {
      seen.add(s.id);
      const mine = G.local[s.id];
      if (mine && !mine.done) continue;                    // o meu, ainda indo: vale o que está aqui
      if (mine) delete G.local[s.id];
      html += `<path d="${MEET.pathD(s.pts)}" stroke="${s.c}" stroke-width="${s.w}"/>`;
    }
    for (const id of Object.keys(G.local)) { const s = G.local[id]; if (s.page === v.p) html += `<path d="${MEET.pathD(s.pts)}" stroke="${s.c}" stroke-width="${s.w}"/>`; }
    const dot = (x, y, color, name) => {
      const r = 6 / S;
      return `<circle cx="${x}" cy="${y}" r="${r * 1.9}" fill="${color}" opacity=".22"/><circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="#fff" stroke-width="${1.5 / S}"/>`
        + (name ? `<text x="${x + r * 1.7}" y="${y - r * 1.2}" font-size="${12.5 / S}" stroke-width="${3 / S}" fill="${color}">${esc(name)}</text>` : "");
    };
    for (const id of Object.keys(users)) {
      const u = users[id];
      if (id === G.uid || !u || u.out || now - (G.ptrSeen[id] || 0) > 3500) continue;
      const p = MEET.decPtr(u.ptr);
      if (p && p.p === v.p) html += dot(p.x, p.y, MEET.isColor(u.color) ? u.color : "#1f6fd6", MEET.cleanName(u.name));
    }
    if (G.myPtr && G.myPtr.p === v.p) html += dot(G.myPtr.x, G.myPtr.y, G.color, "");
    ov.innerHTML = html;
  }

  // ------------------------------------------------------------------ riscar e apontar

  const canDraw = () => G.joined && !G.ended && !!G.view && !!G.fit && !sheet.hidden;
  const drawOn = () => { const m = G.room.get("/meta"); return !m || m.draw !== false; };
  function pt(e) {
    const r = sheet.getBoundingClientRect(), v = G.view;
    return [clamp((e.clientX - r.left) / r.width * v.w, 0, v.w), clamp((e.clientY - r.top) / r.height * v.h, 0, v.h)];
  }
  function down(e) {
    if (!canDraw() || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    if (G.tool === "ptr") { ptrSend(e, true); return; }
    if (!drawOn() || G.cur) return;
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* segue */ }
    const p = pt(e), id = G.uid + "_" + Date.now().toString(36) + (G.n++).toString(36);
    const s = G.cur = { id, page: G.view.p, pts: [p], sent: 0, chunks: 0, w: Math.round(clamp(3 / G.fit.s, MEET.LIMITS.wMin, 40) * 100) / 100, c: G.color, done: false, pid: e.pointerId, lastPx: [e.clientX, e.clientY] };
    G.local[id] = s; G.order.push(id);
    G.flushT = setInterval(() => flush(false), 90);
    paintSoon();
  }
  function move(e) {
    if (G.tool === "ptr") { if (canDraw() && (e.pointerType === "mouse" || e.buttons)) ptrSend(e); return; }
    const s = G.cur;
    if (!s || e.pointerId !== s.pid) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const c of list.length ? list : [e]) {
      if (Math.hypot(c.clientX - s.lastPx[0], c.clientY - s.lastPx[1]) < 1.2 || s.pts.length >= MEET.LIMITS.pts) continue;
      s.lastPx = [c.clientX, c.clientY];
      s.pts.push(pt(c));
    }
    paintSoon();
  }
  function up(e) {
    if (G.tool === "ptr") { ptrClearSoon(1500); return; }
    const s = G.cur;
    if (!s || (e && e.pointerId !== s.pid)) return;
    flush(true);
  }
  /** Manda os pontos novos do risco em andamento; no fim, marca como terminado. */
  function flush(final) {
    const s = G.cur;
    if (!s) return;
    const fresh = s.pts.slice(s.sent), base = "/strokes/p" + s.page + "/" + s.id;
    let last = null;
    if (fresh.length) {
      const text = MEET.encPts(fresh), key = MEET.chunkKey(s.chunks++);
      s.sent = s.pts.length;
      last = s.chunks === 1 ? G.chan.put(base, { u: G.uid, n: G.name, c: s.c, w: s.w, k: { [key]: text } }) : G.chan.put(base + "/k/" + key, text);
    }
    if (!final) return;
    clearInterval(G.flushT);
    G.cur = null;
    Promise.resolve(last).then(() => G.chan.patch(base, { e: 1 })).then(() => { s.done = true; paintSoon(); });
  }
  function undo() {
    if (!canDraw()) return;
    if (G.cur) flush(true);
    let id = G.order.pop(), page = id && G.local[id] ? G.local[id].page : null;
    if (!id || page == null) {
      // depois de recarregar a página: o meu risco mais novo que está no serviço
      const mine = [];
      for (const p of MEET.strokePages(G.room.tree)) for (const s of MEET.strokesOf(G.room.tree, p)) if (s.u === G.uid) mine.push({ id: s.id, page: p });
      const pick = id ? mine.find((m) => m.id === id) : mine.sort((a, b) => (a.id < b.id ? -1 : 1)).pop();
      if (!pick) return;
      id = pick.id; page = pick.page;
    }
    delete G.local[id];
    G.chan.del("/strokes/p" + page + "/" + id);
    G.room.tree = MEET.treeSet(G.room.tree, "/strokes/p" + page + "/" + id, null);
    paintSoon();
  }
  function ptrSend(e, force) {
    const p = pt(e), now = performance.now();
    G.myPtr = { p: G.view.p, x: p[0], y: p[1] };
    clearTimeout(G.ptrOff);
    G.ptrOff = setTimeout(ptrClear, 3000);
    paintSoon();
    if (!force && now - G.ptrSent < 90) return;
    G.ptrSent = now;
    G.chan.patch("/users/" + G.uid, { ptr: MEET.encPtr(G.view.p, p[0], p[1]) });
  }
  function ptrClearSoon(ms) { clearTimeout(G.ptrOff); G.ptrOff = setTimeout(ptrClear, ms); }
  function ptrClear() { if (!G.myPtr) return; G.myPtr = null; if (G.joined && !G.ended) G.chan.patch("/users/" + G.uid, { ptr: null }); paintSoon(); }
  function setTool(t) { if (G.cur) flush(true); if (t !== "ptr") ptrClear(); G.tool = t; ui(); }

  // ------------------------------------------------------------------ barra, estado e fim

  function ui() {
    const on = drawOn();
    $("gBar").hidden = !G.joined || G.ended;
    if (!on && G.tool === "pen") G.tool = "ptr";
    $("gPen").disabled = !on;
    $("gPen").title = on ? "Riscar na folha" : "O apresentador travou o desenho";
    $("gPen").setAttribute("aria-pressed", String(G.tool === "pen"));
    $("gPtr").setAttribute("aria-pressed", String(G.tool === "ptr"));
    $("gUndo").disabled = !on;
    $("gFollow").setAttribute("aria-pressed", String(G.follow));
    $("gFollow").querySelector("span").textContent = G.follow ? (window.innerWidth < 560 ? "Seguindo" : "Seguindo o apresentador") : "Folha inteira";
    stage.classList.toggle("pen", G.tool === "pen" && on);
    stage.classList.toggle("ptr", G.tool === "ptr");
    const me = $("gMe");
    if (me.dataset.k !== G.name + G.color) { me.dataset.k = G.name + G.color; me.innerHTML = G.joined ? `<i style="background:${G.color}"></i>${esc(G.name)}` : ""; }
  }
  const STATE = { connecting: ["wait", "conectando"], live: ["live", "ao vivo"], retry: ["wait", "reconectando"], host: ["wait", "apresentador sem conexão"], off: ["off", "encerrada"] };
  function state(k) {
    if (G.ended) k = "off";
    else if (k === "live" && G.got && performance.now() - G.hbAt > 40000) k = "host";
    const s = STATE[k] || STATE.connecting, n = $("gState");
    n.dataset.s = s[0]; n.textContent = s[1];
  }
  function beat() { if (G.joined && !G.ended) G.chan.patch("/users/" + G.uid, { t: Date.now() }); }
  function tick() {
    if (G.ended || !G.got) return;
    if ($("gState").dataset.s !== "wait" || performance.now() - G.hbAt > 40000) state("live");
    paintSoon();          // some o apontador de quem parou
  }
  /** Fim para este convidado: a reunião acabou, ele foi tirado, ou o link não vale. */
  function finish(title, text) {
    if (G.ended) return;
    G.ended = true;
    for (const t of G.timers) clearInterval(t);
    clearInterval(G.flushT);
    if (G.chan) G.chan.close();
    sheet.hidden = true; hint("");
    $("gBar").hidden = true; $("gJoin").hidden = true;
    $("gEndTitle").textContent = title || "A reunião foi encerrada";
    $("gEndText").textContent = text || "Obrigado por participar.";
    if (CFG.promo && !title) { $("gPromoLink").href = CFG.promo; $("gPromoName").textContent = CFG.promoName || CFG.product || "editor"; $("gPromo").hidden = false; }
    $("gEnd").hidden = false;
    state("off");
  }

  start();
})();
