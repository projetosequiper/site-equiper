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

section("banheiro: trajeto do registro até a ducha (3.35)");
{
  const base = exemplo({ ret: false });
  const rBase = A.results(base), tBase = rBase.points.find((p) => p.eq.id === "du").scen.sp.t;
  const du = base.eq.find((e) => e.id === "du");
  const m = JSON.parse(JSON.stringify(base));
  m.pipes.push({ id: "b1", role: "ban", mat: "cpvc", d: 22, pts: [[du.p[0] + 170, du.p[1]], [du.p[0], du.p[1]]] });
  m.pipes.push({ id: "b2", role: "ban", mat: "ppr25", d: 20, pts: [[100, 700], [100, 760]], n: 1 });
  const n = A.norm(JSON.parse(JSON.stringify(m))), b1 = n.pipes.find((p) => p.id === "b1"), b2 = n.pipes.find((p) => p.id === "b2");
  ok(b1.role === "ban" && b2.role === "ban" && b2.n === 1 && b1.n === 2, "trajetos numerados (quem repete ganha o menor livre)", [b1.n, b2.n]);
  ok(b1.bath.reg === "duplo" && b1.bath.mix === "reg" && b1.bath.duc === "parede" && b1.bath.hMix === 0.9 && b1.bath.hRun === 1.2 && b1.bath.hDuc === 2.1, "opções padrão: duplos, Y nos registros, parede, 0,90 / 1,20 / 2,10", b1.bath);
  ok(A.nextBath(n) === 3, "próximo número de banheiro");
  const r = A.results(m);
  ok(r.an.edges.every((e) => e.role !== "ban") && Math.abs(r.points.find((p) => p.eq.id === "du").scen.sp.t - tBase) < 1e-9 && r.issues.length === rBase.issues.length, "o trajeto do banheiro não entra na rede de água quente", [tBase, r.issues]);
  const g = A.geom(m);
  ok(g.texts.some((t) => /^Banheiro 2 · \d,\d\d m$/.test(t.s)) && g.texts.some((t) => t.s === "R"), "na planta: etiqueta com a distância e o R no registro", g.texts.map((t) => t.s));
  ok(!A.geom(m, { noPipeLines: true }).texts.some((t) => /Banheiro/.test(t.s)), "na apresentação do circuito o trajeto não aparece");
  // dados do banheiro
  const inf = A.bathInfo(m, "b1");
  ok(inf.name === "Banheiro 2" && inf.duc && inf.duc.id === "du" && inf.q0 === du.q && inf.Th === 60 && inf.Tc === 22 && Math.abs(inf.D - 170 * m.mpp) < 1e-9, "distância na escala, ducha ligada, vazão dela e água do boiler", [inf.D, inf.q0, inf.Th]);
  const rev = JSON.parse(JSON.stringify(m)); rev.pipes.find((p) => p.id === "b1").pts.reverse();
  ok(A.bathInfo(rev, "b1").duc.id === "du" && A.geom(rev).items.length === g.items.length, "trajeto traçado da ducha para o registro também serve");
  const solto = A.bathInfo(m, "b2");
  ok(!solto.duc && solto.q0 === 12, "sem ducha na ponta: vazão padrão de 12 L/min");
  ok(A.bathInfo(m, "p1") == null, "um tubo de ida não é banheiro");
  // desenho em vista
  const D = inf.D, gp = A.bathGeom({}, D), ge = A.bathGeom({ mix: "eqp" }, D), gt = A.bathGeom({ duc: "teto" }, D), gte = A.bathGeom({ duc: "teto", mix: "eqp" }, D), gu = A.bathGeom({ reg: "unico", mix: "eqp" }, D);
  ok(Math.abs(gp.Lmix - (0.12 + D + 0.9 + 0.3)) < 1e-9, "parede, Y nos registros: do Y sobe 0,12 + trajeto + 0,90 sobe + braço", gp.Lmix);
  // entre os registros é um Y invertido (não um tê): pernas a 45° subindo dos registros até o Y, que fica acima e no meio
  const legs = gp.branch.map((b) => [b.pts[1][0] - b.pts[0][0], b.pts[1][1] - b.pts[0][1]]);
  ok(gp.y[0] === 0 && Math.abs(gp.y[1] - 1.08) < 1e-9 && legs.every((v) => Math.abs(Math.abs(v[0]) - v[1]) < 1e-9 && v[1] > 0.1) && legs[0][0] > 0 && legs[1][0] < 0, "Y invertido entre os registros: duas pernas a 45° para cima", [gp.y, legs]);
  ok(gp.valves.every((v) => v.p[1] === 0.9) && gp.mixed[0][1] === gp.y[1] && gp.mixed[1][1] === 1.2, "registros a 0,90 m; do Y o tubo sobe até o trecho horizontal a 1,20 m");
  const low = A.bathGeom({ hRun: 1.0 }, D);
  ok(low.y[1] < 1.0 && low.y[1] > 0.9, "trecho horizontal baixo: o Y continua abaixo dele", low.y);
  ok(ge.eqp && ge.Lmix < 0.6 && ge.Lbranch > D && ge.y[0] === D, "solução Equiper: Y junto da ducha, quente e fria separadas até lá", [ge.Lmix, ge.Lbranch]);
  ok(Math.abs(gt.Lmix - (1.62 + (D - 0.4) + Math.SQRT2 * 0.1 + 0.3 + 0.28)) < 1e-9 && gt.head.x === D, "teto: sobe ao forro, 2 joelhos de 45° e 1 de 90° para baixo", gt.Lmix);
  ok(gte.Lmix < 1 && gte.y[0] < D - 0.4, "teto na solução Equiper: Y antes dos joelhos", gte.Lmix);
  ok(gu.uni && !gu.eqp && gu.valves.length === 1 && Math.abs(gu.Lmix - (0.3 + D + 0.9 + 0.3)) < 1e-9 && gu.y[1] === 0.9, "registro único: mistura nele (a solução Equiper não se aplica)");
  ok(A.bathGeom({ hRun: 5, hDuc: 2.2 }, D).cfg.hRun <= 2.1 + 1e-9, "alturas absurdas são limitadas");
  // simulação
  const B = A.makeBath(m, "b1").comfort(38);
  ok(Math.abs(B.flow.T - 38) < 1e-6 && Math.abs(B.out - 38) < 1e-6 && B.flow.q > 0 && B.marks.length === 0, "começa num banho a 38 °C com o tubo cheio", [B.flow.T, B.flow.lpm]);
  ok(Math.abs(B.flow.delay - B.V / B.flow.q) < 1e-9 && Math.abs(B.V - Math.PI * 0.009 * 0.009 * gp.Lmix * 1000) < 1e-6, "atraso = água misturada no tubo ÷ vazão", [B.V, B.flow.delay]);
  ok(B.flow.lpm > 10 && B.flow.lpm < 13.2, "vazão perto da nominal com 12 mca", B.flow.lpm);
  ok(B.mark() == null, "sem mudança de temperatura não marca nada");
  B.set({ h: 0.9 });
  const mk = B.mark(), T2 = B.flow.T;
  ok(mk && T2 > 40 && mk.from === 38, "abrir mais o quente: mistura mais quente entra no tubo", T2);
  let t = 0, early = null;
  while (!mk.done && t < 60) { B.advance(1 / 60); t += 1 / 60; if (early == null && t >= B.flow.delay * 0.6) early = B.out; }
  ok(mk.done && Math.abs(mk.arr - B.flow.delay) < 0.05, "a mudança chega na ducha depois do tempo do tubo", [mk.arr, B.flow.delay]);
  ok(Math.abs(early - 38) < 0.2, "antes disso a ducha continua na temperatura antiga", early);
  for (let k = 0; k < 240; k++) B.advance(1 / 60);
  ok(Math.abs(B.out - T2) < 0.6, "depois, a ducha fica na temperatura nova", [B.out, T2]);
  const q1 = B.flow.q;
  B.set(null, true);
  ok(B.flow.P === 25 && B.flow.q > q1 * 1.3 && Math.abs(B.flow.T - T2) < 1e-9, "com pressurização: mais vazão, mesma mistura", [q1 * 60, B.flow.lpm]);
  // solução Equiper: quase sem atraso
  const me = JSON.parse(JSON.stringify(m)); me.pipes.find((p) => p.id === "b1").bath = { mix: "eqp" };
  const E = A.makeBath(me, "b1").comfort(38);
  ok(E.flow.delay < 1 && E.flow.delay < B.flow.delay / 4, "solução Equiper: atraso abaixo de 1 s", [E.flow.delay]);
  // registro único: a temperatura não mexe na vazão; fechado, nada anda
  const mu = JSON.parse(JSON.stringify(m)); mu.pipes.find((p) => p.id === "b1").bath = { reg: "unico", q: 20, tq: 55 };
  const U = A.makeBath(mu, "b1").comfort(38), qu = U.flow.q;
  ok(U.q0 === 20 && U.Th === 55, "vazão e água quente informadas no banheiro valem", [U.q0, U.Th]);
  U.set({ x: 0.9 });
  ok(Math.abs(U.flow.q - qu) < 1e-6 && U.flow.T > 50, "registro único: muda a temperatura sem mudar a vazão", [qu, U.flow.q, U.flow.T]);
  U.set({ o: 0 });
  ok(U.flow.q === 0 && U.flow.T == null && U.mark() == null, "registro fechado: sem vazão");
  const outBefore = U.out; U.advance(2);
  ok(Math.abs(U.out - outBefore) < 1e-9, "fechado, a água fica parada no tubo");
  // notas e cores
  ok([0, 11.9, 12, 16, 19.9, 20, 30, 30.1].map((v) => A.flowRating(v).label).join("|") === "fechada|baixa|boa|boa|boa|muito boa|muito boa|excelente", "nota da vazão: <12 baixa · 12–20 boa · 20–30 muito boa · >30 excelente");
  const feel = (T, par) => { const f = A.bathFeel(T, par || n.par); return f.k + (f.out ? "!" : ""); };
  ok([32.9, 33, 35.9, 36, 40, 40.1, 44, 44.1].map((T) => feel(T)).join("|") === "fria!|fresca|fresca|boa|boa|morna|morna|quente!", "a pessoa sai abaixo de 33 °C e acima de 44 °C; 36 a 40 °C é confortável");
  ok(feel(43, { tMin: 30, tMax: 42 }) === "quente!" && feel(31, { tMin: 30, tMax: 42 }) === "fresca", "os limites podem ser mudados");
  const cols = [24, 32, 38, 41, 43, 46].map((T) => A.bathColor(T)), far = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  ok(cols.every((c, k) => !k || far(c, cols[k - 1]) > 0.35), "cores bem diferentes a cada faixa de temperatura", cols.map((c) => A.cssRgb(c)));
}

