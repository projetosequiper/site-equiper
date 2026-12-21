// Testes da água quente (rede e simulação). Uso: node test/aqua.test.mjs
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const A = require("../src/aqua.js");

let pass = 0, failN = 0;
function ok(cond, name, extra) {
  if (cond) pass++;
  else { failN++; console.log("  ✗", name, extra !== undefined ? JSON.stringify(extra) : ""); }
}
const section = (t) => console.log("•", t);
const MPP = 25.4 / 72 * 50 / 1000;   // 1:50

/** O banheiro do exemplo: boiler, aquecedor, ida 28 até o lavatório e 22 até a ducha, retorno 22 com bomba. */
function exemplo(opt) {
  opt = opt || {};
  const m = A.empty(MPP);
  m.eq.push(Object.assign(A.newEq("boilerV", [1000, 170]), { id: "bl" }));
  m.eq.push(Object.assign(A.newEq("aquecedor", [1064, 170]), { id: "aq" }));
  m.eq.push(Object.assign(A.newEq("lavatorio", [872, 420]), { id: "lv" }));
  m.eq.push(Object.assign(A.newEq("ducha", [852, 610]), { id: "du" }));
  const mat = opt.mat || "cpvc", d28 = mat === "cpvc" ? 28 : 32, d22 = mat === "cpvc" ? 22 : 25;
  m.pipes.push({ id: "p1", role: "ida", mat, d: d28, pts: [[1000, 170], [1000, 300], [872, 300], [872, 420]] });
  m.pipes.push({ id: "p2", role: "ida", mat, d: d22, pts: [[872, 420], [872, 610], [852, 610]] });
  if (opt.ret !== false) {
    m.pipes.push({ id: "r1", role: "ret", mat, d: d22, pts: [[852, 610], [892, 622], [892, 312], [1016, 312], [1016, 190], [1008, 176]] });
    if (opt.pump !== false) m.eq.push(Object.assign(A.newEq("bomba", [1016, 240]), { id: "bb" }));
  }
  return m;
}

section("tubos");
{
  ok(A.dims("cpvc", 28).di === 23.4 && A.dims("cpvc", 22).di === 18 && A.dims("cpvc", 15).di === 12.3, "CPVC: diâmetro interno 23,4 / 18,0 / 12,3", [A.dims("cpvc", 28), A.dims("cpvc", 22)]);
  ok(A.dims("ppr20", 32).di === 23.2 && A.dims("ppr20", 25).di === 18 && A.dims("ppr25", 25).di === 16.6, "PPR PN20 32 → 23,2; 25 → 18,0; PN25 25 → 16,6");
  ok(A.equiv("ppr20", 28, "cpvc") === 32 && A.equiv("ppr20", 22, "cpvc") === 25 && A.equiv("cpvc", 32, "ppr20") === 28, "equivalência 28 ↔ 32 e 22 → 25");
  ok(A.dims("cpvc", 99).d === 28, "bitola desconhecida cai na padrão");
}

