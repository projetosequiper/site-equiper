// Testes do núcleo da reunião (src/meet.js). Uso: node test/meet.test.mjs
// (precisa do EventSource do Node; se faltar, o próprio teste se chama de novo com --experimental-eventsource)
import { createRequire } from "module";
import { spawnSync } from "child_process";
import { startFake } from "./fake-rtdb.mjs";
if (typeof EventSource === "undefined" && !process.execArgv.includes("--experimental-eventsource")) {
  const r = spawnSync(process.execPath, ["--experimental-eventsource", "--no-warnings", ...process.argv.slice(1)], { stdio: "inherit" });
  process.exit(r.status == null ? 1 : r.status);
}
const require = createRequire(import.meta.url);
const M = require("../src/meet.js");

let pass = 0, failN = 0;
function ok(cond, name, extra) {
  if (cond) pass++;
  else { failN++; console.log("  ✗", name, extra !== undefined ? JSON.stringify(extra) : ""); }
}
const section = (t) => console.log("•", t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 3000)) { if (fn()) return true; await wait(15); } return false; };

section("código, nomes e cores");
{
  const a = M.code(), b = M.code();
  ok(a.length === 20 && M.isCode(a) && a !== b && /^[a-z2-9]+$/.test(a) && !/[01oil]/.test(a), "código de 20 letras fáceis de ditar, diferente a cada vez", [a, b]);
  ok(!M.isCode("curto") && !M.isCode("TEM MAIUSCULA E ESPACO!!") && !M.isCode(null) && M.isCode("abcdefghjkmnpqrstuvw"), "só aceita código do tamanho e das letras certas");
  ok(M.cleanName("  Ana   <b>Paula</b>\n ") === "Ana b Paula /b" && M.cleanName("x".repeat(60)).length === 24 && M.cleanName(null) === "", "nome limpo: sem marcação, sem quebra de linha, no máximo 24 letras", M.cleanName("  Ana   <b>Paula</b>\n "));
  ok(M.colorFor([]) === M.COLORS[0] && M.colorFor([M.COLORS[0], M.COLORS[1].toUpperCase()]) === M.COLORS[2] && M.isColor("#1F6fd6") && !M.isColor("red") && !M.isColor("#12345"), "cada convidado pega a primeira cor livre");
  const c = M.rgb01("#ff8000");
  ok(c[0] === 1 && Math.abs(c[1] - 128 / 255) < 1e-9 && c[2] === 0, "cor para o formato do editor", c);
}

section("traços");
{
  const pts = [[10, 20], [10.04, 20.06], [300.26, 41.5]];
  const txt = M.encPts(pts);
  ok(txt === "10,20 10,20.1 300.3,41.5", "pontos viram texto com uma casa decimal", txt);
  ok(JSON.stringify(M.decPts(txt)) === "[[10,20],[10,20.1],[300.3,41.5]]" && M.decPts("a,b 5,6 lixo 7").length === 1 && M.decPts(null).length === 0, "texto volta a pontos, ignorando lixo");
  ok(M.chunkKey(0) === "c000" && M.chunkKey(12) === "c012" && [M.chunkKey(10), M.chunkKey(9), M.chunkKey(100)].sort().join() === "c009,c010,c100", "os pedaços de um traço ficam em ordem");
  const tree = { strokes: { p2: {
    u1_a: { u: "u1", n: "Ana", c: "#1E8A4C", w: 2.5, k: { c001: "30,30 40,40", c000: "10,10 20,20" }, e: 1 },
    u2_b: { u: "u2", c: "vermelho", w: 9999, k: ["1,1", "2,2"] },
    vazio: { u: "u3", k: {} }, lixo: "texto",
  }, p0: { x: { u: "u1", k: { c000: "5,5" } } }, outra: 3 } };
  const s = M.strokesOf(tree, 2);
  ok(s.length === 2 && s[0].id === "u1_a" && s[0].pts.length === 4 && s[0].pts[0][0] === 10 && s[0].pts[3][0] === 40 && s[0].c === "#1e8a4c" && s[0].e === 1 && s[0].n === "Ana", "traço montado com os pedaços na ordem certa", s[0]);
  ok(s[1].c === "#1f6fd6" && s[1].w === M.LIMITS.wMax && s[1].pts.length === 2 && s[1].e === 0, "cor e espessura fora do padrão são acertadas; pedaços em lista também valem", s[1]);
  ok(M.strokePages(tree).join() === "0,2" && M.strokesOf(tree, 7).length === 0 && M.strokesOf({}, 0).length === 0, "folhas que têm traço");
  const line = []; for (let i = 0; i <= 100; i++) line.push([i, 50 + (i === 50 ? 0.1 : 0)]);
  const sq = M.simplify(line.concat([[100, 80]]), 0.25);
  ok(sq.length === 3 && sq[0][0] === 0 && sq[1][0] === 100 && sq[1][1] === 50 && sq[2][1] === 80, "tira os pontos que não mudam o desenho (reta de 100 pontos vira 2)", sq);
  ok(M.simplify([[0, 0], [5, 5]], 1).length === 2 && M.pathD([[1, 2]]) === "M1 2l0.01 0" && M.pathD([[1, 2], [3.04, 4]]) === "M1 2L3 4" && M.pathD([]) === "", "caminho do traço (um ponto só vira uma bolinha)");
  const p = M.decPtr(M.encPtr(3, 120.26, 44));
  ok(p.p === 3 && p.x === 120.3 && p.y === 44 && M.decPtr("x") === null && M.decPtr(null) === null, "apontador: folha e posição", p);
}