section("dividir um tubo para mudar a bitola de uma parte (3.35)");
{
  const m = exemplo({ ret: false }), r0 = A.results(m), p0 = r0.points.find((p) => p.eq.id === "du");
  const big = m.pipes.reduce((a, b) => (A.pipeLen(m, b) > A.pipeLen(m, a) ? b : a)), n0 = m.pipes.length, L0 = A.pipeLen(m, big);
  let seg = 1, bl = 0;
  for (let k = 1; k < big.pts.length; k++) { const l = Math.hypot(big.pts[k][0] - big.pts[k - 1][0], big.pts[k][1] - big.pts[k - 1][1]); if (l > bl) { bl = l; seg = k; } }
  const a = big.pts[seg - 1], b = big.pts[seg], mid = [(a[0] + b[0]) / 2 + 0.8, (a[1] + b[1]) / 2 + 0.8];
  const m1 = JSON.parse(JSON.stringify(m)), ids = A.splitPipe(m1, big.id, mid);
  const P1 = m1.pipes.find((p) => p.id === ids[0]), P2 = m1.pipes.find((p) => p.id === ids[1]);
  ok(ids && ids[0] === big.id && ids[1] !== big.id && m1.pipes.length === n0 + 1, "divide em dois trechos (o primeiro mantém o id)", ids);
  ok(P1.d === big.d && P2.d === big.d && P1.mat === big.mat && P2.role === big.role && !!P2.ins === !!big.ins, "os dois trechos saem iguais ao original");
  const x = P1.pts[P1.pts.length - 1];
  ok(x[0] === P2.pts[0][0] && x[1] === P2.pts[0][1] && Math.abs(A.pipeLen(m1, P1) + A.pipeLen(m1, P2) - L0) < 1e-9, "o ponto fica em cima do tubo e o comprimento total é o mesmo", [A.pipeLen(m1, P1), A.pipeLen(m1, P2), L0]);
  const r1 = A.results(m1), p1 = r1.points.find((p) => p.eq.id === "du");
  ok(p1.ok && Math.abs(p1.L - p0.L) < 1e-9 && Math.abs(p1.scen.sp.t - p0.scen.sp.t) < 0.05 && r1.issues.length === r0.issues.length, "dividido com a mesma bitola: a rede e a espera continuam as mesmas", [p0.scen.sp.t, p1.scen.sp.t]);
  // muda a bitola só do trecho de depois
  P2.d = 22;
  const p2 = A.results(m1).points.find((p) => p.eq.id === "du");
  ok(p2.ok && p2.V < p0.V - 0.05 && p2.scen.sp.t < p0.scen.sp.t && p2.vel.length === p0.vel.length + (p0.vel.some((v) => v.d === 22) ? 0 : 1), "bitola menor numa parte: menos água no tubo, a quente chega antes", [p0.V, p2.V, p0.scen.sp.t, p2.scen.sp.t]);
  // num canto divide no canto; na ponta não divide; trajeto de banheiro não divide
  if (big.pts.length > 2) { const m2 = JSON.parse(JSON.stringify(m)), c = big.pts[1], i2 = A.splitPipe(m2, big.id, [c[0] + 0.4, c[1] - 0.3]), q = m2.pipes.find((p) => p.id === i2[1]); ok(q.pts[0][0] === c[0] && q.pts[0][1] === c[1] && m2.pipes.find((p) => p.id === i2[0]).pts.length === 2, "perto de um canto: divide exatamente no canto"); }
  const m3 = JSON.parse(JSON.stringify(m));
  ok(A.splitPipe(m3, big.id, big.pts[0]) == null && A.splitPipe(m3, big.id, big.pts[big.pts.length - 1]) == null && m3.pipes.length === n0, "na ponta do tubo não há o que dividir");
  m3.pipes.push({ id: "bb", role: "ban", mat: "cpvc", d: 22, pts: [[0, 0], [50, 0]] });
  ok(A.splitPipe(m3, "bb", [25, 0]) == null && A.splitPipe(m3, "nao-existe", [0, 0]) == null, "trajeto de banheiro (ou tubo que não existe) não divide");
}

