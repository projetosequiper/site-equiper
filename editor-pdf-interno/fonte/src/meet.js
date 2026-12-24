/*
 * Editor de PDF · Equiper — reunião: núcleo comum ao editor (apresentador) e à página do convidado.
 *
 * O apresentador abre uma sessão e manda o link; os convidados abrem a página leve (reuniao/), veem a folha que ele está
 * mostrando e desenham nela. Tudo passa por um serviço de tempo real (Firebase Realtime Database, pela API REST: gravações por
 * fetch e leitura por EventSource — sem biblioteca). Para testes e para demonstrar num computador só existe o canal "local"
 * (BroadcastChannel entre abas do mesmo navegador).
 *
 * Não acessa o PDF nem a tela: só dados. Usado pelo editor, pela página do convidado e pelos testes (node).
 *
 * Árvore de uma sessão (no serviço, em /r/<código>):
 *   meta    { v, title (nome do arquivo), brand (nome do programa), host (nome do apresentador), draw (convidados podem desenhar),
 *             t0, hb (batida do apresentador), end (1 = encerrada) }
 *   view    { p (folha, de 0), n (nº de folhas), w, h (folha, em pt), r: [x0, y0, x1, y1] (parte visível, pt), q (sequência) }
 *   img     { p, rev, w, h (pixels), d: dataURL }               folha inteira
 *   det     { p, rev, r: [x0, y0, x1, y1] (pt), d: dataURL }    detalhe da parte visível, quando o apresentador amplia
 *   users/<uid>              { name, color, t (batida), ptr: "p:x,y" | null, out: 1 (tirado pelo apresentador) }
 *   users/<uid> também:     mute: 1 (o apresentador travou o desenho só deste convidado)
 *   strokes/p<folha>/<sid>   { u (uid), n (nome), c (cor), w (espessura, pt), k: { c000: "x,y x,y …", c001: … }, e: 1 (terminado) }
 *                            t: forma feita de duas pontas — "l" linha, "a" seta, "r" retângulo, "o" elipse (sem t: à mão livre)
 *                            x: 1 = caneta que some (não é gravada no PDF; quem riscou apaga do serviço depois de alguns segundos)
 *
 * Coordenadas sempre em pontos da folha (origem no canto de cima à esquerda): o risco fica preso à folha, não à tela.
 */