section("cópia local dos dados");
{
  let t = {};
  t = M.treeApply(t, { type: "put", path: "/", data: { meta: { host: "Júlio" }, users: { a: { name: "Ana" } } } });
  t = M.treeApply(t, { type: "put", path: "/users/b", data: { name: "Bia" } });
  t = M.treeApply(t, { type: "patch", path: "/users/a", data: { ptr: "0:1,2", t: 5 } });
  t = M.treeApply(t, { type: "patch", path: "/", data: { view: { p: 1 } } });
  ok(M.treeGet(t, "/users/a/ptr") === "0:1,2" && M.treeGet(t, "/users/b/name") === "Bia" && M.treeGet(t, "/view/p") === 1 && M.treeGet(t, "/meta/host") === "Júlio" && M.treeGet(t, "/nada/aqui") === undefined, "put e patch na cópia local", t);
  t = M.treeApply(t, { type: "put", path: "/users/a", data: null });
  t = M.treeApply(t, { type: "patch", path: "/users/b", data: { name: null } });
  ok(M.treeGet(t, "/users/a") === undefined && M.treeGet(t, "/users/b/name") === undefined, "gravar null apaga");
  t = M.treeApply(t, { type: "put", path: "/", data: null });
  ok(JSON.stringify(t) === "{}" && M.treeSet({}, "/a/b", null) && JSON.stringify(M.treeSet({}, "/a/b", null)) === "{}", "apagar a raiz esvazia; apagar o que não existe não cria nada");
  ok(M.relPath("/users", "/users/a/ptr") === "/a/ptr" && M.relPath("/users", "/users") === "/" && M.relPath("/users", "/meta") === null && M.relPath("/", "/x") === "/x" && M.isUnder("/", "/users") && M.isUnder("/users", "/users/a") && !M.isUnder("/users/a", "/users"), "caminho relativo");
  const f = M.fitRect([100, 50, 300, 150], 800, 600, 0);
  ok(f.s === 4 && f.ox === -400 && f.oy === -100 && Math.abs(100 * f.s + f.ox) < 1e-9 && Math.abs(300 * f.s + f.ox - 800) < 1e-9 && Math.abs(50 * f.s + f.oy - 100) < 1e-9 && Math.abs(150 * f.s + f.oy - 500) < 1e-9, "encaixe da parte visível na tela do convidado", f);
  ok(M.cleanRect([10, 10, 50, 60], 100, 100).join() === "10,10,50,60" && M.cleanRect([-5, 0, 500, 60], 100, 100).join() === "0,0,100,60" && M.cleanRect("x", 100, 80).join() === "0,0,100,80" && M.cleanRect([5, 5, 5, 5], 100, 80).join() === "0,0,100,80" && M.cleanRect({ 0: 10, 1: 10, 2: 50, 3: 60 }, 100, 100).join() === "10,10,50,60" && M.toArr({ 0: "a", 2: "c" }) === null && M.toArr("x") === null, "retângulo sempre dentro da folha (também quando o serviço devolve a lista como objeto)");
}

section("canal local (abas do mesmo navegador)");
{
  const code = M.code();
  const host = M.channel({ kind: "local", code }), rh = M.room();
  await host.put("/meta", { host: "Júlio", draw: true });
  rh.attach(host, "/users", "/users");
  const guest = M.channel({ kind: "local", code }), rg = M.room();
  rg.attach(guest, "/", "");
  ok(await until(() => rg.get("/meta/host") === "Júlio"), "quem chega depois recebe o que já existia", rg.tree);
  await guest.put("/users/u1", { name: "Ana", color: "#1e8a4c" });
  await guest.patch("/users/u1", { ptr: "0:5,5" });
  ok(await until(() => rh.get("/users/u1/ptr") === "0:5,5") && rh.get("/meta") === undefined, "o apresentador ouve só os convidados (não recebe o resto)", rh.tree);
  await host.patch("/meta", { draw: false });
  ok(await until(() => rg.get("/meta/draw") === false && rg.get("/meta/host") === "Júlio"), "patch muda só o que veio");
  await host.del("/users");
  ok(await until(() => rg.get("/users") === undefined) && rh.get("/users") == null, "apagar um nó acima chega a quem ouve dentro dele", [rg.tree, rh.tree]);
  ok((await guest.get("/meta/host")) === "Júlio" && (await guest.get("/nada")) === null, "leitura avulsa");
  host.close(); guest.close();
}