section("as duas simulações convivem (3.36)");
{
  // ida desenhada só até o registro; o trajeto do banheiro leva do registro até a ducha
  const m = A.empty(0.0176);
  m.eq.push(Object.assign(A.newEq("aquecedor", [100, 100]), { id: "aq" }), Object.assign(A.newEq("ducha", [400, 300]), { id: "du" }));
  m.pipes.push({ id: "p1", role: "ida", mat: "cpvc", d: 28, pts: [[100, 100], [100, 300], [250, 300]] });
  const r0 = A.results(m);
  ok(!r0.points[0].ok && /longe dos tubos/.test(r0.points[0].issue), "sem trajeto: a ducha está longe do tubo de ida");
  m.pipes.push({ id: "b1", role: "ban", mat: "cpvc", d: 22, pts: [[250, 300], [400, 300]] });
  const r1 = A.results(m), p1 = r1.points[0], Lida = (200 + 150) * m.mpp, Lban = 150 * m.mpp;
  ok(p1.ok && Math.abs(p1.L - (Lida + Lban)) < 1e-9 && p1.scen.sp.t > 0 && r1.issues.length === 0, "ida até o registro + trajeto até a ducha: a espera pela água quente continua existindo, com o trajeto como trecho final", [p1.ok, p1.L, r1.issues]);
  const pcs1 = r1.an.points[0].pieces;
  ok(pcs1[pcs1.length - 1].pipe === "b1" && pcs1[pcs1.length - 1].d === 22 && p1.vel.some((v) => v.d === 22), "o trecho final usa a bitola do trajeto");
  const B = A.makeBath(m, "b1").comfort(38);
  ok(B && Math.abs(B.info.D - Lban) < 1e-9 && B.flow.q > 0, "e a simulação do banheiro continua com o mesmo trajeto");
  const F = A.makeField(m, r1.an).reset(2), sim = F.link(A.makeSim(m, r1.an, 0, { circ: false, press: false }), r1.an.points[0]); F.load(sim);
  ok(sim.Tw.every((T) => T > 20) && sim.timeToHot().t > 0, "na apresentação, o trecho do banheiro entra com a água dos tubos (não fica vazio)", [Math.min(...sim.Tw)]);
  // com a ida chegando na ducha, o trajeto fica fora da rede (não soma, não fecha anel)
  const m2 = JSON.parse(JSON.stringify(m)); m2.pipes[0].pts.push([400, 300]);
  const r2 = A.results(m2), p2 = r2.points[0];
  ok(p2.ok && Math.abs(p2.L - (Lida + Lban)) < 1e-9 && r2.an.points[0].pieces.every((pc) => pc.pipe === "p1") && r2.issues.length === 0 && r2.an.edges.every((e) => e.pipe.id === "p1"), "ida até a ducha: o trajeto do banheiro não entra na rede", [p2.L, r2.issues]);
  // só o trajeto, sem tubo de ida: a primeira simulação pede o tubo de ida
  const m3 = JSON.parse(JSON.stringify(m)); m3.pipes = m3.pipes.filter((p) => p.role === "ban");
  const r3 = A.results(m3);
  ok(!r3.points[0].ok && r3.issues.some((t) => /Desenhe o tubo de água quente \(ida\)/.test(t)), "só com o trajeto do banheiro: avisa que falta o tubo de ida", r3.issues);
}