const MEET = (() => {
  "use strict";
  const VERSION = 1;
  const ALPHA = "abcdefghjkmnpqrstuvwxyz23456789";          // sem 0, 1, o, i, l: dá para ditar
  const COLORS = ["#1f6fd6", "#1e8a4c", "#b45f06", "#8e44ad", "#c2185b", "#00838f", "#e65100", "#5d4037", "#3949ab", "#558b2f"];
  const LIMITS = { name: 24, pts: 6000, chunk: 40, wMin: 0.2, wMax: 60, strokesPage: 1500 };
  const SHAPES = { l: "Linha", a: "Seta", r: "Retângulo", o: "Elipse" };
  const FADE = { hold: 3000, fade: 1500 };                  // caneta que some: tempo inteira e tempo sumindo (ms)
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /** Código aleatório de n letras (20 por padrão: é o que protege a sessão, junto com as regras do serviço). */
  function code(n) {
    n = n || 20;
    const buf = new Uint8Array(n);
    const c = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto : null;
    if (c) c.getRandomValues(buf); else for (let i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 256);
    let s = "";
    for (let i = 0; i < n; i++) s += ALPHA[buf[i] % ALPHA.length];
    return s;
  }
  const isCode = (s) => typeof s === "string" && /^[a-z0-9]{20,40}$/.test(s);
  const cleanName = (s) => String(s == null ? "" : s).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, LIMITS.name);
  const isColor = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
  /** Primeira cor ainda não usada (as dos convidados; a do apresentador é a dele). */
  function colorFor(used) {
    const set = new Set((used || []).map((c) => String(c).toLowerCase()));
    for (const c of COLORS) if (!set.has(c)) return c;
    return COLORS[(used || []).length % COLORS.length];
  }

  // ------------------------------------------------------------------ traços

  const r1 = (v) => Math.round(v * 10) / 10;
  /** Pontos → texto "x,y x,y" (uma casa decimal: 0,035 mm no papel). */
  function encPts(pts) { return pts.map((p) => r1(p[0]) + "," + r1(p[1])).join(" "); }
  /** Texto → pontos; ignora o que não for número. */
  function decPts(s) {
    const out = [];
    if (typeof s !== "string") return out;
    for (const part of s.split(" ")) {
      const k = part.indexOf(",");
      if (k < 1) continue;
      const x = +part.slice(0, k), y = +part.slice(k + 1);
      if (isFinite(x) && isFinite(y)) out.push([x, y]);
      if (out.length >= LIMITS.pts) break;
    }
    return out;
  }
  const chunkKey = (n) => "c" + String(n).padStart(3, "0");
  /** Nó de um traço (como veio do serviço) → { id, u, n, c, w, pts, e } ou null se não presta. */
  function strokeFrom(id, s) {
    if (!s || typeof s !== "object") return null;
    let k = s.k, text = "";
    if (Array.isArray(k)) text = k.filter((x) => typeof x === "string").join(" ");
    else if (k && typeof k === "object") text = Object.keys(k).sort().map((key) => k[key]).filter((x) => typeof x === "string").join(" ");
    const pts = decPts(text);
    if (!pts.length) return null;
    return { id: String(id), u: String(s.u || ""), n: cleanName(s.n), c: isColor(s.c) ? s.c.toLowerCase() : "#1f6fd6", w: clamp(+s.w || 1.5, LIMITS.wMin, LIMITS.wMax), pts, e: s.e ? 1 : 0,
      t: typeof s.t === "string" && SHAPES[s.t] ? s.t : "", x: s.x ? 1 : 0 };
  }
  /** Traços de uma folha, na ordem em que foram criados. */
  function strokesOf(tree, page) {
    const node = tree && tree.strokes && tree.strokes["p" + page];
    if (!node || typeof node !== "object") return [];
    const out = [];
    for (const id of Object.keys(node)) { const s = strokeFrom(id, node[id]); if (s) out.push(s); if (out.length >= LIMITS.strokesPage) break; }
    return out;
  }
  /** Folhas que têm traço. */
  function strokePages(tree) {
    const st = tree && tree.strokes;
    if (!st || typeof st !== "object") return [];
    return Object.keys(st).filter((k) => /^p\d+$/.test(k) && st[k] && typeof st[k] === "object").map((k) => +k.slice(1)).sort((a, b) => a - b);
  }
  /** Tira pontos que não mudam o desenho (Ramer–Douglas–Peucker), para o traço ficar leve no PDF. */
  function simplify(pts, tol) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]];
    keep[0] = keep[pts.length - 1] = 1;
    while (stack.length) {
      const [a, b] = stack.pop();
      const ax = pts[a][0], ay = pts[a][1], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy);
      let far = -1, dmax = tol;
      for (let i = a + 1; i < b; i++) {
        const px = pts[i][0] - ax, py = pts[i][1] - ay;
        const d = len > 1e-9 ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
        if (d > dmax) { dmax = d; far = i; }
      }
      if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  /** Linha que desenha uma forma a partir de duas pontas (a mesma linha serve para a tela e para gravar no PDF). */
  function shapePts(t, a, b, w) {
    if (t === "r") return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]], [a[0], a[1]]];
    if (t === "o") {
      const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2, out = [];
      for (let i = 0; i <= 48; i++) { const q = i / 48 * 2 * Math.PI; out.push([cx + rx * Math.cos(q), cy + ry * Math.sin(q)]); }
      return out;
    }
    if (t === "a") {
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 1e-6) return [[a[0], a[1]], [b[0], b[1]]];
      const h = Math.min(len * 0.45, Math.max(6, (w || 1.5) * 4.5)), ux = dx / len, uy = dy / len, c = Math.cos(0.45), sn = Math.sin(0.45);
      const back = (sg) => [b[0] - h * (ux * c - sg * uy * sn), b[1] - h * (uy * c + sg * ux * sn)];
      return [[a[0], a[1]], [b[0], b[1]], back(1), [b[0], b[1]], back(-1)];
    }
    return [[a[0], a[1]], [b[0], b[1]]];
  }
  /** Pontos que desenham um traço: os dele (mão livre) ou os da forma (primeira e última ponta). */
  function drawPts(s) { return s.t && s.pts.length >= 2 ? shapePts(s.t, s.pts[0], s.pts[s.pts.length - 1], s.w) : s.pts; }
  /** O ponto (x, y) toca o traço? `tol` em pontos da folha, além da metade da espessura. */
  function hitStroke(s, x, y, tol) {
    const p = drawPts(s), lim = (tol || 0) + (s.w || 0) / 2;
    if (!p.length) return false;
    if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]) <= lim;
    for (let i = 1; i < p.length; i++) {
      const ax = p[i - 1][0], ay = p[i - 1][1], dx = p[i][0] - ax, dy = p[i][1] - ay, l2 = dx * dx + dy * dy;
      const k = l2 > 1e-12 ? clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1) : 0;
      if (Math.hypot(x - ax - k * dx, y - ay - k * dy) <= lim) return true;
    }
    return false;
  }
  /**
   * O evento do canal diz que um risco acabou de ser terminado? Devolve { page, id } ou null. (A marca `e` chega como um
   * "patch" no nó do risco ou como um "put" em …/e; a carga inicial da sessão não conta: ali os riscos já estavam prontos.)
   */
  function endedBy(path, ev) {
    if (!ev || (ev.type !== "put" && ev.type !== "patch")) return null;
    const m = /^\/strokes\/p(\d+)\/([^/]+)(\/e)?$/.exec(String(path || ""));
    if (!m) return null;
    const ended = m[3] ? !!ev.data : !!(ev.type === "patch" && ev.data && typeof ev.data === "object" && ev.data.e);
    return ended ? { page: +m[1], id: m[2] } : null;
  }
  /** Etiqueta com o nome de quem riscou, ao lado do ponto em que parou: retângulo e texto em pt da folha (px = pontos por pixel). */
  function tagBox(x, y, textPx, px, w, h) {
    const bh = 20 * px, bw = textPx * px + 14 * px, gap = 9 * px;
    let bx = x + gap, by = y - bh - gap * 0.6;
    if (bx + bw > w) bx = x - gap - bw;          // sem espaço à direita: vai para a esquerda
    if (bx < 0) bx = 0;
    if (by < 0) by = Math.min(h - bh, y + gap * 0.6);   // sem espaço em cima: vai para baixo
    return { x: bx, y: by, w: bw, h: bh, r: 5 * px, tx: bx + 7 * px, ty: by + bh * 0.7, fs: 12.5 * px };
  }
  const TAG_MS = 2000;                                      // quanto tempo o nome fica na tela

  /** Caminho SVG de um traço (um ponto só vira uma bolinha). */
  function pathD(pts) {
    if (!pts.length) return "";
    if (pts.length === 1) return `M${r1(pts[0][0])} ${r1(pts[0][1])}l0.01 0`;
    let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) d += `L${r1(pts[i][0])} ${r1(pts[i][1])}`;
    return d;
  }
  const encPtr = (page, x, y) => page + ":" + r1(x) + "," + r1(y);
  function decPtr(s) {
    if (typeof s !== "string") return null;
    const m = /^(\d+):(-?[\d.]+),(-?[\d.]+)$/.exec(s);
    return m ? { p: +m[1], x: +m[2], y: +m[3] } : null;
  }
  /** Cor "#rrggbb" → [r, g, b] de 0 a 1 (como o editor guarda). */
  function rgb01(hex) { const v = parseInt(hex.slice(1), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; }

  // ------------------------------------------------------------------ cópia local dos dados

  const parts = (path) => String(path || "").split("/").filter(Boolean);
  function treeGet(tree, path) {
    let n = tree;
    for (const k of parts(path)) { if (n == null || typeof n !== "object") return undefined; n = n[k]; }
    return n;
  }
  /** Grava (ou apaga, com null) num caminho; devolve a raiz (pode ser nova, quando o caminho é a própria raiz). */
  function treeSet(tree, path, data) {
    const ks = parts(path);
    if (!ks.length) return data == null ? {} : data;
    if (tree == null || typeof tree !== "object") tree = {};
    let n = tree;
    for (let i = 0; i < ks.length - 1; i++) {
      if (n[ks[i]] == null || typeof n[ks[i]] !== "object") { if (data == null) return tree; n[ks[i]] = {}; }
      n = n[ks[i]];
    }
    if (data == null) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = data;
    return tree;
  }
  /** Aplica um evento do canal ({ type: "put" | "patch", path, data }) na cópia local; devolve a raiz. */
  function treeApply(tree, ev) {
    if (!ev || (ev.type !== "put" && ev.type !== "patch")) return tree;
    if (ev.type === "put") return treeSet(tree, ev.path, ev.data);
    if (ev.data && typeof ev.data === "object") for (const k of Object.keys(ev.data)) tree = treeSet(tree, (ev.path === "/" ? "" : ev.path) + "/" + k, ev.data[k]);
    return tree;
  }
  /** Cópia local de uma sessão (ou de um pedaço dela), mantida pelos eventos do canal. */
  function room() {
    const R = {
      tree: {}, subs: [], state: "connecting",
      on(fn) { this.subs.push(fn); return () => { this.subs = this.subs.filter((f) => f !== fn); }; },
      emit(path, ev) { for (const fn of this.subs.slice()) { try { fn(path, ev); } catch (e) { if (typeof console !== "undefined") console.error(e); } } },
      /** Liga a cópia a um caminho do canal; `prefix` é onde esse caminho fica nesta cópia. */
      attach(chan, path, prefix) {
        prefix = prefix || "";
        return chan.listen(path, (ev) => {
          if (ev.type === "state") { this.state = ev.state; this.emit("", ev); return; }
          const full = prefix + (ev.path === "/" ? "" : ev.path);
          this.tree = treeApply(this.tree, { type: ev.type, path: full || "/", data: ev.data });
          this.emit(full || "/", ev);
        });
      },
      get(path) { return treeGet(this.tree, path); },
    };
    return R;
  }

  // ------------------------------------------------------------------ canal: Firebase Realtime Database pela API REST

  /**
   * Gravações: POST com x-http-method-override (requisição "simples": o navegador não manda a pergunta de permissão antes,
   * que dobraria cada gravação). Leitura: EventSource (eventos put, patch, keep-alive, cancel, auth_revoked).
   * As gravações de um mesmo caminho vão em fila, e só a mais nova que estiver esperando é enviada.
   */
  function fireChan(cfg) {
    const base = String(cfg.url).replace(/\/+$/, "") + "/r/" + cfg.code;
    const urlOf = (path, q) => base + (path === "/" ? "" : path) + ".json" + (q ? "?" + q : "");
    const queue = new Map();
    const C = {
      kind: "firebase", code: cfg.code, sources: new Set(), closed: false, errors: 0, onError: cfg.onError || null,
      async send(method, path, data) {
        if (this.closed) return false;
        const q = queue.get(path);
        if (q) return new Promise((res) => { if (q.next) q.next.res(false); q.next = { method, data, res }; });
        const slot = { next: null };
        queue.set(path, slot);
        let ok = await this.raw(method, path, data);
        while (slot.next) { const n = slot.next; slot.next = null; ok = await this.raw(n.method, path, n.data); n.res(ok); }
        queue.delete(path);
        return ok;
      },
      async raw(method, path, data) {
        for (let attempt = 0; attempt < 3 && !this.closed; attempt++) {
          try {
            const r = await fetch(urlOf(path, method === "GET" ? "" : "x-http-method-override=" + method), method === "GET" ? { method: "GET" } : { method: "POST", body: JSON.stringify(data === undefined ? null : data) });
            if (r.ok) { this.errors = 0; return method === "GET" ? r.json() : true; }
            if (r.status === 401 || r.status === 403) { if (this.onError) this.onError("denied", r.status); return method === "GET" ? undefined : false; }
          } catch (e) { /* sem rede: tenta de novo */ }
          await new Promise((res) => setTimeout(res, 300 * (attempt + 1)));
        }
        this.errors++;
        if (this.onError) this.onError("network", this.errors);
        return method === "GET" ? undefined : false;
      },
      put(path, data) { return this.send("PUT", path, data); },
      patch(path, data) { return this.send("PATCH", path, data); },
      del(path) { return this.send("DELETE", path, null); },
      get(path) { return this.raw("GET", path); },
      listen(path, cb) {
        let es = null, stop = false, timer = 0, tries = 0;
        const open = () => {
          if (stop || this.closed) return;
          es = new EventSource(urlOf(path));
          this.sources.add(es);
          es.addEventListener("open", () => { tries = 0; cb({ type: "state", state: "open" }); });
          const data = (type) => (e) => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } if (m && typeof m.path === "string") cb({ type, path: m.path, data: m.data }); };
          es.addEventListener("put", data("put"));
          es.addEventListener("patch", data("patch"));
          es.addEventListener("cancel", () => cb({ type: "state", state: "denied" }));
          es.addEventListener("auth_revoked", () => cb({ type: "state", state: "denied" }));
          es.addEventListener("error", () => {
            cb({ type: "state", state: "retry" });
            if (es.readyState === 2) {          // fechou de vez: abre de novo, com espera crescente
              this.sources.delete(es);
              timer = setTimeout(open, Math.min(8000, 500 * Math.pow(2, tries++)));
            }
          });
        };
        open();
        return { close: () => { stop = true; clearTimeout(timer); if (es) { es.close(); this.sources.delete(es); } } };
      },
      close() { this.closed = true; for (const es of this.sources) es.close(); this.sources.clear(); },
    };
    return C;
  }

  // ------------------------------------------------------------------ canal local (abas do mesmo navegador): testes e demonstração

  function localChan(cfg) {
    const bc = new BroadcastChannel("eqp-meet-" + cfg.code);
    const C = {
      kind: "local", code: cfg.code, tree: {}, subs: [], closed: false, ready: null,
      apply(op, mine) {
        this.tree = treeApply(this.tree, op);
        for (const s of this.subs.slice()) {
          const rel = relPath(s.path, op.path);
          if (rel != null) s.cb({ type: op.type, path: rel, data: op.data });
          else if (isUnder(op.path, s.path)) s.cb({ type: "put", path: "/", data: treeGet(this.tree, s.path) === undefined ? null : clone(treeGet(this.tree, s.path)) });
        }
        if (mine) bc.postMessage({ t: "op", op });
      },
      write(type, path, data) { if (this.closed) return Promise.resolve(false); this.apply({ type, path, data: clone(data) }, true); return Promise.resolve(true); },
      put(path, data) { return this.write("put", path, data); },
      patch(path, data) { return this.write("patch", path, data); },
      del(path) { return this.write("put", path, null); },
      async get(path) { await this.ready; const v = treeGet(this.tree, path); return v === undefined ? null : clone(v); },
      listen(path, cb) {
        const s = { path, cb };
        this.ready.then(() => {
          if (this.closed) return;
          this.subs.push(s);
          cb({ type: "state", state: "open" });
          const v = treeGet(this.tree, path);
          cb({ type: "put", path: "/", data: v === undefined ? null : clone(v) });
        });
        return { close: () => { this.subs = this.subs.filter((x) => x !== s); } };
      },
      close() { this.closed = true; this.subs = []; bc.close(); },
    };
    // quem chega pergunta o estado a quem já está na sessão
    C.ready = new Promise((res) => {
      let done = false;
      const fin = () => { if (!done) { done = true; res(); } };
      bc.onmessage = (e) => {
        const m = e.data || {};
        if (m.t === "op") C.apply(m.op, false);
        else if (m.t === "hello" && Object.keys(C.tree).length) bc.postMessage({ t: "state", tree: C.tree });
        else if (m.t === "state" && !done) { C.tree = m.tree || {}; fin(); }
      };
      bc.postMessage({ t: "hello" });
      setTimeout(fin, 180);
    });
    return C;
  }
  const clone = (v) => (v == null || typeof v !== "object" ? v : JSON.parse(JSON.stringify(v)));
  /** Caminho de `full` relativo a `base` ("/" se igual); null se `full` não está dentro de `base`. */
  function relPath(base, full) {
    const b = parts(base), f = parts(full);
    if (f.length < b.length) return null;
    for (let i = 0; i < b.length; i++) if (b[i] !== f[i]) return null;
    return "/" + f.slice(b.length).join("/");
  }
  /** A gravação em `full` engole `base` (gravou num nó acima do que é ouvido)? */
  function isUnder(full, base) {
    const b = parts(base), f = parts(full);
    if (f.length >= b.length) return false;
    for (let i = 0; i < f.length; i++) if (b[i] !== f[i]) return false;
    return true;
  }

  /** Canal conforme a configuração: { kind: "firebase", url, code } ou { kind: "local", code }. */
  function channel(cfg) { return cfg.kind === "local" ? localChan(cfg) : fireChan(cfg); }

  // ------------------------------------------------------------------ vista

  /**
   * Escala e deslocamento para mostrar o retângulo `r` (pt da folha) dentro de uma área vw × vh (pixels), com folga `pad`.
   * Devolve { s (px por pt), ox, oy } tal que tela = ponto * s + o.
   */
  function fitRect(r, vw, vh, pad) {
    pad = pad || 0;
    const w = Math.max(1, r[2] - r[0]), h = Math.max(1, r[3] - r[1]);
    const s = Math.max(0.01, Math.min((vw - 2 * pad) / w, (vh - 2 * pad) / h));
    return { s, ox: (vw - w * s) / 2 - r[0] * s, oy: (vh - h * s) / 2 - r[1] * s };
  }
  /** Lista que veio do serviço: o Firebase pode devolver uma lista como objeto de chaves "0", "1", … */
  function toArr(v) {
    if (Array.isArray(v)) return v;
    if (!v || typeof v !== "object") return null;
    const ks = Object.keys(v);
    if (!ks.length || !ks.every((k) => /^\d+$/.test(k))) return null;
    const out = [];
    for (const k of ks) out[+k] = v[k];
    return out.length === ks.length ? out : null;
  }
  /** Retângulo válido dentro da folha (ou a folha inteira, se o que veio não presta). */
  function cleanRect(r, w, h) {
    r = toArr(r);
    if (!r || r.length !== 4 || !r.every((v) => v != null && isFinite(+v))) return [0, 0, w, h];
    const x0 = clamp(+r[0], 0, w), y0 = clamp(+r[1], 0, h), x1 = clamp(+r[2], 0, w), y1 = clamp(+r[3], 0, h);
    return x1 - x0 < 1 || y1 - y0 < 1 ? [0, 0, w, h] : [x0, y0, x1, y1];
  }

  return {
    VERSION, COLORS, LIMITS, SHAPES, FADE, TAG_MS, endedBy, tagBox, code, isCode, cleanName, isColor, colorFor, shapePts, drawPts, hitStroke,
    encPts, decPts, chunkKey, strokeFrom, strokesOf, strokePages, simplify, pathD, encPtr, decPtr, rgb01,
    treeGet, treeSet, treeApply, room, relPath, isUnder, channel, fireChan, localChan, fitRect, cleanRect, toArr,
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = MEET;