section("canal Firebase (API REST) contra o servidor de teste");
{
  const fake = await startFake(9917);
  const code = M.code(), errs = [];
  const host = M.channel({ kind: "firebase", url: fake.url + "/", code, onError: (k) => errs.push(k) });
  ok(!(await host.put("/users/x", { name: "cedo" })) && errs.includes("denied"), "antes de existir o cabeçalho, as regras recusam gravar", errs);
  ok(await host.put("/meta", { v: 1, host: "Júlio", draw: true }), "o apresentador cria a sessão");
  const guest = M.channel({ kind: "firebase", url: fake.url, code }), rg = M.room(), states = [];
  rg.on((p, ev) => { if (ev && ev.type === "state") states.push(ev.state); });
  rg.attach(guest, "/", "");
  ok(await until(() => rg.get("/meta/host") === "Júlio") && states.includes("open"), "o convidado recebe a sessão pelo fluxo de eventos", [rg.tree, states]);
  const rh = M.room();
  rh.attach(host, "/strokes", "/strokes");
  // um traço em pedaços, como a página do convidado manda
  const base = "/strokes/p0/u1_a";
  await guest.put(base, { u: "u1", n: "Ana", c: "#1e8a4c", w: 2, k: { c000: "10,10 20,20" } });
  await guest.put(base + "/k/c001", "30,30");
  await guest.patch(base, { e: 1 });
  ok(await until(() => { const s = M.strokesOf(rh.tree, 0)[0]; return s && s.pts.length === 3 && s.e === 1; }), "o traço chega ao apresentador inteiro e na ordem", rh.tree);
  ok(M.strokesOf(rg.tree, 0).length === 1, "quem escreveu também recebe de volta (é assim no Firebase)");
  // gravações seguidas no mesmo caminho: vale a mais nova; nada chega fora de ordem
  fake.delay = 40;
  const n0 = fake.log.length;
  for (let i = 1; i <= 12; i++) host.put("/view", { p: 0, q: i });
  ok(await until(() => rg.get("/view/q") === 12, 4000) && fake.log.length - n0 <= 3, "12 mudanças de vista seguidas viram poucas gravações e termina na última", [rg.get("/view"), fake.log.length - n0]);
  fake.delay = 0;
  ok(fake.log.every((l) => l.method !== "POST") && (await guest.get("/meta/host")) === "Júlio", "as gravações chegam como PUT, PATCH e DELETE; leitura avulsa funciona");
  // encerrar: o conteúdo primeiro, o cabeçalho por último; depois disso ninguém grava mais
  ok(!(await host.del("/")), "apagar a sessão de uma vez é recusado pelas regras (por isso apaga por partes)");
  for (const p of ["/view", "/strokes", "/users"]) await host.del(p);
  ok(await host.del("/meta"), "apaga o cabeçalho por último");
  ok(await until(() => rg.get("/meta") === undefined && M.strokesOf(rg.tree, 0).length === 0), "o convidado vê a sessão sumir", rg.tree);
  ok(!(await guest.patch("/users/u1", { t: 1 })) && JSON.stringify(fake.tree) === "{}", "gravação atrasada de um convidado é recusada: não sobra nada no serviço", fake.tree);
  ok(!(await host.patch("/meta", { hb: 5 })) && !(await host.put("/meta", { end: 1 })) && JSON.stringify(fake.tree) === "{}", "batida ou aviso de fim atrasados não recriam um cabeçalho fantasma", fake.tree);
  // o fluxo cai e volta sozinho, trazendo o estado atual
  await host.put("/meta", { v: 1, host: "Júlio" });
  const g2 = M.channel({ kind: "firebase", url: fake.url, code }), r2 = M.room(), st2 = [];
  r2.on((p, ev) => { if (ev && ev.type === "state") st2.push(ev.state); });
  r2.attach(g2, "/", "");
  await until(() => r2.get("/meta/host") === "Júlio");
  for (const st of fake.streams) st.res.destroy();
  await host.patch("/meta", { draw: false });
  ok(await until(() => r2.get("/meta/draw") === false, 9000) && st2.includes("retry"), "caiu a ligação: reconecta sozinho e recebe o que mudou", [r2.tree, st2]);
  host.close(); guest.close(); g2.close();
  await fake.stop();
}