section("textos proporcionais à escala (3.38)");
{
  const P = require("../src/plan.js");
  const lbl = (g) => g.texts.find((t) => /^AQ /.test(t.s)).size;
  const at = (den) => { const m = exemplo(); m.mpp = 25.4 / 72 * den / 1000; return A.geom(m); };
  const s50 = lbl(at(50)), s25 = lbl(at(25)), s100 = lbl(at(100)), s10 = lbl(at(10)), s1 = lbl(at(1));
  ok(Math.abs(s50 - 5.6) < 1e-9 && Math.abs(s100 - s50) < 1e-9, "água quente: etiqueta igual em 1:50 e 1:100 (não diminui no papel)", [s50, s100]);
  ok(Math.abs(s25 - 2 * s50) < 1e-9 && Math.abs(s10 - 5 * s50) < 1e-9, "água quente: em 1:25 dobra, em 1:10 fica 5 vezes maior", [s25, s10]);
  ok(Math.abs(s1 - 12 * s50) < 1e-9, "o aumento para em 12 vezes", s1);
  const w = (g) => g.items.find((it) => !it.closed && it.w > 0).w;
  ok(Math.abs(w(at(25)) - 2 * w(at(50))) < 1e-9, "a espessura dos tubos acompanha", [w(at(25)), w(at(50))]);
  const pm = (den) => { const m = P.empty(25.4 / 72 * den / 1000); m.dims.push({ id: "d", pts: [[100, 100], [300, 100]], off: -20 }); m.rooms.push({ id: "r", name: "Sala", pts: [[100, 100], [300, 100], [300, 250], [100, 250]] }); m.lvls.push({ id: "l", p: [150, 150], t: "+0,15" }); return P.geom(m); };
  const sz = (g, L) => g.texts.filter((t) => t.L === L).map((t) => t.size);
  const g50 = pm(50), g25 = pm(25), g100 = pm(100);
  ok(sz(g50, "COTAS")[0] === 6.5 && sz(g100, "COTAS")[0] === 6.5 && sz(g25, "COTAS")[0] === 13, "croqui: cota 6,5 pt em 1:50 e 1:100; 13 pt em 1:25", [sz(g50, "COTAS"), sz(g100, "COTAS"), sz(g25, "COTAS")]);
  ok(sz(g25, "AMBIENTES").join() === "16,13" && sz(g50, "AMBIENTES").join() === "8,6.5" && sz(g25, "NIVEIS")[0] === 13, "croqui: nome, área e nível acompanham", [sz(g25, "AMBIENTES"), sz(g25, "NIVEIS")]);
}

section("retorno ligado à ida em mais de um ponto (3.40)");
{
  // segunda ligação: do lavatório (no meio da ida) até o tronco do retorno
  const dois = () => { const m = exemplo(); m.pipes.push({ id: "r2", role: "ret", mat: "cpvc", d: 22, pts: [[872, 420], [892, 420]] }); return m; };
  const um = A.analyze(exemplo()), an = A.analyze(dois());
  ok(um.ring && !um.short && um.edges.filter((e) => e.role === "ret").every((e) => um.retLiveSet.has(e.i)), "uma ligação só: nada muda, o retorno inteiro circula");
  ok(an.ring && an.short && an.short.count === 2 && Math.hypot(an.short.p[0] - 872, an.short.p[1] - 420) < 0.01, "duas ligações: a circulação volta pela mais perto do aquecimento (o lavatório)", an.short);
  ok(an.issues.some((s) => /Retorno ligado à ida em 2 pontos/.test(s)), "o aviso aparece nos resultados", an.issues);
  const ida = (id) => an.edges.filter((e) => e.role === "ida" && e.pipe.id === id);
  ok(ida("p1").every((e) => an.ringEdgeSet.has(e.i)) && ida("p2").every((e) => !an.ringEdgeSet.has(e.i)), "a ida depois da primeira ligação sai do anel");
  const live = (e) => an.retLiveSet.has(e.i), rets = an.edges.filter((e) => e.role === "ret");
  const before = rets.filter((e) => e.pipe.id === "r1" && Math.min(e.a[1], e.b[1]) >= 420 - 0.01), after = rets.filter((e) => e.pipe.id === "r1" && Math.max(e.a[1], e.b[1]) <= 420 + 0.01);
  ok(before.length >= 2 && before.every((e) => !live(e)) && after.length >= 3 && after.every(live) && rets.filter((e) => e.pipe.id === "r2").every(live), "retorno: só o trecho da ligação mais perto até o boiler circula", rets.map((e) => e.pipe.id + (live(e) ? "*" : "")));
  const du = an.points.find((p) => p.eq.id === "du"), lv = an.points.find((p) => p.eq.id === "lv"), du1 = um.points.find((p) => p.eq.id === "du");
  ok(du1.Vdead < 0.01 && du.Vdead > 0.9 && lv.Vdead < 0.01, "a ducha de depois passa a ter trecho sem circulação", [du1.Vdead, du.Vdead, lv.Vdead]);
  const r1 = A.results(exemplo()).points.find((p) => p.eq.id === "du"), r2 = A.results(dois()).points.find((p) => p.eq.id === "du");
  ok(r1.scen.cp.t < 1 && r2.scen.cp.t > 3 && r2.scen.cp.t < r2.scen.sp.t, "com circulação, a ducha de depois volta a esperar pela água quente", [r1.scen.cp.t, r2.scen.cp.t, r2.scen.sp.t]);
  // Esfriar com a circulação ligada: o anel fica quente; a ida e o retorno depois da primeira ligação esfriam
  const m = dois(), F = A.makeField(m, an), sim = A.makeSim(m, an, an.points.indexOf(du), { circ: true });
  F.reset(0); F.hold(sim.Tring);
  const Ta = +m.par.tAmb, hot0 = F.ret.every((e) => e.Tw > Ta + 15);
  F.cool(2 * 3600, true);
  const T = (id, ring) => F.edges.filter((e) => an.edges[e.i].pipe.id === id).map((e) => e.Tw[0]);
  ok(hot0 && T("p1").every((t) => Math.abs(t - sim.Tring) < 0.01) && T("p2").every((t) => t < Ta + 6), "esfriar: a ida até a primeira ligação fica quente; depois dela esfria", [T("p1"), T("p2")]);
  ok(F.ret.filter((e) => e.live).every((e) => Math.abs(e.Tw - sim.Tring) < 0.01) && F.ret.filter((e) => !e.live).length >= 2 && F.ret.filter((e) => !e.live).every((e) => e.Tw < Ta + 6), "esfriar: o retorno depois da primeira ligação também esfria", F.ret.map((e) => Math.round(e.Tw) + (e.live ? "*" : "")));
  F.cool(2 * 3600, false);
  ok(F.ret.every((e) => e.Tw < Ta + 6) && T("p1").every((t) => t < Ta + 8), "sem circulação esfria tudo");
  // retorno desenhado ao lado da ida, com um vértice passando perto de um vértice da ida: não é uma segunda ligação
  const perto = exemplo(); perto.pipes.find((p) => p.id === "r1").pts = [[852, 610], [892, 622], [892, 330], [875, 302], [1016, 312], [1016, 190], [1008, 176]];
  const ap = A.analyze(perto);
  ok(ap.ring && !ap.short && ap.points.every((p) => p.Vdead < 0.01), "retorno que só passa perto da ida não conta como ligação", ap.short);
  // sem bomba não há circulação: o aviso é o da bomba, não o das duas ligações
  const sb = dois(); sb.eq = sb.eq.filter((e) => e.type !== "bomba");
  const asb = A.analyze(sb);
  ok(!asb.ring && !asb.short && asb.issues.some((s) => /Falta a bomba/.test(s)) && !asb.issues.some((s) => /Retorno ligado/.test(s)), "sem bomba: o aviso é o da bomba", asb.issues);
}