section("rede");
{
  const an = A.analyze(exemplo());
  ok(an.source && an.source.id === "bl", "fonte é o boiler (não o aquecedor)", an.source && an.source.id);
  ok(an.ring === true && an.pump && an.pump.id === "bb", "anel de circulação com a bomba no retorno", { ring: an.ring, issues: an.issues });
  const du = an.points.find((p) => p.eq.id === "du"), lv = an.points.find((p) => p.eq.id === "lv");
  ok(du.ok && lv.ok, "ducha e lavatório ligados", [du.issue, lv.issue]);
  const L = 128 + 130 + 120 + 190 + 20;
  ok(Math.abs(du.L - L * MPP) < 1e-6, "comprimento até a ducha", [du.L, L * MPP]);
  const V = Math.PI * 0.0234 ** 2 / 4 * (130 + 128 + 120) * MPP * 1000 + Math.PI * 0.018 ** 2 / 4 * (190 + 20) * MPP * 1000;
  ok(Math.abs(du.V - V) < 1e-6, "volume de água até a ducha", [du.V, V]);
  ok(du.Vdead < 1e-9, "ducha no fim do anel: sem trecho morto", du.Vdead);
  ok(lv.pieces.every((pc) => pc.ring), "lavatório no caminho do anel");
  ok(an.issues.length === 0, "sem avisos", an.issues);
  const an2 = A.analyze(exemplo({ pump: false }));
  ok(!an2.ring && an2.issues.some((s) => /bomba/.test(s)), "sem bomba: sem circulação e com aviso", an2.issues);
  const an3 = A.analyze(exemplo({ ret: false }));
  ok(!an3.ring && an3.points.every((p) => p.ok && Math.abs(p.Vdead - p.V) < 1e-9), "sem retorno: todo o caminho é trecho morto");
  // retorno saindo do meio (no lavatório): a ducha fica com trecho morto de 22
  const m4 = exemplo();
  m4.pipes.find((p) => p.id === "r1").pts = [[872, 420], [892, 420], [892, 312], [1016, 312], [1016, 190], [1008, 176]];
  const an4 = A.analyze(m4), du4 = an4.points.find((p) => p.eq.id === "du");
  ok(an4.ring && Math.abs(du4.Vdead - Math.PI * 0.018 ** 2 / 4 * 210 * MPP * 1000) < 1e-6, "retorno no lavatório: trecho morto = o 22 até a ducha", [du4.Vdead, an4.issues]);
  // ducha longe do tubo
  const m5 = exemplo(); m5.eq.find((e) => e.id === "du").p = [700, 700];
  ok(!A.analyze(m5).points.find((p) => p.eq.id === "du").ok, "ducha longe do tubo: não liga");
  // tubo começando no meio de outro (T)
  const m6 = exemplo({ ret: false });
  m6.eq.push(Object.assign(A.newEq("pia", [700, 300]), { id: "pi" }));
  m6.pipes.push({ id: "p3", role: "ida", mat: "cpvc", d: 22, pts: [[940, 300], [940, 250], [700, 250], [700, 300]] });
  const pi6 = A.analyze(m6).points.find((p) => p.eq.id === "pi");
  ok(pi6.ok && Math.abs(pi6.L - (130 + 60 + 50 + 240 + 50) * MPP) < 1e-6, "ramal em T no meio do tubo", [pi6.issue, pi6.L / MPP]);
  // sem fonte
  const m7 = exemplo(); m7.eq = m7.eq.filter((e) => e.type !== "boilerV" && e.type !== "aquecedor");
  ok(A.analyze(m7).issues.some((s) => /boiler/.test(s)), "sem boiler: aviso");
}

section("rede: ligações com folga (desenho à mão)");
{
  // ida começa na borda do boiler e o retorno termina no centro dele
  const m1 = exemplo();
  m1.pipes.find((p) => p.id === "p1").pts[0] = [1000, 184];
  m1.pipes.find((p) => p.id === "r1").pts = [[852, 610], [892, 622], [892, 312], [1016, 312], [1016, 190], [1000, 170]];
  const a1 = A.analyze(m1);
  ok(a1.source && a1.source.id === "bl" && a1.ring, "retorno no centro do boiler, ida na borda: liga e circula", a1.issues);
  // retorno começando 3 pt fora da ponta da ida
  const m2 = exemplo();
  m2.pipes.find((p) => p.id === "r1").pts[0] = [855, 612];
  ok(A.analyze(m2).ring, "retorno começando perto da ponta da ida", A.analyze(m2).issues);
  // retorno começando no centro da ducha, que está ao lado do meio do tubo
  const m3 = exemplo();
  m3.pipes.find((p) => p.id === "p2").pts = [[872, 420], [872, 640]];
  m3.eq.find((e) => e.id === "du").p = [877, 600];
  m3.pipes.find((p) => p.id === "r1").pts[0] = [877, 600];
  const a3 = A.analyze(m3);
  ok(a3.ring && a3.points.find((p) => p.eq.id === "du").ok, "retorno saindo da ducha ao lado do tubo", a3.issues);
  // bomba fora do retorno: ainda circula
  const m4 = exemplo(); m4.eq.find((e) => e.id === "bb").p = [1100, 260];
  const a4 = A.analyze(m4);
  ok(a4.ring && a4.pump && a4.pump.id === "bb", "bomba fora do retorno: circula assim mesmo", a4.issues);
  // retorno terminando no aquecedor (apoio do boiler)
  const m5 = exemplo();
  m5.pipes.find((p) => p.id === "r1").pts = [[852, 610], [892, 622], [892, 312], [1064, 312], [1064, 176]];
  ok(A.analyze(m5).ring, "retorno voltando pelo aquecedor", A.analyze(m5).issues);
  // retorno desenhado como ida: aviso
  const m6 = exemplo({ pump: false }); m6.pipes.find((p) => p.id === "r1").role = "ida";
  const a6 = A.analyze(m6);
  ok(!a6.ring && a6.issues.some((t) => /fecham um anel/.test(t)), "retorno marcado como ida: avisa", a6.issues);
  // só a bomba, sem retorno
  const m7 = exemplo({ ret: false }); m7.eq.push(A.newEq("bomba", [1016, 240]));
  ok(A.analyze(m7).issues.some((t) => /falta o tubo de retorno/.test(t)), "bomba sem retorno: avisa");
}

