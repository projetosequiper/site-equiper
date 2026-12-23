/*
 * Reunião (lado do apresentador): abre uma sessão, entrega o link e mostra, por cima da folha, o que os convidados riscam e
 * apontam, ao vivo. Os convidados usam a página leve reuniao/ (src/reuniao/). O núcleo comum está em src/meet.js.
 *
 * O que sai deste computador enquanto a sessão está aberta: a IMAGEM da folha que está na tela (e um detalhe da parte
 * visível, quando o apresentador amplia) e a posição da vista. O PDF em si não sai. Ao encerrar, tudo é apagado do serviço.
 *
 * A sessão pertence à aba (arquivo) em que foi aberta: noutra aba, fica em pausa.
 */

const MEET_IMG_PX = 2000;      // lado maior da imagem da folha inteira
const MEET_DET_PX = 1700;      // lado maior da imagem de detalhe
const MEET_LAYER = "Reunião";  // camada em que os riscos são gravados no PDF

const Meet = {
  on: false, cfg: null, chan: null, code: "", tab: 0, name: "", draw: true, paused: false,
  users: null, strokes: null, subs: [], timers: [], seen: {}, ptrAt: {}, seq: 0,
  imgKey: "", detKey: "", jobs: {}, panelOpen: true, lastErr: 0, dirtyPages: new Set(), raf: 0,
};
if (/[?&]teste\b/.test(location.search)) window.__meet = Meet;