section("tempo da volta da circulação (3.41, só informa)");
{
  const near = (a, b, tol) => Math.abs(a - b) <= (tol || 0.01);
  const m = exemplo(); delete m.eq.find((e) => e.type === "bomba").q;   // circuito salvo antes de a bomba ter vazão
  const an = A.analyze(m), lp = an.loop, du = an.points.find((p) => p.eq.id === "du");
  ok(lp && lp.q === 5, "bomba sem vazão informada (circuito antigo): vale 5 L/min", lp && lp.q);
  ok(near(lp.tee.L, du.L) && near(lp.tee.V, du.V) && near(lp.tee.t, du.V / 5 * 60, 0.05), "até o tê do retorno: o volume da ida até onde o retorno começa ÷ vazão da bomba", lp.tee);
  ok(lp.pump && lp.pump.on === "ret" && lp.pump.V > lp.tee.V && lp.pump.t > lp.tee.t && lp.total.V >= lp.pump.V, "até a bomba: soma o retorno do tê até ela", lp);
  // retorno 22 mm de CPVC: do tê (852,610) até a bomba (1016,240) pelo desenho
  const pts = [[852, 610], [892, 622], [892, 312], [1016, 312], [1016, 240]], Lr = pts.slice(1).reduce((s, p, k) => s + Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]), 0) * MPP;
  ok(near(lp.pump.L - lp.tee.L, Lr, 0.02), "o comprimento até a bomba confere com o desenho", [lp.pump.L - lp.tee.L, Lr]);
  const m2 = exemplo(); m2.eq.find((e) => e.type === "bomba").q = 10;
  const lp2 = A.analyze(m2).loop;
  ok(lp2.q === 10 && near(lp2.tee.t, lp.tee.t / 2, 0.01) && near(lp2.pump.t, lp.pump.t / 2, 0.01), "o dobro da vazão dá a metade do tempo", [lp.tee.t, lp2.tee.t]);
  const r1 = A.results(exemplo()), r2 = A.results(m2), cmp = (r) => JSON.stringify(r.points.map((p) => p.scen));
  ok(cmp(r1) === cmp(r2), "a vazão da bomba só informa: os tempos das duchas não mudam");
  const sr = exemplo({ ret: false }), sb = exemplo({ pump: false });
  ok(!A.analyze(sr).loop && !A.analyze(sb).loop, "sem retorno ou sem bomba não há o que informar");
  // com duas ligações, o tê é o da ligação por onde a água volta (a mais perto)
  const d = exemplo(); d.pipes.push({ id: "r2", role: "ret", mat: "cpvc", d: 22, pts: [[872, 420], [892, 420]] });
  const ld = A.analyze(d).loop, lv = A.analyze(d).points.find((p) => p.eq.id === "lv");
  ok(ld && near(ld.tee.V, lv.V) && ld.tee.t < lp.tee.t && ld.pump && ld.pump.on === "ret", "duas ligações: o tê é o da ligação mais perto", ld);
}