section("equipamentos em tamanho real");
{
  const mk = (mpp, type, extra) => { const m = A.empty(mpp), e = A.newEq(type, [100, 100], 0, extra); m.eq.push(e); return { m, e }; };
  const a = mk(MPP, "boilerV", { vol: 1000 }), h = A.eqHalf(a.m, a.e);
  ok(Math.abs(h[1] * 2 * MPP * 1000 - 840) < 0.5, "boiler vertical 1000 L: Ø 840 mm na escala", h[1] * 2 * MPP * 1000);
  const b = mk(MPP * 2, "boilerV", { vol: 1000 }), h2 = A.eqHalf(b.m, b.e);
  ok(Math.abs(h2[1] - h[1] / 2) < 1e-9, "calibrar a escala muda o tamanho do desenho");
  const c = mk(MPP, "boilerH", { vol: 500 }), hc = A.eqHalf(c.m, c.e);
  ok(Math.abs(hc[0] * 2 * MPP * 1000 - 1745) < 0.5, "boiler horizontal 500 L: 1745 mm tubo a tubo", hc[0] * 2 * MPP * 1000);
  const d = mk(MPP, "aquecedor", { model: "grande" }), hd = A.eqHalf(d.m, d.e);
  ok(Math.abs(hd[0] * 2 * MPP * 1000 - 470) < 0.5 && Math.abs(hd[1] * 2 * MPP * 1000 - 276) < 0.5, "aquecedor grande 47 × 27,6 cm", hd.map((v) => v * 2 * MPP * 1000));
  const e = mk(MPP, "aquecedor", {}); e.e.rot = 90; const he = A.eqHalf(e.m, e.e);
  ok(Math.abs(he[1] * 2 * MPP * 1000 - 350) < 0.5, "aquecedor normal girado 90°: 35 cm na vertical", he[1] * 2 * MPP * 1000);
  ok(A.boilerSize(250).vol === 200 || A.boilerSize(250).vol === 300, "volume fora da linha vai para o mais perto");
  ok(A.norm({ eq: [{ type: "boilerV", p: [0, 0], vol: 330 }] }).eq[0].vol === 300, "volume antigo vira o da linha Solis");
}

section("física");
{
  // esfriamento: CPVC 28 sem isolamento ~ 1 h de constante de tempo; com isolamento bem mais
  const tau = A.coolTau({ mat: "cpvc", d: 28 }), tauI = A.coolTau({ mat: "cpvc", d: 28, ins: true });
  ok(tau > 2400 && tau < 4800, "CPVC 28 esfria com constante de ~1 h", tau);
  ok(tauI > tau * 1.8, "isolado esfria bem mais devagar", [tau, tauI]);
  // vazão: cresce com a pressão; perda de carga pequena em 10 m de 28/22
  const an = A.analyze(exemplo()), pcs = an.points.find((p) => p.eq.id === "du").pieces;
  const f12 = A.solveFlow(pcs, 12, 10, 12), f25 = A.solveFlow(pcs, 12, 10, 25);
  ok(f12.q > 0.2 && f12.q < 0.23 && f12.hf > 0.05 && f12.hf < 1, "12 mca: ~13 L/min, perda < 1 mca", f12);
  ok(f25.q > f12.q * 1.35, "com 25 mca a vazão sobe", [f12.q, f25.q]);
  ok(A.solveFlow(pcs, 12, 10, 0).q === 0, "sem pressão, sem vazão");
}

