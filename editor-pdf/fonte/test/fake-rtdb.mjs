// Servidor de teste que imita o Firebase Realtime Database pela API REST (o que o programa usa): GET, PUT, PATCH, DELETE,
// POST com x-http-method-override, e a leitura contínua por EventSource (eventos put, patch, keep-alive, cancel).
// Imita também as regras de acesso previstas para o projeto das reuniões:
//   /r/<código de 20 letras ou mais>  leitura liberada; gravar só dentro dela: em meta sempre; no resto só enquanto meta existir;
//   gravar na própria /r/<código> (ou acima) é recusado; o cabeçalho (meta) só é aceito se ficar com v e host.
// Uso: const fake = await startFake(porta); … await fake.stop();   ·   fake.tree, fake.log, fake.delay (ms de atraso)
import http from "http";

export function startFake(port) {
  const F = { tree: {}, streams: new Set(), log: [], delay: 0, denied: 0, server: null };
  const parts = (p) => p.split("/").filter(Boolean).map(decodeURIComponent);
  const get = (ks) => { let n = F.tree; for (const k of ks) { if (n == null || typeof n !== "object") return null; n = n[k]; } return n === undefined ? null : n; };
  const clean = (v) => {                       // o Firebase não guarda null nem objeto vazio
    if (v == null) return null;
    if (typeof v !== "object") return v;
    const o = Array.isArray(v) ? {} : {};
    for (const k of Object.keys(v)) { const c = clean(v[k]); if (c != null) o[k] = c; }
    return Object.keys(o).length ? o : null;
  };
  const set = (ks, v) => {
    v = clean(v);
    if (!ks.length) { F.tree = v || {}; return; }
    if (v == null) {
      const chain = [F.tree];
      for (let i = 0; i < ks.length - 1; i++) { const n = chain[i][ks[i]]; if (n == null || typeof n !== "object") return; chain.push(n); }
      delete chain[chain.length - 1][ks[ks.length - 1]];
      for (let i = chain.length - 1; i > 0; i--) if (!Object.keys(chain[i]).length) delete chain[i - 1][ks[i - 1]]; else break;
      return;
    }
    let n = F.tree;
    for (let i = 0; i < ks.length - 1; i++) { if (n[ks[i]] == null || typeof n[ks[i]] !== "object") n[ks[i]] = {}; n = n[ks[i]]; }
    n[ks[ks.length - 1]] = v;
  };
  const canRead = (ks) => ks[0] === "r" && ks.length >= 2 && ks[1].length >= 20;
  const canWrite = (ks) => canRead(ks) && ks.length >= 3 && (ks[2] === "meta" || get(["r", ks[1], "meta"]) != null);
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS", "Access-Control-Allow-Headers": "*", "Cache-Control": "no-cache" };
  const rel = (base, full) => { if (full.length < base.length) return null; for (let i = 0; i < base.length; i++) if (base[i] !== full[i]) return null; return "/" + full.slice(base.length).join("/"); };
  const send = (st, event, data) => { try { st.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch (e) { /* fechou */ } };
  const notify = (ks, type, data) => {
    for (const st of F.streams) {
      const r = rel(st.ks, ks);
      if (r != null) send(st, type, { path: r, data });
      else if (rel(ks, st.ks) != null) send(st, "put", { path: "/", data: get(st.ks) });
    }
  };
  F.server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    if (req.method === "OPTIONS") { res.writeHead(204, cors); res.end(); return; }
    if (!u.pathname.endsWith(".json")) { res.writeHead(404, cors); res.end("{}"); return; }
    const ks = parts(u.pathname.slice(0, -5));
    const method = (req.method === "POST" && u.searchParams.get("x-http-method-override")) || req.method;
    const deny = () => { F.denied++; res.writeHead(401, Object.assign({ "Content-Type": "application/json" }, cors)); res.end('{"error":"Permission denied"}'); };
    if (method === "GET") {
      if (!canRead(ks)) { deny(); return; }
      if ((req.headers.accept || "").includes("text/event-stream")) {
        res.writeHead(200, Object.assign({ "Content-Type": "text/event-stream", Connection: "keep-alive" }, cors));
        const st = { ks, res };
        F.streams.add(st);
        send(st, "put", { path: "/", data: get(ks) });
        const ka = setInterval(() => send(st, "keep-alive", null), 15000);
        req.on("close", () => { clearInterval(ka); F.streams.delete(st); });
        return;
      }
      res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, cors)); res.end(JSON.stringify(get(ks)));
      return;
    }
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => setTimeout(() => {
      let data = null;
      try { data = body ? JSON.parse(body) : null; } catch (e) { res.writeHead(400, cors); res.end('{"error":"Invalid data"}'); return; }
      if (!canWrite(ks)) { deny(); return; }
      // validação do cabeçalho (como a regra .validate): depois da gravação, meta tem de ter v e host — a não ser que esteja sendo apagado
      if (ks[2] === "meta" && method !== "DELETE" && !(ks.length === 3 && method === "PUT" && data == null)) {
        const cur = get(["r", ks[1], "meta"]) || {};
        let next = cur;
        if (ks.length === 3) next = method === "PATCH" ? Object.assign({}, cur, data) : data;
        else if (ks.length === 4) { next = Object.assign({}, cur); if (data == null) delete next[ks[3]]; else next[ks[3]] = data; }
        if (!next || typeof next !== "object" || next.v == null || next.host == null) { deny(); return; }
      }
      F.log.push({ method, path: "/" + ks.join("/"), bytes: body.length });
      if (method === "PUT") { set(ks, data); notify(ks, "put", clean(data)); }
      else if (method === "DELETE") { set(ks, null); notify(ks, "put", null); data = null; }
      else if (method === "PATCH") { if (data && typeof data === "object") for (const k of Object.keys(data)) set(ks.concat(k), data[k]); notify(ks, "patch", data); }
      else if (method === "POST") { const name = "-N" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); set(ks.concat(name), data); notify(ks.concat(name), "put", clean(data)); data = { name }; }
      else { res.writeHead(405, cors); res.end("{}"); return; }
      res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, cors)); res.end(JSON.stringify(data));
    }, F.delay));
  });
  F.stop = () => new Promise((r) => { for (const st of F.streams) st.res.end(); F.server.closeAllConnections && F.server.closeAllConnections(); F.server.close(() => r()); });
  F.url = "http://localhost:" + port;
  return new Promise((resolve) => F.server.listen(port, "127.0.0.1", () => resolve(F)));
}

// direto pela linha de comando: node test/fake-rtdb.mjs 9911
if (process.argv[1] && process.argv[1].endsWith("fake-rtdb.mjs")) {
  const port = +process.argv[2] || 9911;
  startFake(port).then((f) => console.log("Firebase de teste em " + f.url));
}