section("várias fontes e aquecedor ligado ao boiler (3.42)");
{
  const eq = (m, t, p, id, x) => m.eq.push(Object.assign(A.newEq(t, p), { id }, x || {}));
  const pipe = (m, id, role, pts, d) => m.pipes.push({ id, role, mat: "cpvc", d: d || 22, pts });
  const pt = (an, id) => an.points.find((p) => p.eq.id === id), tubos = (p) => [...new Set(p.pieces.map((x) => x.pipe))].join(",");
  // 1) duas fontes separadas, cada uma com a sua ducha (antes só a última fonte valia)
  let m = A.empty(MPP);
  eq(m, "boilerV", [200, 200], "b1"); eq(m, "ducha", [200, 500], "d1"); pipe(m, "i1", "ida", [[200, 200], [200, 500]]);
  eq(m, "aquecedor", [600, 200], "h2", { t: 45 }); eq(m, "ducha", [600, 400], "d2"); pipe(m, "i2", "ida", [[600, 200], [600, 400]]);
  let an = A.analyze(m), r = A.results(m);
  ok(an.systems.length === 2 && an.issues.length === 0 && pt(an, "d1").ok && pt(an, "d2").ok, "duas fontes separadas: as duas duchas funcionam", an.issues);
  ok(A.sysOf(an, an.points.indexOf(pt(an, "d1"))).source.id === "b1" && A.sysOf(an, an.points.indexOf(pt(an, "d2"))).source.id === "h2", "cada ducha é alimentada pela sua fonte");
  const s1 = A.makeSim(m, an, an.points.indexOf(pt(an, "d1")), {}), s2 = A.makeSim(m, an, an.points.indexOf(pt(an, "d2")), {});
  ok(s1.Tsrc === 60 && s1.heaterDelay === 0 && s2.Tsrc === 45 && s2.heaterDelay > 0, "cada simulação usa a temperatura e o tempo de acender da sua fonte", [s1.Tsrc, s2.Tsrc, s2.heaterDelay]);
  ok(r.points.every((p) => p.ok && p.scen.sp.t > 0) && r.points.find((p) => p.eq.id === "d1").boilerMin > 0 && !r.points.find((p) => p.eq.id === "d2").boilerMin, "resultados dos dois pontos; o rendimento do boiler só no ponto dele");
  // circulação só no sistema do boiler: o outro continua sem
  pipe(m, "r1", "ret", [[200, 500], [240, 500], [240, 215], [210, 205]]); eq(m, "bomba", [240, 350], "bc");
  an = A.analyze(m); r = A.results(m);
  ok(an.systems.find((s) => s.source.id === "b1").ring && !an.systems.find((s) => s.source.id === "h2").ring, "a circulação de um sistema não vale para o outro");
  ok(r.points.find((p) => p.eq.id === "d1").scen.cp && !r.points.find((p) => p.eq.id === "d2").scen.cp, "tempo com circulação só para a ducha que tem retorno");
  const F = A.makeField(m, an).reset(0);
  ok(F.edges.find((e) => an.edges[e.i].pipe.id === "i1").Ts === 60 && F.edges.find((e) => an.edges[e.i].pipe.id === "i2").Ts === 45, "a água de cada tubo parte da temperatura da fonte dele");
  // 2) aquecedor em série ANTES do boiler
  m = A.empty(MPP);
  eq(m, "aquecedor", [100, 200], "h"); eq(m, "boilerV", [300, 200], "b"); eq(m, "ducha", [300, 500], "d1"); eq(m, "ducha", [450, 500], "d2");
  pipe(m, "lk", "ida", [[100, 200], [300, 200]]); pipe(m, "i1", "ida", [[300, 200], [300, 500]]); pipe(m, "i2", "ida", [[300, 400], [450, 400], [450, 500]]);
  an = A.analyze(m);
  let pl = an.systems[0].plant;
  ok(an.systems.length === 1 && an.source.id === "b" && pl && pl.kind === "antes" && an.issues.length === 0, "aquecedor → boiler → duchas: em série, antes do boiler", [pl && pl.kind, an.issues]);
  ok(tubos(pt(an, "d1")) === "i1" && tubos(pt(an, "d2")) === "i1,i2" && A.makeSim(m, an, 0, {}).heaterDelay === 0, "as duchas saem do boiler (o tubo entre os dois não entra na espera)");
  const st = pl.flows[0].steps[0], from = st.from === st.ed.u ? st.ed.a : st.ed.b;
  ok(pl.flows.length === 1 && pl.flows[0].dir === "serie" && Math.hypot(from[0] - 100, from[1] - 200) < 1, "a água anda do aquecedor para o boiler", from);
  ok(!A.results(m).points[0].boilerMin, "com aquecedor a gás antes, não se mostra quanto o boiler rende");
  // 3) aquecedor em série DEPOIS do boiler
  m = A.empty(MPP);
  eq(m, "boilerV", [100, 200], "b", { t: 60 }); eq(m, "aquecedor", [300, 200], "h", { t: 45 }); eq(m, "ducha", [300, 500], "d1");
  pipe(m, "lk", "ida", [[100, 200], [300, 200]]); pipe(m, "i1", "ida", [[300, 200], [300, 500]]);
  an = A.analyze(m); pl = an.systems[0].plant;
  ok(an.source.id === "h" && pl.kind === "depois" && an.systems[0].tOut === 60 && tubos(pt(an, "d1")) === "i1", "boiler → aquecedor → ducha: em série, depois do boiler", [pl.kind, an.systems[0].tOut]);
  const st3 = pl.flows[0].steps[0], from3 = st3.from === st3.ed.u ? st3.ed.a : st3.ed.b;
  ok(Math.hypot(from3[0] - 100, from3[1] - 200) < 1, "a água anda do boiler para o aquecedor", from3);
  // um tubo só, com o aquecedor posto em cima dele
  m = A.empty(MPP);
  eq(m, "boilerV", [100, 200], "b"); eq(m, "aquecedor", [300, 200], "h"); eq(m, "ducha", [500, 400], "d1");
  pipe(m, "i1", "ida", [[100, 200], [500, 200], [500, 400]]);
  an = A.analyze(m);
  ok(an.source.id === "h" && an.systems[0].plant.kind === "depois" && pt(an, "d1").ok, "um tubo só passando pelo aquecedor: também é em série, depois");
  // 4) em paralelo: do boiler ao aquecedor e de volta, com a bombinha
  const par = (roleVolta, pump) => {
    const x = A.empty(MPP);
    eq(x, "boilerV", [300, 200], "b"); eq(x, "aquecedor", [100, 200], "h"); eq(x, "ducha", [300, 500], "d1");
    pipe(x, "vai", "ida", [[300, 190], [200, 150], [100, 190]]); pipe(x, "volta", roleVolta, [[100, 210], [200, 250], [300, 210]]);
    if (pump) eq(x, "bomba", pump, "bp");
    pipe(x, "i1", "ida", [[300, 200], [300, 500]]);
    return x;
  };
  m = par("ret", [200, 150]); an = A.analyze(m); pl = an.systems[0].plant;
  ok(an.source.id === "b" && pl.kind === "paralelo" && pl.pump && pl.pump.id === "bp" && an.issues.length === 0, "ida e volta entre o boiler e o aquecedor, com bomba: em paralelo", [pl.kind, an.issues]);
  ok(!an.ring && !an.pump && tubos(pt(an, "d1")) === "i1", "o circuito do apoio não é confundido com a circulação das duchas", [an.ring, an.pump && an.pump.id]);
  const dir = (id) => pl.flows.find((f) => f.steps[0].ed.pipe.id === id), ini = (f) => { const s0 = f.steps[0]; return s0.from === s0.ed.u ? s0.ed.a : s0.ed.b; };
  ok(dir("vai").dir === "vai" && Math.abs(ini(dir("vai"))[0] - 300) < 1 && dir("volta").dir === "volta" && Math.abs(ini(dir("volta"))[0] - 100) < 1, "sentido: sai do boiler pelo tubo da bomba, volta pelo outro");
  an = A.analyze(par("ida", [200, 250])); pl = an.systems[0].plant;
  ok(pl.kind === "paralelo" && !an.issues.some((s) => /anel/.test(s)) && pl.flows.find((f) => f.steps[0].ed.pipe.id === "volta").dir === "vai", "os dois tubos desenhados como ida: paralelo do mesmo jeito, e quem manda no sentido é a bomba", an.issues);
  an = A.analyze(par("ret", null));
  ok(an.systems[0].plant.kind === "paralelo" && an.issues.some((s) => /Falta a bomba no circuito entre o boiler e o aquecedor/.test(s)), "paralelo sem bomba: avisa", an.issues);
  // paralelo + circulação das duchas, cada uma com a sua bomba
  m = par("ret", [200, 150]); pipe(m, "r1", "ret", [[300, 500], [340, 500], [340, 215], [310, 205]]); eq(m, "bomba", [340, 350], "bc");
  an = A.analyze(m);
  ok(an.ring && an.pump.id === "bc" && an.systems[0].plant.kind === "paralelo" && an.systems[0].plant.pump.id === "bp" && A.results(m).points[0].scen.cp.t < 1, "apoio em paralelo e circulação das duchas convivem, cada um com a sua bomba", [an.ring, an.pump && an.pump.id]);
  // aquecedor só posto ao lado do boiler, sem tubo entre os dois: continua como antes (não é central)
  an = A.analyze(exemplo());
  ok(an.systems.length === 1 && !an.systems[0].plant && an.source.id === "bl", "aquecedor ao lado do boiler sem tubo: nada muda");
}