section("simulação");
{
  const m = exemplo({ ret: false }), an = A.analyze(m);
  const idx = an.points.findIndex((p) => p.eq.id === "du"), pt = an.points[idx];
  const sim = A.makeSim(m, an, idx, { circ: false, press: false }).reset(2);
  ok(sim.out < 30, "2 h parado: a água da ducha está fria", sim.out);
  const th = sim.timeToHot();
  const plug = pt.V / sim.flow.q;
  ok(th.t > plug * 0.98 && th.t < plug * 1.4, "água quente chega pouco depois de empurrar a água do tubo", [th.t, plug]);
  ok(Math.abs(th.wasted - th.t * sim.flow.q) < 1e-9 && th.wasted > pt.V * 0.98, "água jogada fora ≥ volume do tubo", [th.wasted, pt.V]);
  const simP = A.makeSim(m, an, idx, { circ: false, press: true }).reset(2), thP = simP.timeToHot();
  ok(thP.t < th.t * 0.85, "com pressurização chega antes", [th.t, thP.t]);
  const sim0 = A.makeSim(m, an, idx, { circ: false, press: false }).reset(0), th0 = sim0.timeToHot();
  ok(th0.t === 0, "logo depois de um banho: já está quente", th0.t);
  // passo a passo, igual à apresentação
  const s2 = A.makeSim(m, an, idx, { circ: false, press: false }).reset(2);
  let tHot = null;
  for (let k = 0; k < 4000 && tHot == null; k++) { s2.advance(0.05); if (s2.out >= 38) tHot = s2.t; }
  ok(tHot != null && Math.abs(tHot - th.t) < 0.2, "avançar aos poucos dá o mesmo tempo", [tHot, th.t]);
  // com circulação
  const mc = exemplo(), anc = A.analyze(mc), ic = anc.points.findIndex((p) => p.eq.id === "du");
  const sc = A.makeSim(mc, anc, ic, { circ: true, press: false }).reset(8), tc = sc.timeToHot();
  ok(tc.t != null && tc.t < 1.5, "com circulação, ducha no anel: quase na hora", tc.t);
  const sn = A.makeSim(mc, anc, ic, { circ: false, press: false }).reset(8), tn = sn.timeToHot();
  ok(tn.t > 15, "sem circulação, 8 h parado: espera", tn.t);
  // aquecedor de passagem sem boiler: tempo de acender soma
  const ma = exemplo({ ret: false }); ma.eq = ma.eq.filter((e) => e.type !== "boilerV"); ma.eq.find((e) => e.type === "aquecedor").p = [1000, 170];
  const ana = A.analyze(ma), ia = ana.points.findIndex((p) => p.eq.id === "du");
  ok(ana.source && ana.source.type === "aquecedor", "sem boiler, a fonte é o aquecedor");
  const sa = A.makeSim(ma, ana, ia, { circ: false, press: false }).reset(2), ta = sa.timeToHot();
  ok(ta.t > th.t + 2, "aquecedor de passagem: soma o tempo de acender", [ta.t, th.t]);
  // PPR do mesmo tamanho interno: tempo parecido
  const mp = exemplo({ ret: false, mat: "ppr20" }), anp = A.analyze(mp), ip = anp.points.findIndex((p) => p.eq.id === "du");
  const tp = A.makeSim(mp, anp, ip, { circ: false, press: false }).reset(2).timeToHot();
  ok(Math.abs(tp.t - th.t) / th.t < 0.1, "PPR 32/25 dá tempo parecido com CPVC 28/22", [tp.t, th.t]);
}

