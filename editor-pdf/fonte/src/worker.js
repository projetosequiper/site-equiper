/*
 * Editor de PDF · Equiper — ligação do motor com a tela
 *
 * Recebe pedidos da página por mensagens e responde quando terminam.
 * Pedidos de desenho entram numa fila com prioridade (o que está visível primeiro);
 * os demais comandos são atendidos assim que chegam, entre um desenho e outro.
 */
(function () {
  "use strict";
  if (typeof self === "undefined" || typeof self.postMessage !== "function" || typeof createEngine !== "function") return;

  let engine = null;
  const queue = [];          // pedidos de desenho pendentes
  let pumping = false;

  function transfers(r) {
    const list = [];
    if (r && r.pixels && r.pixels.buffer) list.push(r.pixels.buffer);
    if (r && r.bytes && r.bytes.buffer) list.push(r.bytes.buffer);
    return list;
  }
  function reply(id, r) { self.postMessage({ t: "res", id, r }, transfers(r)); }
  function replyError(id, err) {
    self.postMessage({ t: "res", id, e: String((err && err.message) || err), user: !!(err && err.userMessage) });
  }

  function pump() {
    pumping = false;
    if (!queue.length) return;
    let best = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].pri < queue[best].pri) best = i;
    const job = queue.splice(best, 1)[0];
    try {
      const r = job.kind === "object" ? engine.renderObject(job.a) : engine.renderRegion(job.a);
      reply(job.id, r);
    } catch (err) { replyError(job.id, err); }
    schedule();
  }
  function schedule() { if (!pumping && queue.length) { pumping = true; setTimeout(pump, 0); } }

  async function init(m) {
    // O MuPDF é carregado a partir do texto recebido da página (que já o guardou para uso sem internet).
    self.$libmupdf_wasm_Module = { wasmBinary: m.wasm, locateFile: (n) => "https://local.invalid/" + n };
    const wasmUrl = URL.createObjectURL(new Blob([m.wasmJs], { type: "text/javascript" }));
    const src = m.mupdfJs.replace(/from\s*"\.\/mupdf-wasm\.js"/, 'from "' + wasmUrl + '"');
    const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    const mupdf = await import(url);
    mupdf.setLog({
      error: (msg) => self.postMessage({ t: "log", level: "error", msg }),
      warning: (msg) => self.postMessage({ t: "log", level: "warn", msg }),
    });
    engine = createEngine(mupdf, { emit: (ev, data) => self.postMessage({ t: "event", ev, data }) });
    self.postMessage({ t: "ready", version: engine.version });
  }

  self.onmessage = (e) => {
    const m = e.data;
    if (m.t === "init") { init(m).catch((err) => self.postMessage({ t: "fatal", e: String((err && err.message) || err) })); return; }
    if (!engine) { replyError(m.id, new Error("O motor de PDF ainda não foi carregado.")); return; }
    if (m.t === "render") { queue.push(m); schedule(); return; }
    if (m.t === "cancel") {
      const drop = new Set(m.ids);
      for (let i = queue.length - 1; i >= 0; i--) {
        if (drop.has(queue[i].id)) { self.postMessage({ t: "res", id: queue[i].id, canceled: true }); queue.splice(i, 1); }
      }
      return;
    }
    if (m.t === "call") {
      try {
        const fn = engine[m.m];
        if (typeof fn !== "function") throw new Error("Comando desconhecido: " + m.m);
        reply(m.id, fn.apply(engine, m.a || []));
      } catch (err) { replyError(m.id, err); }
    }
  };
})();