section("trocar de ducha com o tubo quente: os segundos de acender do aquecedor aparecem como água fria (fica de propósito)");
{
  // uma fonte só (aquecedor a gás, 4 s para acender), duas duchas no mesmo tronco
  const mk = (delay) => {
    const m = A.empty(MPP);
    m.eq.push(Object.assign(A.newEq("aquecedor", [200, 200]), { id: "aq", delay }));
    m.eq.push(Object.assign(A.newEq("ducha", [500, 400]), { id: "d1" }));
    m.eq.push(Object.assign(A.newEq("ducha", [800, 400]), { id: "d2" }));
    m.pipes.push({ id: "p1", role: "ida", mat: "cpvc", d: 28, pts: [[200, 200], [500, 200], [800, 200]] });
    m.pipes.push({ id: "p2", role: "ida", mat: "cpvc", d: 22, pts: [[500, 200], [500, 400]] });
    m.pipes.push({ id: "p3", role: "ida", mat: "cpvc", d: 22, pts: [[800, 200], [800, 400]] });
    return m;
  };
  const m = mk(4), an = A.analyze(m), F = A.makeField(m, an);
  const i1 = an.points.findIndex((p) => p.eq.id === "d1"), i2 = an.points.findIndex((p) => p.eq.id === "d2");
  F.reset(2);
  let s = A.makeSim(m, an, i1, {}); F.link(s, an.points[i1]); F.load(s);
  ok(s.heaterDelay === 4 && s.Tw[0] < 26, "tubo parado há 2 h: frio, e o aquecedor leva 4 s para acender", [s.heaterDelay, s.Tw[0]]);
  s.advance(60); F.store(s);
  ok(s.out > 45, "ducha 1 testada: o tronco ficou quente", s.out);
  s = A.makeSim(m, an, i2, {}); F.link(s, an.points[i2]); F.load(s);
  const hot0 = s.Tw[0];
  s.advance(8);
  const n = Math.min(s.N, Math.round(8 / s.dt));
  let min = Infinity;
  for (let k = 0; k < n; k++) min = Math.min(min, s.Tw[k]);
  // o usuário viu esse pedaço azul, perguntou, e decidiu deixar: ele explica ao cliente por que a água fria entra ali
  // 8 s depois de abrir: do aquecedor para a frente vêm 4 s de água quente (já aceso), os 4 s de água fria e a água quente de antes
  const n4 = Math.round(4 / s.dt), mid = Math.round(6 / s.dt), old = Math.min(s.N - 1, Math.round(8 / s.dt) + 4);
  ok(hot0 > 45 && min < 26 && s.Tw[0] > 45 && s.Tw[mid] < 26 && s.Tw[old] > 45 && n4 > 5, "abrindo a ducha 2 logo depois: sai do aquecedor um pedaço de água fria (os 4 s de acender), com água quente antes e depois", [hot0, min, s.Tw[0], s.Tw[mid], s.Tw[old]]);
  // partindo do frio, o tempo de acender soma na espera
  const t4 = A.results(mk(4)).points[0].scen.sp.t, t0 = A.results(mk(0)).points[0].scen.sp.t;
  ok(Math.abs(t4 - t0 - 4) < 0.6, "tubo frio: o tempo de acender continua somando na espera", [t0, t4]);
}