// ------------------------------------------------------------------ 3.47: formas, caneta que some, borracha
{
  const near = (a, b) => Math.abs(a - b) < 0.05;
  const r = M.shapePts("r", [10, 20], [110, 70], 2);
  ok(r.length === 5 && r[0].join() === "10,20" && r[2].join() === "110,70" && r[4].join() === "10,20", "retângulo: quatro cantos e fecha", r);
  const o = M.shapePts("o", [0, 0], [100, 40], 2);
  ok(o.length === 49 && near(o[0][0], 100) && near(o[0][1], 20) && near(o[12][0], 50) && near(o[12][1], 40) && near(o[48][0], 100), "elipse: 48 trechos em volta do centro", [o[0], o[12]]);
  const a = M.shapePts("a", [0, 0], [100, 0], 2);
  ok(a.length === 5 && a[1].join() === "100,0" && a[2][0] < 100 && a[2][1] < 0 && a[4][1] > 0 && near(a[2][0], a[4][0]), "seta: a linha e as duas pontas da cabeça", a);
  ok(M.shapePts("a", [5, 5], [5, 5], 2).length === 2 && M.shapePts("l", [1, 2], [3, 4], 1).join() === "1,2,3,4", "linha: as duas pontas; seta sem comprimento não quebra");
  const s = M.strokeFrom("x1", { u: "u1", n: "Ana", c: "#1e8a4c", w: 2, t: "r", x: 1, e: 1, k: { c000: "10,20 110,70" } });
  ok(s.t === "r" && s.x === 1 && M.drawPts(s).length === 5, "o risco guarda o tipo da forma e a marca de caneta que some", s);
  ok(M.strokeFrom("x2", { u: "u1", t: "zz", k: { c000: "1,1 2,2" } }).t === "" && M.strokeFrom("x3", { u: "u1", k: { c000: "1,1 2,2" } }).x === 0, "tipo desconhecido vira mão livre; sem marca, o risco fica");
  ok(M.hitStroke(s, 60, 20.5, 1) && M.hitStroke(s, 110, 45, 1) && !M.hitStroke(s, 60, 45, 1) && !M.hitStroke(s, 60, 15, 1), "borracha: pega a borda do retângulo, não o miolo nem fora");
  const free = { t: "", w: 3, pts: [[0, 0], [50, 0], [50, 50]] };
  ok(M.hitStroke(free, 25, 2, 1) && M.hitStroke(free, 51, 30, 1) && !M.hitStroke(free, 25, 25, 1) && M.hitStroke({ t: "", w: 4, pts: [[5, 5]] }, 6, 6, 1) && !M.hitStroke({ t: "", w: 4, pts: [[5, 5]] }, 12, 12, 1), "borracha: risco à mão livre e ponto solto");
  ok(M.FADE.hold > 1000 && M.FADE.fade > 500 && Object.keys(M.SHAPES).join("") === "laro", "tempos da caneta que some e formas disponíveis");
  // nome de quem acabou de riscar
  const eb = (p, type, data) => M.endedBy(p, { type, data });
  ok(JSON.stringify(eb("/strokes/p2/u1_abc", "patch", { e: 1 })) === '{"page":2,"id":"u1_abc"}' && JSON.stringify(eb("/strokes/p0/x/e", "put", 1)) === '{"page":0,"id":"x"}', "risco terminado: reconhece a marca chegando como patch no risco ou como put em /e");
  ok(!eb("/", "put", { strokes: { p0: { a: { e: 1 } } } }) && !eb("/strokes/p0/a", "put", { u: "u", e: 1, k: {} }) && !eb("/strokes/p0/a/k/c001", "put", "1,1") && !eb("/strokes/p0/a", "patch", { w: 2 }) && !eb("/strokes/p0/a/e", "put", null) && !eb("/users/u1", "patch", { e: 1 }),
    "a carga inicial, os pedaços do risco e outros dados não contam como risco terminado");
  const tb = M.tagBox(100, 100, 40, 0.5, 600, 800), tr = M.tagBox(590, 100, 40, 0.5, 600, 800), tt = M.tagBox(100, 3, 40, 0.5, 600, 800);
  ok(tb.x > 100 && tb.y + tb.h < 100 && tb.w === 27 && tb.h === 10 && tr.x + tr.w < 590 && tt.y > 3 && M.TAG_MS === 2000, "etiqueta do nome: à direita e acima do ponto; vira para a esquerda ou para baixo perto da borda; 2 segundos", [tb, tr, tt]);
}

console.log(`\n${pass} ok, ${failN} falhas`);
process.exit(failN ? 1 : 0);