section("resultados");
{
  const r = A.results(exemplo());
  const du = r.points.find((p) => p.eq.id === "du");
  ok(du.ok && du.scen.sp && du.scen.sP && du.scen.cp && du.scen.cP, "quatro cenários", Object.keys(du.scen));
  ok(du.scen.cp.t < du.scen.sp.t && du.scen.sP.t < du.scen.sp.t, "circulação e pressurização reduzem a espera", du.scen);
  ok(du.vel.length === 2 && du.vel[0].d === 28 && du.vel[1].d === 22 && du.vel[1].v > du.vel[0].v, "velocidade no 28 e no 22", du.vel);
  ok(du.boilerMin > 20 && du.boilerMin < 60, "rendimento do boiler em minutos de banho", du.boilerMin);
  const r2 = A.results(exemplo({ ret: false }));
  ok(!r2.points[0].scen.cp, "sem retorno, sem cenário com circulação");
}

section("desenho");
{
  const g = A.geom(exemplo());
  ok(g.rect && g.items.length > 10, "itens do desenho", g.items.length);
  ok(g.texts.some((t) => /^AQ 28 · /.test(t.s)) && g.texts.some((t) => /^AQ 22 · 3,70 m$/.test(t.s)) && g.texts.some((t) => /^RET 22 · /.test(t.s)), "etiquetas dos tubos", g.texts.map((t) => t.s));
  ok(g.texts.some((t) => t.s === "Boiler 200 L") && g.texts.some((t) => t.s === "Ducha 1") && g.texts.some((t) => t.s === "Lavatório 1"), "etiquetas dos equipamentos (pontos de uso numerados)", g.texts.map((t) => t.s));
  const svg = A.svg(g);
  ok(/<polyline/.test(svg) && /Boiler 200 L/.test(svg), "SVG da prévia");
  const mv = A.moveAll(exemplo(), 10, -5);
  ok(mv.eq[0].p[0] === 1010 && mv.pipes[0].pts[0][1] === 165, "mover tudo");
  const h = A.hit(exemplo(), [1000, 172], 6);
  ok(h && h.kind === "eq" && h.id === "bl", "clicar no boiler", h);
  const h2 = A.hit(exemplo(), [936, 301], 6);
  ok(h2 && h2.kind === "pipe" && h2.id === "p1" && h2.seg === 2, "clicar no tubo", h2);
  ok(A.dashed([[0, 0], [20, 0]], 4, 2).length === 4, "tracejado do retorno");
}


section("pontos de uso numerados (3.33)");
{
  // circuito antigo, sem números: cada tipo começa no 1, na ordem em que foram postos
  const m = exemplo();
  m.eq.push(Object.assign(A.newEq("ducha", [700, 610]), { id: "du2" }), Object.assign(A.newEq("ducha", [600, 610]), { id: "du3" }));
  const n = A.norm(JSON.parse(JSON.stringify(m)));
  const num = (id) => n.eq.find((e) => e.id === id).n;
  ok(num("du") === 1 && num("du2") === 2 && num("du3") === 3 && num("lv") === 1, "Ducha 1, 2, 3 e Lavatório 1", n.eq.map((e) => e.type + ":" + e.n));
  ok(n.eq.find((e) => e.id === "bl").n == null, "boiler e bomba não levam número");
  ok(A.eqName(n.eq.find((e) => e.id === "du2")) === "Ducha 2" && A.eqName(n.eq.find((e) => e.id === "lv"), true) === "Lavatório 1", "nome com o número");
  ok(A.nextNum(n, "ducha") === 4 && A.nextNum(n, "pia") === 1, "próximo número livre", [A.nextNum(n, "ducha"), A.nextNum(n, "pia")]);
  // apagou a Ducha 2: a próxima ocupa o 2; números repetidos são corrigidos
  const m2 = JSON.parse(JSON.stringify(n)); m2.eq = m2.eq.filter((e) => e.id !== "du2");
  ok(A.nextNum(m2, "ducha") === 2, "a próxima ducha ocupa o número que ficou livre");
  m2.eq.find((e) => e.id === "du3").n = 1;
  const n2 = A.norm(m2);
  ok(n2.eq.find((e) => e.id === "du").n === 1 && n2.eq.find((e) => e.id === "du3").n === 2, "número repetido ganha o menor livre", n2.eq.filter((e) => e.type === "ducha").map((e) => e.n));
  // resultados com o nome numerado
  const r = A.results(n);
  ok(r.points.map((p) => p.name).join(",") === "Lavatório 1,Ducha 1,Ducha 2,Ducha 3", "resultados com o nome de cada ponto", r.points.map((p) => p.name));
  ok(r.points.find((p) => p.name === "Ducha 2").issue.startsWith("Ducha 2 "), "o aviso diz qual ducha", r.points.find((p) => p.name === "Ducha 2").issue);
}