/** De onde vem o serviço: o da marca; nos testes (?teste), o canal local ou um servidor de teste. */
function meetCfg() {
  const q = new URLSearchParams(location.search);
  if (q.has("teste")) {
    if (q.get("meet") === "local") return { kind: "local" };
    if (q.get("meet") === "nenhum") return null;   // testa a versão sem serviço
    if (q.get("meetdb")) return { kind: "firebase", url: q.get("meetdb") };
  }
  const m = BRAND.meet;
  return m && m.db ? { kind: "firebase", url: m.db } : null;
}
function meetLink() {
  const u = new URL("reuniao/", location.href.split(/[?#]/)[0]);
  u.searchParams.set("s", Meet.code);
  if (Meet.cfg.kind === "local") u.searchParams.set("canal", "local");
  else if (!(BRAND.meet && BRAND.meet.db === Meet.cfg.url)) u.searchParams.set("db", Meet.cfg.url);   // só nos testes
  return u.href;
}

function meetInit() {
  const b = $("meetBtn");
  if (!b || !BRAND.meet) return;
  b.hidden = false;
  b.addEventListener("click", () => { if (Meet.on) meetPanel(!Meet.panelOpen); else meetAsk(); });
  for (const ev of ["view:scroll", "view:zoom", "view:page"]) bus.on(ev, meetViewSoon);
  bus.on("view:zoom", () => meetRedrawAll());
  bus.on("page:show", (i) => meetDrawPage(i));
  bus.on("doc:open", () => meetTabCheck());
  bus.on("doc:close", () => meetTabCheck());
  bus.on("doc:pages", () => { if (Meet.on) meetJob("img", meetPubImg); });
  window.addEventListener("pagehide", meetBye);
  meetLeftovers();
}

// ------------------------------------------------------------------ abrir a sessão

async function meetAsk() {
  if (!Doc.open) { toast("Abra um PDF para começar uma reunião.", { kind: "warn" }); return; }
  if (!meetCfg()) {
    await dialog({ title: "Reunião", body: "<p>O serviço que liga os convidados ainda não foi configurado nesta versão do programa.</p>" });
    return;
  }
  const name = el("input", { class: "field", type: "text", maxlength: "24", value: prefs.get("meetName", ""), placeholder: "Como os convidados vão ver você", "aria-label": "Seu nome" });
  const body = el("div", { class: "meet-ask" }, [
    el("p", { html: "Os convidados abrem um <b>link</b> no navegador, veem a folha que você estiver mostrando e <b>desenham nela, ao vivo</b>. Serve com qualquer reunião (Teams, Meet, Zoom) ou por telefone." }),
    el("p", { class: "meet-warn", html: "Enquanto a sessão estiver aberta, a <b>imagem da folha que está na sua tela</b> sai deste computador e passa por um serviço na internet. O PDF em si não sai. Quem tiver o link vê a folha. <b>Ao encerrar, tudo é apagado de lá.</b>" }),
    el("label", { class: "lbl", text: "Seu nome" }), name,
  ]);
  setTimeout(() => name.focus(), 60);
  const v = await dialog({ title: "Reunião: desenhar junto", body, actions: [{ label: "Cancelar", value: null }, { label: "Abrir a sessão", kind: "primary", value: () => MEET.cleanName(name.value) || "Apresentador" }] });
  if (v) { prefs.set("meetName", v); await meetStart(v); }
}

async function meetStart(name) {
  const cfg = meetCfg();
  if (!cfg || Meet.on || !Doc.open) return false;
  const code = MEET.code();
  const chan = MEET.channel(Object.assign({ code, onError: meetNetErr }, cfg));
  Object.assign(Meet, { cfg, chan, code, tab: Tabs.active, name, draw: true, paused: false, users: MEET.room(), strokes: MEET.room(), seen: {}, ptrAt: {}, seq: 0, imgKey: "", detKey: "", jobs: {}, panelOpen: true });
  const ok = await chan.put("/meta", { v: MEET.VERSION, title: Doc.name || "PDF", brand: BRAND.product, host: name, draw: true, t0: Date.now(), hb: Date.now() });
  if (!ok) { chan.close(); toast("Não foi possível abrir a sessão: o serviço não respondeu. Confira a internet e tente de novo.", { kind: "warn", ms: 8000 }); return false; }
  Meet.on = true;
  prefs.set("meetLast", { code, kind: cfg.kind, url: cfg.url || "" });
  Meet.subs = [Meet.users.attach(chan, "/users", "/users"), Meet.strokes.attach(chan, "/strokes", "/strokes")];
  Meet.users.on(meetOnUsers);
  Meet.strokes.on(meetOnStrokes);
  Meet.timers = [setInterval(meetBeat, 10000), setInterval(meetSweep, 1000), setInterval(meetTabCheck, 1500)];
  meetPanel(true);
  meetBadge();
  meetPubView();
  meetJob("img", meetPubImg);
  logAction("Reunião aberta");
  return true;
}

/** Sessão que ficou aberta da outra vez (o programa fechou sem encerrar): apaga do serviço. */
async function meetLeftovers() {
  const last = prefs.get("meetLast", null);
  if (!last || !MEET.isCode(last.code)) return;
  const cur = meetCfg();
  if (!cur || cur.kind !== last.kind || (cur.url || "") !== (last.url || "")) return;
  const chan = MEET.channel(Object.assign({ code: last.code }, cur));
  await meetWipe(chan);
  chan.close();
  if (!Meet.on) prefs.set("meetLast", null);
}
/** Apaga uma sessão do serviço: primeiro o conteúdo, por último o cabeçalho (sem ele, ninguém grava mais nada ali). */
async function meetWipe(chan) {
  await Promise.all(["/det", "/img", "/view", "/strokes", "/users"].map((p) => chan.del(p)));
  return chan.del("/meta");
}

// ------------------------------------------------------------------ o que o apresentador manda: vista e imagens

/** Parte da folha atual que está visível na tela, em pontos da folha. */
function meetVisible() {
  const i = View.page, p = Doc.pages[i];
  if (!p || !PV[i]) return null;
  const vr = $("viewer").getBoundingClientRect(), a = pagePoint(i, vr.left, vr.top), b = pagePoint(i, vr.right, vr.bottom);
  let r = [clamp(a[0], 0, p.w), clamp(a[1], 0, p.h), clamp(b[0], 0, p.w), clamp(b[1], 0, p.h)].map((v) => Math.round(v * 10) / 10);
  if (r[2] - r[0] < 2 || r[3] - r[1] < 2) r = [0, 0, p.w, p.h];
  return { p: i, w: p.w, h: p.h, r };
}
const meetLive = () => Meet.on && !Meet.paused && Doc.open && Tabs.active === Meet.tab;
let meetViewTimer = 0;
function meetViewSoon() {
  if (!Meet.on) return;
  if (!meetViewTimer) meetViewTimer = setTimeout(() => { meetViewTimer = 0; meetPubView(); }, 120);
  meetDetSoon();
}
function meetPubView() {
  if (!meetLive()) return;
  const v = meetVisible();
  if (!v) return;
  Meet.chan.put("/view", { p: v.p, n: Doc.count, w: v.w, h: v.h, r: v.r, q: ++Meet.seq });
  if (Meet.imgKey.split(":")[1] !== String(v.p)) meetJob("img", meetPubImg);
}
/** Roda uma tarefa por vez; se pedirem de novo enquanto ela roda, roda mais uma vez no fim (vale o estado mais novo). */
async function meetJob(name, fn) {
  const j = Meet.jobs[name] || (Meet.jobs[name] = { busy: false, again: false });
  if (j.busy) { j.again = true; return; }
  j.busy = true;
  try { do { j.again = false; await fn(); } while (j.again && Meet.on); }
  catch (e) { console.error(e); }
  finally { j.busy = false; }
}
/** Desenha um pedaço da folha (com as marcações) e devolve a imagem pronta para mandar. */
async function meetRender(i, k, r) {
  const res = await Engine.call("renderRegion", { page: i, k, x: r[0] * k, y: r[1] * k, w: (r[2] - r[0]) * k, h: (r[3] - r[1]) * k, annots: true });
  const cv = document.createElement("canvas");
  cv.width = res.w; cv.height = res.h;
  cv.getContext("2d").putImageData(new ImageData(res.pixels, res.w, res.h), 0, 0);
  let url = cv.toDataURL("image/webp", 0.8);
  const type = /^data:image\/webp/.test(url) ? "image/webp" : "image/jpeg";
  if (type !== "image/webp") url = cv.toDataURL(type, 0.8);
  if (url.length > 1.5e6) url = cv.toDataURL(type, 0.55);
  cv.width = cv.height = 0;
  return { d: url, w: res.w, h: res.h, r: [res.x / k, res.y / k, (res.x + res.w) / k, (res.y + res.h) / k].map((v) => Math.round(v * 100) / 100) };
}
const meetBaseK = (p) => clamp(MEET_IMG_PX / Math.max(p.w, p.h), 0.15, 3);
/** Folha inteira: vai de novo quando muda a folha ou o conteúdo dela. */
async function meetPubImg() {
  if (!meetLive()) return;
  const i = View.page, p = Doc.pages[i];
  if (!p) return;
  const key = Tabs.active + ":" + i + ":" + (Doc.rev[i] || 0);
  if (key === Meet.imgKey) return;
  const im = await meetRender(i, meetBaseK(p), [0, 0, p.w, p.h]);
  if (!meetLive()) return;
  if (await Meet.chan.put("/img", { p: i, rev: Doc.rev[i] || 0, w: im.w, h: im.h, d: im.d })) Meet.imgKey = key;
  Meet.detKey = "";
  meetDetSoon();
}
/** Detalhe da parte visível, quando o apresentador amplia (senão o texto pequeno fica ilegível para o convidado). */
async function meetPubDet() {
  if (!meetLive()) return;
  const v = meetVisible();
  if (!v) return;
  const p = Doc.pages[v.p], vw = v.r[2] - v.r[0], vh = v.r[3] - v.r[1];
  // com uma folga em volta: a tela do convidado tem outro formato e mostra um pouco além do que o apresentador vê
  const dr = [Math.max(0, v.r[0] - vw * 0.15), Math.max(0, v.r[1] - vh * 0.15), Math.min(p.w, v.r[2] + vw * 0.15), Math.min(p.h, v.r[3] + vh * 0.15)];
  const rw = dr[2] - dr[0], rh = dr[3] - dr[1];
  const k = Math.min(MEET_DET_PX / Math.max(rw, rh), 8);
  if ((rw * rh) / (p.w * p.h) > 0.55 || k < meetBaseK(p) * 1.35) {
    if (Meet.detKey) { Meet.detKey = ""; Meet.chan.del("/det"); }
    return;
  }
  const key = [Tabs.active, v.p, Doc.rev[v.p] || 0, v.r.join(",")].join(":");
  if (key === Meet.detKey) return;
  const im = await meetRender(v.p, k, dr);
  if (!meetLive()) return;
  if (await Meet.chan.put("/det", { p: v.p, rev: Doc.rev[v.p] || 0, r: im.r, d: im.d })) Meet.detKey = key;
}
const meetDetSoon = debounce(() => { if (Meet.on) meetJob("det", meetPubDet); }, 450);

function meetBeat() { if (Meet.on) Meet.chan.patch("/meta", { hb: Date.now() }); }
/** Noutra aba (ou sem arquivo), a reunião fica em pausa; se a aba da reunião foi fechada, a reunião acaba. */
function meetTabCheck() {
  if (!Meet.on) return;
  if (!tabById(Meet.tab)) { meetStop("O arquivo da reunião foi fechado: a reunião foi encerrada."); return; }
  const paused = !(Doc.open && Tabs.active === Meet.tab);
  if (paused === Meet.paused) return;
  Meet.paused = paused;
  if (paused) Meet.chan.put("/view", { pause: 1, q: ++Meet.seq });
  else { Meet.imgKey = ""; Meet.detKey = ""; meetPubView(); meetJob("img", meetPubImg); meetRedrawAll(); }
  meetPanelFill();
}
function meetNetErr(kind) {
  const now = performance.now();
  if (now - Meet.lastErr < 20000) return;
  Meet.lastErr = now;
  toast(kind === "denied" ? "Reunião: o serviço recusou a gravação. A sessão pode ter sido encerrada." : "Reunião: sem resposta do serviço. Confira a internet.", { kind: "warn", ms: 7000 });
}

// ------------------------------------------------------------------ o que chega dos convidados

function meetUsers() {
  const u = (Meet.users && Meet.users.get("/users")) || {}, now = performance.now(), out = [];
  for (const id of Object.keys(u)) {
    const x = u[id];
    if (!x || typeof x !== "object" || !MEET.cleanName(x.name)) continue;
    out.push({ id, name: MEET.cleanName(x.name), color: MEET.isColor(x.color) ? x.color : "#1f6fd6", out: !!x.out, live: now - (Meet.seen[id] || 0) < 35000,
      ptr: now - (Meet.ptrAt[id] || 0) < 3500 ? MEET.decPtr(x.ptr) : null });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
function meetOnUsers(path, ev) {
  if (!ev || ev.type === "state") return;
  const ks = path.split("/").filter(Boolean), now = performance.now();
  if (ks.length >= 2) {
    Meet.seen[ks[1]] = now;
    if (ks[2] === "ptr" || (ks.length === 2 && ev.data && typeof ev.data === "object" && "ptr" in ev.data)) Meet.ptrAt[ks[1]] = now;
  } else for (const id of Object.keys(Meet.users.get("/users") || {})) if (!Meet.seen[id]) Meet.seen[id] = now;
  meetRedrawAll();
  meetPanelFill();
  meetBadge();
}
function meetOnStrokes(path, ev) {
  if (!ev || ev.type === "state") return;
  const m = /^\/strokes\/p(\d+)/.exec(path);
  if (m) Meet.dirtyPages.add(+m[1]); else Meet.dirtyPages.add(-1);
  if (!Meet.raf) Meet.raf = requestAnimationFrame(() => {
    Meet.raf = 0;
    const all = Meet.dirtyPages.has(-1), list = [...Meet.dirtyPages];
    Meet.dirtyPages.clear();
    if (all) meetRedrawAll(); else for (const i of list) meetDrawPage(i);
    meetPanelFill();
  });
}
/** A cada segundo: some o apontador parado; quem não dá sinal há muito tempo sai da lista. */
function meetSweep() {
  if (!Meet.on) return;
  const now = performance.now(), u = Meet.users.get("/users") || {};
  let redraw = false;
  for (const id of Object.keys(u)) {
    const age = now - (Meet.ptrAt[id] || 0);
    if (u[id] && u[id].ptr && age > 3500 && age < 5000) redraw = true;
    if (now - (Meet.seen[id] || now) > 120000) { delete Meet.seen[id]; Meet.chan.del("/users/" + id); }
  }
  if (redraw) meetRedrawAll();
  meetPanelFill(true);
}
function meetStrokeCount() {
  let n = 0;
  for (const i of MEET.strokePages(Meet.strokes.tree)) n += MEET.strokesOf(Meet.strokes.tree, i).length;
  return n;
}

// ------------------------------------------------------------------ desenho por cima da folha

function meetDrawPage(i) {
  const st = PV[i];
  if (!st || !st.near || !st.g || !st.g.meet) return;
  if (!Meet.on || Tabs.active !== Meet.tab) { if (st.g.meet.firstChild) st.g.meet.innerHTML = ""; return; }
  const S = View.S();
  let html = "";
  for (const s of MEET.strokesOf(Meet.strokes.tree, i)) html += `<path class="meet-st" d="${MEET.pathD(s.pts)}" stroke="${s.c}" stroke-width="${s.w}"/>`;
  for (const u of meetUsers()) {
    if (!u.ptr || u.ptr.p !== i || u.out) continue;
    const r = 6 / S, fs = 12.5 / S;
    html += `<g class="meet-ptr"><circle cx="${u.ptr.x}" cy="${u.ptr.y}" r="${r * 1.9}" fill="${u.color}" opacity=".22"/><circle cx="${u.ptr.x}" cy="${u.ptr.y}" r="${r}" fill="${u.color}" stroke="#fff" stroke-width="${1.5 / S}"/>`
      + `<text x="${u.ptr.x + r * 1.7}" y="${u.ptr.y - r * 1.2}" font-size="${fs}" stroke-width="${3 / S}" fill="${u.color}">${esc(u.name)}</text></g>`;
  }
  st.g.meet.innerHTML = html;
}
function meetRedrawAll() { for (const st of PV) if (st && st.near) meetDrawPage(st.i); }

// ------------------------------------------------------------------ painel do apresentador

function meetBadge() {
  const b = $("meetBtn");
  if (!b) return;
  b.classList.toggle("live", Meet.on);
  b.setAttribute("aria-pressed", String(Meet.on));
  b.title = Meet.on ? "Reunião aberta: mostrar ou recolher o painel" : "Reunião: os convidados desenham na folha que você está mostrando";
  let n = b.querySelector(".meet-n");
  if (!n) { n = el("i", { class: "meet-n" }); b.append(n); }
  const c = Meet.on ? meetUsers().filter((u) => u.live && !u.out).length : 0;
  n.textContent = c ? String(c) : "";
  n.hidden = !Meet.on;
}
function meetPanel(open) {
  Meet.panelOpen = !!open;
  let p = $("meetPanel");
  if (!Meet.on) { if (p) p.remove(); return; }
  if (!p) { p = el("div", { id: "meetPanel", class: "meet-panel", role: "region", "aria-label": "Reunião" }); document.body.append(p); }
  p.hidden = !Meet.panelOpen;
  Meet.panelSig = "";
  meetPanelFill();
}
async function meetCopy(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* tenta o jeito antigo */ }
  if (!ok) { const i = $("meetPanel").querySelector(".meet-link input"); i.select(); try { ok = document.execCommand("copy"); } catch (e) { ok = false; } }
  btn.textContent = ok ? "Copiado" : "Copie à mão";
  setTimeout(() => { btn.textContent = "Copiar"; }, 1800);
}
/** Preenche o painel (só refaz quando algo que aparece nele mudou). */
function meetPanelFill(onlyIfChanged) {
  const p = $("meetPanel");
  if (!p || !Meet.on || p.hidden) return;
  const users = meetUsers(), n = meetStrokeCount();
  const sig = JSON.stringify([Meet.paused, Meet.draw, n, users.map((u) => [u.id, u.name, u.color, u.live, u.out])]);
  if (sig === Meet.panelSig) return;
  if (onlyIfChanged && p.contains(document.activeElement) && document.activeElement.tagName === "INPUT" && document.activeElement.type === "text") return;
  Meet.panelSig = sig;
  const link = meetLink();
  const copy = el("button", { class: "btn", text: "Copiar", onclick: () => meetCopy(link, copy) });
  const chk = el("input", { type: "checkbox", onchange: () => { Meet.draw = chk.checked; Meet.chan.patch("/meta", { draw: Meet.draw }); meetPanelFill(); } });
  chk.checked = Meet.draw;
  const list = el("div", { class: "meet-users" }, users.length ? users.map((u) => el("div", { class: "meet-user" + (u.live && !u.out ? "" : " off") }, [
    el("i", { style: "background:" + u.color }), el("span", { text: u.name }),
    el("small", { text: u.out ? "tirado" : u.live ? "" : "sem sinal" }),
    u.out ? null : el("button", { class: "meet-kick", title: "Tirar " + u.name + " da reunião", "aria-label": "Tirar " + u.name + " da reunião", text: "×", onclick: () => meetKick(u) }),
  ])) : [el("p", { class: "meet-empty", text: "Ninguém entrou ainda. Mande o link." })]);
  p.textContent = "";
  const parts = [
    el("div", { class: "meet-head" }, [el("i", { class: "meet-dot" + (Meet.paused ? " paused" : "") }), el("b", { text: Meet.paused ? "Reunião em pausa" : "Reunião aberta" }), el("span", { class: "sp" }),
      el("button", { class: "meet-min", title: "Recolher o painel (o botão Reunião, na barra de cima, mostra de novo)", "aria-label": "Recolher o painel", text: "–", onclick: () => meetPanel(false) })]),
    Meet.paused ? el("p", { class: "meet-note", text: "Você está em outro arquivo. Os convidados veem um aviso de pausa; volte para a aba da reunião para continuar." }) : null,
    el("label", { class: "lbl", text: "Link para os convidados" }),
    el("div", { class: "meet-link" }, [el("input", { class: "field", type: "text", readonly: "", value: link, "aria-label": "Link da reunião", onfocus: (e) => e.target.select() }), copy]),
    el("label", { class: "meet-chk" }, [chk, el("span", { text: "Convidados podem desenhar" })]),
    el("div", { class: "meet-sub" }, [el("span", { text: users.filter((u) => u.live && !u.out).length + " na reunião" }), el("span", { text: n === 1 ? "1 risco" : n + " riscos" })]),
    list,
    el("div", { class: "meet-actions" }, [
      el("button", { class: "btn", text: "Limpar riscos", disabled: n ? null : "", onclick: meetClear }),
      el("button", { class: "btn primary", text: "Encerrar…", onclick: meetEnd }),
    ]),
  ];
  p.append(...parts.filter(Boolean));
}
async function meetKick(u) {
  if (!(await confirmDialog("Tirar " + u.name + " da reunião?", "Ele deixa de ver a folha e de desenhar. Os riscos que já fez continuam.", "Tirar", true))) return;
  Meet.chan.patch("/users/" + u.id, { out: 1, ptr: null });
}
async function meetClear() {
  if (!(await confirmDialog("Apagar todos os riscos dos convidados?", "Eles somem da tela de todos. O seu PDF não muda.", "Apagar", true))) return;
  Meet.chan.del("/strokes");
}

// ------------------------------------------------------------------ encerrar

async function meetEnd() {
  if (!Meet.on) return;
  const n = meetStrokeCount();
  let keep = false;
  if (n) {
    const v = await dialog({ title: "Encerrar a reunião",
      body: `<p>Os convidados fizeram <b>${n === 1 ? "1 risco" : n + " riscos"}</b>.</p><p>Gravando, eles entram no PDF como desenhos à mão, na camada <b>${MEET_LAYER}</b> (dá para esconder, mover ou apagar depois). Descartando, o PDF fica como está.</p>`,
      actions: [{ label: "Continuar a reunião", value: null }, { label: "Descartar os riscos", value: "drop" }, { label: "Gravar no PDF", kind: "primary", value: "keep" }] });
    if (!v) return;
    keep = v === "keep";
  } else if (!(await confirmDialog("Encerrar a reunião?", "Os convidados deixam de ver a folha e o que estava no serviço é apagado.", "Encerrar"))) return;
  if (keep && !(await meetKeep())) return;
  await meetStop(keep ? "Reunião encerrada. Os riscos foram gravados na camada " + MEET_LAYER + "." : "Reunião encerrada.");
}
/** Grava os riscos no PDF, numa única etapa do histórico (um Desfazer tira todos). */
async function meetKeep() {
  if (Tabs.active !== Meet.tab) { await tabSwitch(Meet.tab); if (Tabs.active !== Meet.tab) { toast("Volte para a aba da reunião para gravar os riscos.", { kind: "warn" }); return false; } }
  const list = [];
  for (const i of MEET.strokePages(Meet.strokes.tree)) {
    if (i >= Doc.count) continue;
    for (const s of MEET.strokesOf(Meet.strokes.tree, i)) list.push({ page: i, spec: { brush: "pen", pts: MEET.simplify(s.pts, 0.25), color: MEET.rgb01(s.c), width: s.w, smooth: true, layer: MEET_LAYER } });
  }
  if (!list.length) return true;
  const r = await run(() => Engine.call("addPens", list, "Inserir riscos da reunião"));
  if (!r) return false;
  await pagesChanged(r.pages);
  logAction("Reunião: " + (r.n === 1 ? "1 risco gravado" : r.n + " riscos gravados") + " na camada " + MEET_LAYER);
  return true;
}
async function meetStop(msg) {
  if (!Meet.on) return;
  Meet.on = false;
  for (const t of Meet.timers) clearInterval(t);
  for (const s of Meet.subs) s.close();
  Meet.timers = []; Meet.subs = [];
  const chan = Meet.chan;
  Meet.chan = null;
  meetPanel(false);
  meetBadge();
  meetRedrawAll();
  try { await chan.patch("/meta", { end: 1 }); await meetWipe(chan); prefs.set("meetLast", null); } catch (e) { console.error(e); }
  chan.close();
  if (msg) toast(msg);
  logAction("Reunião encerrada");
}
/** Fechando o programa com a sessão aberta: tenta apagar do serviço (se não der, a próxima abertura apaga). */
function meetBye() {
  if (!Meet.on || Meet.cfg.kind !== "firebase" || !navigator.sendBeacon) return;
  const base = String(Meet.cfg.url).replace(/\/+$/, "") + "/r/" + Meet.code;
  for (const p of ["/det", "/img", "/view", "/strokes", "/users", "/meta"]) navigator.sendBeacon(base + p + ".json?x-http-method-override=DELETE", "null");
}
