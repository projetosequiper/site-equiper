/*
 * Reunião — página do convidado. Abre pelo link que o apresentador manda (…/reuniao/?s=<código>): mostra a folha que ele
 * está mostrando, acompanha o zoom e a posição dele (ou deixa o convidado andar pela folha por conta própria), e deixa
 * riscar, desenhar formas, apontar e apagar os próprios riscos. Leve de propósito: sem o motor de PDF.
 * O núcleo comum (canal, traços) está em src/meet.js, colado nesta mesma página pela montagem.
 */
(() => {
  "use strict";
  const CFG = /*__CFG__*/{};
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const q = new URLSearchParams(location.search), code = q.get("s") || "";
  // Idioma da página: o do navegador do convidado (ou ?lang=xx no link). O texto do código é o português; os outros vêm do dicionário.
  const GI18N = /*__GI18N__*/{};
  const LANG = (() => {
    const ok = ["pt", "es", "it", "fr", "de", "en"], want = (q.get("lang") || "").toLowerCase();
    if (ok.includes(want)) return want;
    const ls = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "pt"];
    for (const l of ls) { const c = String(l).slice(0, 2).toLowerCase(); if (ok.includes(c)) return c; }
    return "en";
  })();
  const DIC = LANG === "pt" ? null : GI18N[LANG] || null;
  /** Texto no idioma da página, com as partes {0}, {1}… preenchidas. */
  const L = (text, ...a) => ((DIC && DIC[text]) || text).replace(/\{(\d)\}/g, (m, n) => (a[+n] == null ? m : String(a[+n])));
  /** Traduz o que já veio escrito na página (textos e dicas dos botões). */
  function pageLang() {
    document.documentElement.lang = { pt: "pt-BR", es: "es", it: "it", fr: "fr", de: "de", en: "en" }[LANG];
    if (!DIC) return;
    document.title = document.title.replace(/^Reunião/, L("Reunião"));
    const one = (v) => { const k = v.replace(/\s+/g, " ").trim(); return k && DIC[k] ? v.replace(v.trim(), DIC[k]) : v; };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const p = n.parentElement; if (p && (p.tagName === "SCRIPT" || p.tagName === "STYLE")) continue; const o = one(n.data); if (o !== n.data) n.data = o; }
    for (const e of document.body.querySelectorAll("[title],[aria-label],[alt],[placeholder]")) for (const a of ["title", "aria-label", "alt", "placeholder"]) { const v = e.getAttribute(a); if (v) { const o = one(v); if (o !== v) e.setAttribute(a, o); } }
  }
  pageLang();
  const ROOM = q.get("sala") === "1";                 // link fixo ("minha sala"): pode abrir antes de a reunião começar
  const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { /* sem armazenamento: segue */ } return null; };
  const SIZES = { f: 1.5, m: 3, g: 7 };               // espessura do traço, em pixels na tela de quem risca
  const DRAWS = { pen: 1, tmp: 1, shape: 1, erase: 1 };   // ferramentas que o apresentador pode travar

  /** De onde vem o serviço: o desta versão do programa; nos testes, o canal local ou um servidor na própria máquina. */
  function chanCfg() {
    if (q.get("canal") === "local") return { kind: "local" };
    const over = q.get("db");
    if (over && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(over)) return { kind: "firebase", url: over };
    return CFG.db ? { kind: "firebase", url: CFG.db } : null;
  }

  const G = {
    chan: null, room: MEET.room(), uid: "", name: "", color: "", savedColor: "", joined: false, ended: false, got: false,
    tool: "move", size: "m", shape: "l", follow: true, cam: null, camPage: -1, fit: null, view: null, imgFor: -1, detFor: "",
    local: {}, order: [], cur: null, n: 0, flushT: 0, fade: {}, fadeT: 0, tags: {}, tagT: 0,
    touch: new Map(), gest: null, drag: null, skip: false, erasing: null,
    ptrSeen: {}, ptrSent: 0, ptrOff: 0, myPtr: null, hbAt: 0, hbVal: null, raf: 0, timers: [],
  };
  if (q.has("teste")) window.__guest = G;

  const stage = $("gStage"), sheet = $("gSheet"), ov = $("gOv");

  // ------------------------------------------------------------------ quem sou eu nesta reunião

  // Guardado no navegador, por reunião: quem sai e volta (fecha a aba, abre o link de novo) continua sendo a mesma pessoa,
  // com a mesma cor. Antes ficava só na aba, e ao voltar o convidado ganhava outra cor.
  const ID_KEY = "eqp.meet.id." + code;
  function idLoad() {
    try {
      const now = Date.now();
      for (let i = localStorage.length - 1; i >= 0; i--) {          // limpa as de reuniões antigas (30 dias)
        const k = localStorage.key(i);
        if (!k || k.indexOf("eqp.meet.id.") !== 0 || k === ID_KEY) continue;
        let o = null; try { o = JSON.parse(localStorage.getItem(k)); } catch (e) { /* lixo: sai */ }
        if (!o || !(now - (+o.t || 0) < 30 * 864e5)) localStorage.removeItem(k);
      }
      const o = JSON.parse(localStorage.getItem(ID_KEY) || "null");
      if (o && typeof o.uid === "string" && /^[a-z0-9]{6,20}$/.test(o.uid)) return o;
    } catch (e) { /* sem armazenamento: segue */ }
    return null;
  }
  function idSave() { try { localStorage.setItem(ID_KEY, JSON.stringify({ uid: G.uid, color: G.color, name: G.name, t: Date.now() })); } catch (e) { /* idem */ } }

  // ------------------------------------------------------------------ começo

  function start() {
    const cfg = chanCfg();
    if (!MEET.isCode(code) || !cfg) { finish(L("Link incompleto"), L("Peça ao apresentador para mandar o link de novo.")); return; }
    const id = idLoad();
    G.uid = (id && id.uid) || store("eqp.meet.uid." + code) || MEET.code(10);
    G.savedColor = id && MEET.isColor(id.color) ? id.color.toLowerCase() : "";
    store("eqp.meet.uid." + code, G.uid);
    G.chan = MEET.channel(Object.assign({ code, onError: (kind) => { if (kind === "denied" && G.got) finish(); } }, cfg));
    G.room.on(onData);
    G.room.attach(G.chan, "/", "");
    try { $("gName").value = localStorage.getItem("eqp.meet.name") || ""; } catch (e) { /* idem */ }
    $("gForm").addEventListener("submit", (e) => { e.preventDefault(); join($("gName").value); });
    for (const b of document.querySelectorAll("[data-tool]")) b.addEventListener("click", () => setTool(b.dataset.tool));
    for (const b of document.querySelectorAll("[data-size]")) b.addEventListener("click", () => { G.size = b.dataset.size; ui(); });
    for (const b of document.querySelectorAll("[data-shape]")) b.addEventListener("click", () => { G.shape = b.dataset.shape; ui(); });
    $("gUndo").addEventListener("click", undo);
    $("gFollow").addEventListener("click", () => { if (G.follow) free(); else G.follow = true; ui(); layout(); });
    $("gZin").addEventListener("click", () => zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, 1.4));
    $("gZout").addEventListener("click", () => zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, 1 / 1.4));
    $("gFit").addEventListener("click", () => { if (!G.view) return; free(); G.cam = fitAll(); layout(true); });
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("pointerleave", () => { if (G.tool === "ptr") ptrClearSoon(400); });
    stage.addEventListener("wheel", wheel, { passive: false });
    stage.addEventListener("contextmenu", (e) => e.preventDefault());
    stage.addEventListener("auxclick", (e) => e.preventDefault());
    window.addEventListener("resize", () => { layout(true); ui(); });
    window.addEventListener("pagehide", () => { if (G.joined && !G.ended && G.cur) flush(true); });
    G.timers = [setInterval(beat, 10000), setInterval(tick, 1000)];
    state("connecting");
  }

  function join(name) {
    name = MEET.cleanName(name);
    if (!name || G.ended || !G.got) return;
    try { localStorage.setItem("eqp.meet.name", name); } catch (e) { /* idem */ }
    const users = G.room.get("/users") || {};
    const used = Object.keys(users).filter((id) => id !== G.uid && users[id] && !users[id].out).map((id) => String(users[id].color).toLowerCase());
    G.name = name;
    // a cor que este convidado já tinha nesta reunião, se ninguém pegou enquanto ele esteve fora
    G.color = G.savedColor && used.indexOf(G.savedColor) < 0 ? G.savedColor : MEET.colorFor(used);
    G.joined = true;
    idSave();
    G.chan.patch("/users/" + G.uid, { name, color: G.color, t: Date.now() });
    $("gJoin").hidden = true;
    ui(); layout(true);
  }

  // ------------------------------------------------------------------ dados que chegam

  function onData(path, ev) {
    if (G.ended) return;
    if (ev && ev.type === "state") {
      if (ev.state === "denied") { finish(); return; }
      state(ev.state === "open" ? (G.got ? "live" : ROOM ? "waiting" : "connecting") : "retry");
      return;
    }
    const meta = G.room.get("/meta"), root = path === "/" || path === "";
    if (!G.got) {
      if (!meta || typeof meta !== "object" || meta.end) {
        if (ROOM) { state("waiting"); hint(L("A reunião ainda não começou. Deixe esta página aberta: ela entra sozinha quando o apresentador abrir a sala.")); return; }
        if (root) finish(L("Esta reunião não existe mais"), L("Ela já foi encerrada, ou o link está incompleto."));
        return;
      }
      // primeira leitura da sessão
      G.got = true;
      hint("");
      const me = G.room.get("/users/" + G.uid);
      if (me && me.out) { finish(L("Você saiu da reunião"), L("O apresentador encerrou a sua participação.")); return; }
      if (me && me.name) { G.name = MEET.cleanName(me.name); G.color = MEET.isColor(me.color) ? me.color : (G.savedColor || MEET.colorFor([])); G.joined = true; idSave(); }
      $("gJoin").hidden = G.joined;
      if (!G.joined) setTimeout(() => $("gName").focus(), 80);
      G.hbAt = performance.now(); G.hbVal = meta.hb;
    }
    if (!meta || typeof meta !== "object" || meta.end) { finish(); return; }
    if (meta.hb !== G.hbVal) { G.hbVal = meta.hb; G.hbAt = performance.now(); }
    const me = G.room.get("/users/" + G.uid);
    if (G.joined && me && me.out) { finish(L("Você saiu da reunião"), L("O apresentador encerrou a sua participação.")); return; }
    // o apresentador corrigiu o meu nome: passo a usar o novo (só nesta reunião; o nome que eu digito ao entrar continua o meu)
    if (G.joined && me && MEET.cleanName(me.name) && MEET.cleanName(me.name) !== G.name) { G.name = MEET.cleanName(me.name); idSave(); }
    if (path.startsWith("/users")) {
      const ks = path.split("/").filter(Boolean);
      if (ks.length >= 2 && (ks[2] === "ptr" || (ks.length === 2 && ev.data && typeof ev.data === "object" && "ptr" in ev.data))) G.ptrSeen[ks[1]] = performance.now();
    }
    if (path === "/strokes" && ev.data == null) { G.local = {}; G.order = []; G.cur = null; clearInterval(G.flushT); }
    tagNew(path, ev);
    head(meta);
    if (root || path.startsWith("/view") || path.startsWith("/img") || path.startsWith("/det")) layout(root);
    ui();
    paintSoon();
    state("live");
  }

  function head(meta) {
    const title = MEET.cleanName(String(meta.title || "").replace(/\.pdf$/i, "")) || L("Reunião"), host = MEET.cleanName(meta.host);
    $("gFile").textContent = title;
    $("gHost").textContent = (host ? L("com {0}", host) + " · " : "") + (MEET.cleanName(meta.brand) || CFG.product || "");
    $("gJoinTitle").textContent = title;
    $("gJoinText").textContent = (host ? L("{0} convidou você a desenhar na folha que está mostrando.", host) : L("O apresentador convidou você a desenhar na folha que está mostrando."));
    document.title = L("Reunião") + " · " + title;
  }

  // ------------------------------------------------------------------ a folha na tela

  function curView() {
    const v = G.room.get("/view");
    if (!v || typeof v !== "object" || v.pause || !(+v.w > 0) || !(+v.h > 0)) return null;
    return { p: v.p | 0, w: +v.w, h: +v.h, r: MEET.cleanRect(v.r, +v.w, +v.h), n: v.n | 0 };
  }
  function hint(text) { const h = $("gHint"); h.hidden = !text; if (text) h.textContent = text; }
  const fitAll = () => MEET.fitRect([0, 0, G.view.w, G.view.h], stage.clientWidth, stage.clientHeight, 10);
  /** Mantém a vista livre dentro do razoável: zoom entre metade e 16 vezes a folha inteira, e a folha sempre em parte na tela. */
  function camClamp(c) {
    const v = G.view, base = fitAll().s, sw = stage.clientWidth, sh = stage.clientHeight, m = 60;
    c.s = clamp(c.s, base * 0.5, base * 16);
    c.ox = clamp(c.ox, m - v.w * c.s, sw - m);
    c.oy = clamp(c.oy, m - v.h * c.s, sh - m);
    return c;
  }
  /** Passa a andar pela folha por conta própria, a partir de onde está (deixa de seguir o apresentador). */
  function free() {
    if (!G.follow || !G.view) return;
    G.cam = G.fit ? { s: G.fit.s, ox: G.fit.ox, oy: G.fit.oy } : fitAll();
    G.camPage = G.view.p;
    G.follow = false;
    ui();
  }
  function zoomAt(px, py, k) {
    if (!ready()) return;
    free();
    const c = G.cam, base = fitAll().s, s2 = clamp(c.s * k, base * 0.5, base * 16), r = s2 / c.s;
    G.cam = camClamp({ s: s2, ox: px - (px - c.ox) * r, oy: py - (py - c.oy) * r });
    layout(true);
  }
  function panBy(dx, dy) {
    if (!ready()) return;
    free();
    G.cam = camClamp({ s: G.cam.s, ox: G.cam.ox + dx, oy: G.cam.oy + dy });
    layout(true);
  }
  /** Rodinha: anda na vertical; com Shift, na horizontal; com Ctrl (ou o gesto de pinça do touchpad), dá zoom no ponto do mouse. */
  function wheel(e) {
    if (!ready()) return;
    e.preventDefault();
    const u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? stage.clientHeight : 1;
    const r = stage.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) { zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-clamp(e.deltaY * u, -240, 240) * 0.0022)); return; }
    let dx = e.deltaX * u, dy = e.deltaY * u;
    if (e.shiftKey && Math.abs(dx) < 0.5) { dx = dy; dy = 0; }      // Shift + rodinha: de lado (alguns navegadores já trocam sozinhos)
    panBy(-dx, -dy);
  }
  /** Posição e tamanho da folha na tela: a parte que o apresentador vê (seguindo) ou onde o convidado deixou. */
  function layout(snap) {
    const v = G.view = curView(), raw = G.room.get("/view");
    if (!v) { sheet.hidden = true; hint(G.got ? (raw && raw.pause ? L("O apresentador está em outro arquivo. A folha volta quando ele voltar.") : L("Esperando o apresentador mostrar uma folha…")) : $("gHint").textContent); ui(); return; }
    const img = G.room.get("/img"), el = $("gImg"), key = v.p + ":" + (img ? img.rev : "-");
    if (!img || typeof img.d !== "string" || (img.p | 0) !== v.p) { sheet.hidden = true; hint(v.n ? L("Carregando a folha {0} de {1}…", v.p + 1, v.n) : L("Carregando a folha {0}…", v.p + 1)); ui(); return; }
    if (G.imgFor !== key) { G.imgFor = key; el.src = /^data:image\/(webp|jpeg|png);base64,/.test(img.d) ? img.d : ""; snap = true; }
    hint("");
    const sw = stage.clientWidth, sh = stage.clientHeight;
    let f;
    if (G.follow) f = MEET.fitRect(v.r, sw, sh, 10);
    else {
      if (!G.cam || G.camPage !== v.p) { G.cam = fitAll(); G.camPage = v.p; }     // o apresentador mudou de folha: começa pela folha inteira
      f = G.cam = camClamp(G.cam);
      snap = true;
    }
    G.fit = f;
    const was = sheet.hidden;
    sheet.classList.toggle("snap", !!snap || was);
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
    if (was) ui();
    paintSoon();
  }
  /** Alguém terminou um risco: o nome dele aparece ao lado do ponto em que parou, por 2 segundos (o meu próprio, não). */
  function tagNew(path, ev) {
    const hit = MEET.endedBy(path, ev);
    if (!hit) return;
    const s = MEET.strokeFrom(hit.id, G.room.get("/strokes/p" + hit.page + "/" + hit.id));
    if (!s || s.u === G.uid || !s.n) return;
    const end = s.pts[s.pts.length - 1];
    G.tags[s.id] = { page: hit.page, x: end[0], y: end[1], name: s.n, color: s.c, t: performance.now() };
  }
  let tagCtx = null;
  function textPx(text) {
    if (!tagCtx) { tagCtx = document.createElement("canvas").getContext("2d"); tagCtx.font = "700 12.5px " + getComputedStyle(document.body).fontFamily; }
    return tagCtx.measureText(text).width;
  }
  function paintSoon() { if (!G.raf) G.raf = requestAnimationFrame(() => { G.raf = 0; paint(); }); }
  /** Riscos e apontadores da folha atual. */
  function paint() {
    const v = G.view;
    if (!v || !G.fit) { ov.innerHTML = ""; return; }
    const S = G.fit.s, now = performance.now(), users = G.room.get("/users") || {}, F = MEET.FADE;
    let html = "", fading = false;
    /** Um risco; `live` = ainda sendo feito. A caneta que some fica inteira um tempo depois de terminada e vai sumindo. */
    const one = (s, live) => {
      let op = 1;
      if (s.x && !live) {
        const age = now - (G.fade[s.id] || (G.fade[s.id] = now));
        if (age >= F.hold + F.fade) return "";
        if (age > F.hold) op = 1 - (age - F.hold) / F.fade;
        fading = true;
      }
      return `<path d="${MEET.pathD(MEET.drawPts(s))}" stroke="${s.c}" stroke-width="${s.w}"${op < 1 ? ` opacity="${op.toFixed(2)}"` : ""}/>`;
    };
    for (const s of MEET.strokesOf(G.room.tree, v.p)) {
      const mine = G.local[s.id];
      if (mine && !mine.done) continue;                    // o meu, ainda indo: vale o que está aqui
      if (mine) delete G.local[s.id];
      html += one(s, !s.e);
    }
    for (const id of Object.keys(G.local)) { const s = G.local[id]; if (s.page === v.p) html += one(s, !s.done); }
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
    // nome de quem acabou de riscar
    let next = 0;
    for (const id of Object.keys(G.tags)) {
      const t = G.tags[id], left = MEET.TAG_MS - (now - t.t);
      if (left <= 0) { delete G.tags[id]; continue; }
      next = next ? Math.min(next, left) : left;
      if (t.page !== v.p) continue;
      const b = MEET.tagBox(t.x, t.y, textPx(t.name), 1 / S, v.w, v.h);
      html += `<g class="tag"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="${t.color}"/><text x="${b.tx}" y="${b.ty}" font-size="${b.fs}">${esc(t.name)}</text></g>`;
    }
    ov.innerHTML = html;
    clearTimeout(G.fadeT); clearTimeout(G.tagT);
    if (fading) G.fadeT = setTimeout(paintSoon, 70);
    if (next) G.tagT = setTimeout(paintSoon, next + 20);
  }

  // ------------------------------------------------------------------ mover, riscar, apagar e apontar

  const ready = () => G.joined && !G.ended && !!G.view && !!G.fit && !sheet.hidden;
  /** O apresentador deixa desenhar? (a caixinha geral e a trava só deste convidado) */
  function drawOn() {
    const m = G.room.get("/meta"), me = G.room.get("/users/" + G.uid);
    return (!m || m.draw !== false) && !(me && me.mute);
  }
  function pt(e) {
    const r = sheet.getBoundingClientRect(), v = G.view;
    return [clamp((e.clientX - r.left) / r.width * v.w, 0, v.w), clamp((e.clientY - r.top) / r.height * v.h, 0, v.h)];
  }
  const spt = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const grab = (e) => { try { stage.setPointerCapture(e.pointerId); } catch (err) { /* segue */ } };

  function down(e) {
    if (!ready()) return;
    if (e.pointerType === "mouse" && e.button === 1) { e.preventDefault(); grab(e); G.drag = { id: e.pointerId, last: spt(e) }; stage.classList.add("grab"); return; }   // botão do meio: arrasta a folha
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    grab(e);
    if (e.pointerType !== "mouse") {
      G.touch.set(e.pointerId, spt(e));
      if (G.touch.size === 2) { abortCur(); G.drag = null; G.erasing = null; stage.classList.remove("grab"); gestStart(); return; }   // dois dedos: pinça e arrasto
      if (G.touch.size > 2 || G.skip) return;
    }
    const t = G.tool;
    if (t === "move") { G.drag = { id: e.pointerId, last: spt(e) }; stage.classList.add("grab"); return; }
    if (t === "ptr") { ptrSend(e, true); return; }
    if (!drawOn()) return;
    if (t === "erase") { G.erasing = e.pointerId; eraseAt(e); return; }
    if (!G.cur) begin(e);
  }
  function move(e) {
    if (G.touch.has(e.pointerId)) G.touch.set(e.pointerId, spt(e));
    if (G.gest) { gestMove(); return; }
    if (G.drag && e.pointerId === G.drag.id) { const p = spt(e); panBy(p[0] - G.drag.last[0], p[1] - G.drag.last[1]); G.drag.last = p; return; }
    if (G.tool === "ptr") { if (ready() && (e.pointerType === "mouse" || e.buttons)) ptrSend(e); return; }
    if (G.erasing === e.pointerId) { eraseAt(e); return; }
    const s = G.cur;
    if (!s || e.pointerId !== s.pid) return;
    if (s.t) { s.pts[1] = pt(e); s.lastPx = [e.clientX, e.clientY]; s.dirty = true; }
    else {
      const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const c of list.length ? list : [e]) {
        if (Math.hypot(c.clientX - s.lastPx[0], c.clientY - s.lastPx[1]) < 1.2 || s.pts.length >= MEET.LIMITS.pts) continue;
        s.lastPx = [c.clientX, c.clientY];
        s.pts.push(pt(c));
      }
    }
    paintSoon();
  }
  function up(e) {
    G.touch.delete(e.pointerId);
    if (G.gest) { if (G.touch.size < 2) { G.gest = null; G.skip = G.touch.size > 0; } return; }   // o dedo que sobrou não começa um risco
    if (!G.touch.size) G.skip = false;
    if (G.drag && e.pointerId === G.drag.id) { G.drag = null; stage.classList.remove("grab"); return; }
    if (G.erasing === e.pointerId) { G.erasing = null; return; }
    if (G.tool === "ptr") { ptrClearSoon(1500); return; }
    const s = G.cur;
    if (!s || e.pointerId !== s.pid) return;
    flush(true);
  }
  function gestStart() {
    const [a, b] = [...G.touch.values()];
    free();
    if (!G.cam) return;
    G.gest = { d0: Math.max(10, Math.hypot(b[0] - a[0], b[1] - a[1])), m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cam0: { s: G.cam.s, ox: G.cam.ox, oy: G.cam.oy } };
  }
  function gestMove() {
    const g = G.gest, pts = [...G.touch.values()];
    if (!g || pts.length < 2) return;
    const [a, b] = pts, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], base = fitAll().s;
    const s = clamp(g.cam0.s * Math.hypot(b[0] - a[0], b[1] - a[1]) / g.d0, base * 0.5, base * 16), r = s / g.cam0.s;
    G.cam = camClamp({ s, ox: m[0] - (g.m0[0] - g.cam0.ox) * r, oy: m[1] - (g.m0[1] - g.cam0.oy) * r });
    layout(true);
  }

  const baseOf = (s) => "/strokes/p" + s.page + "/" + s.id;
  function begin(e) {
    const shape = G.tool === "shape", p = pt(e), id = G.uid + "_" + Date.now().toString(36) + (G.n++).toString(36);
    const s = G.cur = {
      id, page: G.view.p, pts: shape ? [p, p] : [p], sent: 0, chunks: 0, c: G.color, done: false, pid: e.pointerId,
      w: Math.round(clamp((SIZES[G.size] || 3) / G.fit.s, MEET.LIMITS.wMin, 40) * 100) / 100,
      t: shape ? G.shape : "", x: G.tool === "tmp" ? 1 : 0, dirty: false, put: false, last: null, px0: [e.clientX, e.clientY], lastPx: [e.clientX, e.clientY],
    };
    G.local[id] = s;
    if (!s.x) G.order.push(id);
    G.flushT = setInterval(() => flush(false), 90);
    paintSoon();
  }
  function forget(id) { delete G.local[id]; G.order = G.order.filter((x) => x !== id); }
  /** Larga o risco em andamento sem deixar rastro (começou a pinça com dois dedos). */
  function abortCur() {
    const s = G.cur;
    if (!s) return;
    clearInterval(G.flushT);
    G.cur = null;
    forget(s.id);
    if (s.put) Promise.resolve(s.last).then(() => G.chan.del(baseOf(s)));
    paintSoon();
  }
  /** Manda o que mudou no risco em andamento; no fim, marca como terminado. */
  function flush(final) {
    const s = G.cur;
    if (!s) return;
    const base = baseOf(s);
    const headOf = () => { const h = { u: G.uid, n: G.name, c: s.c, w: s.w }; if (s.t) h.t = s.t; if (s.x) h.x = 1; return h; };
    if (s.t) {
      if (s.dirty) { s.dirty = false; s.put = true; s.last = G.chan.put(base, Object.assign(headOf(), { k: { c000: MEET.encPts(s.pts) } })); }
    } else {
      const fresh = s.pts.slice(s.sent);
      if (fresh.length) {
        const text = MEET.encPts(fresh), key = MEET.chunkKey(s.chunks++);
        s.sent = s.pts.length; s.put = true;
        s.last = s.chunks === 1 ? G.chan.put(base, Object.assign(headOf(), { k: { [key]: text } })) : G.chan.put(base + "/k/" + key, text);
      }
    }
    if (!final) return;
    clearInterval(G.flushT);
    G.cur = null;
    if (s.t && Math.hypot(s.lastPx[0] - s.px0[0], s.lastPx[1] - s.px0[1]) < 4) {       // clique sem arrastar: não é uma forma
      forget(s.id);
      if (s.put) Promise.resolve(s.last).then(() => G.chan.del(base));
      paintSoon();
      return;
    }
    Promise.resolve(s.last).then(() => G.chan.patch(base, { e: 1 })).then(() => {
      s.done = true;
      if (s.x) {                                                // caneta que some: quem riscou apaga do serviço no fim
        G.fade[s.id] = performance.now();
        setTimeout(() => { if (!G.ended) dropStroke(s.id, s.page); }, MEET.FADE.hold + MEET.FADE.fade + 250);
      }
      paintSoon();
    });
  }
  function dropStroke(id, page) {
    forget(id);
    G.chan.del("/strokes/p" + page + "/" + id);
    G.room.tree = MEET.treeSet(G.room.tree, "/strokes/p" + page + "/" + id, null);
    paintSoon();
  }
  /** Os meus riscos da folha atual que já terminaram (os que estão no serviço e os que ainda estão só aqui). */
  function mineHere() {
    const page = G.view.p, list = MEET.strokesOf(G.room.tree, page).filter((s) => s.u === G.uid && !(G.local[s.id] && !G.local[s.id].done));
    for (const id of Object.keys(G.local)) { const s = G.local[id]; if (s.page === page && s.done && !list.some((x) => x.id === id)) list.push(s); }
    return list;
  }
  /** Borracha: apaga os meus riscos em que o dedo (ou o mouse) tocar. */
  function eraseAt(e) {
    const p = pt(e), tol = 9 / G.fit.s, page = G.view.p;
    for (const s of mineHere()) if (MEET.hitStroke(s, p[0], p[1], tol)) dropStroke(s.id, page);
  }
  function undo() {
    if (!ready() || !drawOn()) return;
    if (G.cur) flush(true);
    let id = G.order.pop(), page = id && G.local[id] ? G.local[id].page : null;
    if (!id || page == null) {
      // depois de recarregar a página (ou de o risco já ter sido conferido com o serviço): o meu risco mais novo que está lá
      const mine = [];
      for (const p of MEET.strokePages(G.room.tree)) for (const s of MEET.strokesOf(G.room.tree, p)) if (s.u === G.uid && !s.x) mine.push({ id: s.id, page: p });
      const pick = id ? mine.find((m) => m.id === id) : mine.sort((a, b) => (a.id < b.id ? -1 : 1)).pop();
      if (!pick) return;
      id = pick.id; page = pick.page;
    }
    dropStroke(id, page);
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
    const on = drawOn(), live = G.joined && !G.ended, small = window.innerWidth < 720;
    if (!on && DRAWS[G.tool]) { if (G.cur) abortCur(); G.tool = "move"; }
    $("gBar").hidden = !live;
    for (const b of document.querySelectorAll("[data-tool]")) {
      const t = b.dataset.tool;
      b.setAttribute("aria-pressed", String(G.tool === t));
      b.disabled = !!DRAWS[t] && !on;
    }
    $("gUndo").disabled = !on;
    const draws = G.tool === "pen" || G.tool === "tmp" || G.tool === "shape";
    $("gOpts").hidden = !live || !draws;
    $("gShapes").hidden = G.tool !== "shape";
    for (const b of document.querySelectorAll("[data-size]")) b.setAttribute("aria-pressed", String(G.size === b.dataset.size));
    for (const b of document.querySelectorAll("[data-shape]")) b.setAttribute("aria-pressed", String(G.shape === b.dataset.shape));
    $("gNote").hidden = !live || on;
    const shown = live && !!G.view && !sheet.hidden;
    $("gFollow").hidden = !shown; $("gZoom").hidden = !shown;
    $("gFollow").setAttribute("aria-pressed", String(G.follow));
    $("gFollow").querySelector("span").textContent = G.follow ? (small ? L("Seguindo") : L("Seguindo o apresentador")) : L("Seguir o apresentador");
    $("gFollow").title = G.follow ? L("Você está vendo o que o apresentador mostra. Mexer na folha deixa de seguir.") : L("Voltar a acompanhar o zoom e a posição do apresentador");
    stage.className = "g-stage t-" + G.tool + (G.drag ? " grab" : "");
    const me = $("gMe");
    if (me.dataset.k !== G.name + G.color) { me.dataset.k = G.name + G.color; me.innerHTML = G.joined ? `<i style="background:${G.color}"></i>${esc(G.name)}` : ""; }
  }
  const STATE = { connecting: ["wait", "conectando"], waiting: ["wait", "aguardando"], live: ["live", "ao vivo"], retry: ["wait", "reconectando"], host: ["wait", "apresentador sem conexão"], off: ["off", "encerrada"] };
  function state(k) {
    if (G.ended) k = "off";
    else if (k === "live" && G.got && performance.now() - G.hbAt > 40000) k = "host";
    const s = STATE[k] || STATE.connecting, n = $("gState");
    n.dataset.s = s[0]; n.textContent = L(s[1]);
  }
  function beat() { if (G.joined && !G.ended) { G.chan.patch("/users/" + G.uid, { t: Date.now() }); idSave(); } }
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
    clearInterval(G.flushT); clearTimeout(G.fadeT); clearTimeout(G.tagT);
    if (G.chan) G.chan.close();
    sheet.hidden = true; hint("");
    for (const id of ["gBar", "gJoin", "gOpts", "gNote", "gFollow", "gZoom"]) $(id).hidden = true;
    $("gEndTitle").textContent = title || L("A reunião foi encerrada");
    $("gEndText").textContent = text || (ROOM ? L("Obrigado por participar. Este é o link fixo da sala: na próxima reunião, é só abrir de novo.") : L("Obrigado por participar."));
    if (CFG.promo && !title) { $("gPromoLink").href = CFG.promo; $("gPromoName").textContent = CFG.promoName || CFG.product || "editor"; $("gPromo").hidden = false; }
    $("gEnd").hidden = false;
    state("off");
  }

  start();
})();