section("água dos tubos entre duchas (apresentação)");
{
  // ramal para uma segunda ducha, saindo do tronco
  const m = exemplo({ ret: false });
  m.pipes.push({ id: "p3", role: "ida", mat: "cpvc", d: 22, pts: [[872, 300], [700, 300]] });
  m.eq.push(Object.assign(A.newEq("ducha", [700, 300]), { id: "du2" }));
  const an = A.analyze(m), i1 = an.points.findIndex((p) => p.eq.id === "du"), i2 = an.points.findIndex((p) => p.eq.id === "du2");
  ok(an.points[i1].ok && an.points[i2].ok && an.points[i1].pieces.every((pc) => pc.ed != null), "duas duchas ligadas; trechos com a aresta da rede");
  const F = A.makeField(m, an).reset(2);
  const std1 = A.makeSim(m, an, i1, { circ: false, press: false }).reset(2), std2 = A.makeSim(m, an, i2, { circ: false, press: false }).reset(2);
  const t1 = std1.timeToHot().t, t2 = std2.timeToHot().t;
  const s1 = F.link(A.makeSim(m, an, i1, { circ: false, press: false }), an.points[i1]); F.load(s1);
  let dmax = 0; for (let s = 0; s < s1.N; s++) dmax = Math.max(dmax, Math.abs(s1.Tw[s] - std1.Tw[s]));
  ok(dmax < 0.6 && Math.abs(s1.timeToHot().t - t1) < 0.5, "tubos parados 2 h: igual à simulação de sempre", [dmax, s1.timeToHot().t, t1]);
  // banho na Ducha 1 até a água quente chegar, e mais 3 s
  let hot = null;
  for (let k = 0; k < 20000; k++) { s1.advance(0.05); if (hot == null && s1.out >= 38) hot = s1.t; if (hot != null && s1.t > hot + 3) break; }
  F.store(s1);
  const pipeMean = (id) => { let sum = 0, n = 0; for (const e of F.edges) if (an.edges[e.i].pipe.id === id) for (let k = 0; k < e.K; k++) { sum += e.Tw[k]; n++; } return sum / n; };
  ok(pipeMean("p2") > 40 && pipeMean("p3") < 30, "depois do banho: ramal da Ducha 1 quente, ramal da outra frio", [pipeMean("p2"), pipeMean("p3")]);
  // trocar para a outra ducha: o tronco continua quente
  const s2 = F.link(A.makeSim(m, an, i2, { circ: false, press: false }), an.points[i2]); F.load(s2);
  const t2now = s2.timeToHot().t;
  ok(t2now > 0.5 && t2now < t2 * 0.6, "a outra ducha espera menos: o tronco ainda está quente", [t2now, t2]);
  ok(pipeMean("p2") > 40, "trocar de ducha não esfria o ramal da primeira", pipeMean("p2"));
  // voltar para a primeira: já sai quente
  F.store(s2);
  const s1b = F.link(A.makeSim(m, an, i1, { circ: false, press: false }), an.points[i1]); F.load(s1b);
  ok(s1b.timeToHot().t < 1, "voltar para a Ducha 1: a água já sai quente", s1b.timeToHot().t);
  // esfriar 2 h: volta perto do tempo de sempre
  F.cool(2 * 3600, false); F.load(s1b);
  const t1c = s1b.timeToHot().t;
  ok(t1c > t1 * 0.85 && t1c < t1 * 1.1, "esfriar 2 h: a espera volta", [t1c, t1]);
  // circulação: o anel fica quente
  const mc = exemplo(), anc = A.analyze(mc), Fc = A.makeField(mc, anc).reset(8);
  Fc.hold(45); Fc.cool(3600, true);
  ok(Fc.edges.filter((e) => e.ring).length > 0 && Fc.edges.filter((e) => e.ring).every((e) => e.Tw[0] === 45), "com circulação, o anel não esfria");
}

console.log(`\n${pass} ok, ${failN} falhas`);
process.exit(failN ? 1 : 0);