section("ducha higiênica: água cruzando entre quente e fria (3.43)");
{
  const near = (a, b, tol) => a != null && Math.abs(a - b) <= tol;
  const balance = (s) => { const q = s.flow.q, b = {}; for (const e of s.edges) { b[e.u] = (b[e.u] || 0) - q[e.id]; b[e.v] = (b[e.v] || 0) + q[e.id]; } return Math.max(...s.nodes.map((n) => Math.abs(b[n]))); };
  let s = A.makeCross();
  ok(s.par.src === "aquecedor" && s.par.pH === 12 && s.par.pC === 12 && s.edges.length === 12 && s.shower.ok, "monta a parede pronta com os valores de partida", s.par);
  ok(Object.values(s.flow.q).every((v) => v === 0) && s.flow.cross.dir === 0 && !s.flow.bridge, "tudo fechado: nenhuma água anda");
  // chuveiro aberto com os registros da ducha higiênica fechados: banho como a pessoa ajustou
  s.set({ duc: true });
  ok(near(s.steady.duc, 38, 0.3) && s.flow.cross.dir === 0 && s.flow.duc > 8 && balance(s) < 1e-6, "chuveiro com a ducha higiênica fechada: banho a 38 °C, nada cruza", [s.steady.duc, s.flow.duc]);
  const qHeater = s.flow.heater;
  // registros abertos e gatilho solto: a fria entra no tubo de quente
  s.set({ gq: true, gf: true });
  ok(s.flow.bridge && s.flow.cross.dir === 1 && s.flow.cross.lpm > 1 && s.steady.duc < 36.5 && s.steady.nodes.B < s.par.Th - 3 && s.flow.heater < qHeater && balance(s) < 1e-6,
    "registros abertos: a fria passa para o tubo de quente, o chuveiro esfria e passa menos água pelo aquecedor", [s.flow.cross, s.steady.duc, s.steady.nodes.B]);
  ok(s.flow.q.hg < 0 && s.flow.q.cg > 0, "a água sobe pelo ramal de fria e volta pelo ramal de quente do misturador");
  // basta fechar um dos dois registros
  s.set({ gq: false });
  ok(s.flow.cross.dir === 0 && near(s.steady.duc, 38, 0.3), "um registro fechado já separa os tubos", s.steady.duc);
  s.set({ gq: true, gf: false });
  ok(s.flow.cross.dir === 0 && near(s.steady.duc, 38, 0.3), "o outro registro fechado também");
  // torneira de fria: a quente entra no tubo de fria
  s.set({ gq: true, gf: true, duc: false, tap: true });
  ok(s.flow.cross.dir === -1 && s.flow.cross.lpm > 0.5 && s.steady.tap > s.par.Tc + 2 && s.flow.q.c2 < 0 && s.flow.heater > 0.5 && balance(s) < 1e-6,
    "torneira de fria com os registros abertos: a quente passa para o tubo de fria e sai morna na torneira", [s.flow.cross, s.steady.tap]);
  s.set({ gq: false, gf: false });
  ok(s.flow.cross.dir === 0 && near(s.steady.tap, s.par.Tc, 0.01) && s.flow.heater === 0, "com os registros fechados a torneira de fria só dá água fria");
  // usando a ducha higiênica (gatilho apertado) nada cruza: as duas chegam e saem misturadas
  s.set({ gq: true, gf: true, trig: true, tap: false });
  ok(s.flow.cross.dir === 0 && s.flow.hig > 2 && s.steady.hig > s.par.Tc + 3 && s.steady.hig < s.par.Th - 3, "gatilho apertado: sai água misturada e nada cruza", [s.flow.hig, s.steady.hig]);
  // gatilho solto e nada aberto: os tubos ficam ligados, mas com pressões iguais a água não anda
  s.set({ trig: false });
  ok(s.flow.bridge && s.flow.cross.dir === 0 && Object.values(s.flow.q).every((v) => v === 0), "gatilho solto e mais nada aberto, pressões iguais: ligado, mas parado");
  // boiler segura menos a água que o aquecedor a gás: entra menos fria no tubo de quente
  const b = A.makeCross({ src: "boiler" }); b.set({ duc: true, gq: true, gf: true });
  s.set({ duc: true });
  ok(b.flow.cross.dir === 1 && b.flow.cross.lpm < s.flow.cross.lpm && b.steady.duc > s.steady.duc, "com boiler entra menos fria do que com aquecedor a gás", [b.flow.cross.lpm, s.flow.cross.lpm]);
  // pressões diferentes: passa o tempo todo, mesmo com tudo fechado
  let d = A.makeCross({ pH: 20, pC: 10 }); d.set({ gq: true, gf: true });
  ok(d.flow.cross.dir === -1 && d.flow.cross.lpm > 3 && d.flow.cold < 0, "quente com mais pressão: passa para a fria o tempo todo, com tudo fechado", d.flow.cross);
  d = A.makeCross({ pH: 10, pC: 20 }); d.set({ gq: true, gf: true });
  ok(d.flow.cross.dir === 1 && d.flow.cross.lpm > 3 && d.flow.heater < 0, "fria com mais pressão: passa para a quente o tempo todo", d.flow.cross);
  d.set({ gf: false });
  ok(d.flow.cross.dir === 0 && Object.values(d.flow.q).every((v) => v === 0), "com um registro fechado, nem a diferença de pressão faz passar");
  // a água anda nos tubos: a mudança leva um tempo para chegar ao chuveiro
  s = A.makeCross(); s.set({ duc: true }); s.advance(40);
  ok(near(s.out.duc, 38, 0.3), "banho em regime a 38 °C", s.out.duc);
  s.set({ gq: true, gf: true });
  let t = 0, felt = null;
  for (let k = 0; k < 900; k++) { s.advance(1 / 30); t += 1 / 30; if (felt == null && s.out.duc < 37.5) felt = t; }
  ok(felt > 4 && felt < 30 && near(s.out.duc, s.steady.duc, 0.2), "a água fria leva alguns segundos para chegar ao chuveiro e depois fica no regime", [felt, s.out.duc, s.steady.duc]);
  ok(near(s.tempAt("hg", 0.5), s.par.Tc, 0.5) && near(s.tempAt("h1", 0.5), s.par.Th, 0.5) && s.tempAt("h2", 0.5) < s.par.Th - 3, "o ramal de quente do misturador fica cheio de água fria; depois do tê, o tubo de quente leva água morna");
  let err = 0; for (const e of s.edges) err += Math.abs(e.plugs.reduce((a, p) => a + p.v, 0) - e.vol);
  ok(err < 1e-9, "o volume de água de cada trecho não muda", err);
  // passo grande ou pequeno dá no mesmo
  const s2 = A.makeCross(); s2.set({ duc: true }); s2.advance(40); s2.set({ gq: true, gf: true }); s2.advance(30);
  ok(near(s2.out.duc, s.out.duc, 0.2), "um passo grande chega no mesmo resultado", [s2.out.duc, s.out.duc]);
  // quente → fria: o tubo de fria entre a ducha higiênica e o lavatório fica com água quente
  s = A.makeCross(); s.set({ gq: true, gf: true, tap: true });
  for (let k = 0; k < 1800; k++) s.advance(1 / 30);
  ok(near(s.tempAt("c2", 0.5), s.par.Th, 0.5) && near(s.tempAt("c1", 0.5), s.par.Tc, 0.01) && near(s.out.tap, s.steady.tap, 0.2) && s.out.tap > s.par.Tc + 2, "água quente dentro do tubo de fria, entre a ducha higiênica e o lavatório", [s.tempAt("c2", 0.5), s.out.tap]);
  // recomeçar e trocar um dado
  s.reset();
  ok(near(s.tempAt("c2", 0.5), s.par.Tc, 0.01) && s.t === 0 && s.ctl.tap && s.flow.cross.dir === -1, "Recomeçar: tubos como no começo, o que estava aberto continua aberto");
  s.setPar({ src: "boiler", Th: 60 });
  ok(s.par.src === "boiler" && s.par.Th === 60 && s.ctl.tap && s.ctl.gq && near(s.tempAt("h1", 0.5), 60, 0.01), "trocar um dado refaz a rede e mantém o que estava aberto");
  ok(A.crossPar({ pH: "x", Th: 20, tBath: 80 }).pH === 12 && A.crossPar({ Th: 20 }).Th === 36 && A.crossPar({ tBath: 80, Th: 40 }).tBath === 39, "dados fora da faixa voltam para a faixa");
  // pedaços de uma poligonal (para pintar cada trecho com a sua temperatura)
  const pa = [[0, 0], [2, 0], [2, 2]];
  const mid = A.pathAt(pa, 0.75), sl = A.pathSlice(pa, 0.25, 0.75);
  ok(near(mid.p[0], 2, 1e-9) && near(mid.p[1], 1, 1e-9) && mid.dir[1] === 1 && sl.length === 3 && near(sl[0][0], 1, 1e-9) && sl[1][0] === 2 && sl[1][1] === 0 && near(sl[2][1], 1, 1e-9), "posição e pedaço ao longo de um trecho", [mid, sl]);
}

console.log(`\n${pass} ok, ${failN} falhas`);
process.exit(failN ? 1 : 0);
