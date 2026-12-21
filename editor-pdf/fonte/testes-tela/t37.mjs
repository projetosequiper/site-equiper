// 3.37: a escala é uma só para o PDF em todas as ferramentas — o Croqui calibra e escolhe a mesma escala do Medir (e acompanha
// quando ela muda em outra ferramenta); a calibração guardada no croqui volta a valer ao reabrir. Vale para todas as marcas.
// Só na interna: desenhando um tubo da Água quente, o botão direito termina (igual ao Enter).
import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
const p = page;
const PT50 = 25.4 / 72 * 50 / 1000, PT100 = 25.4 / 72 * 100 / 1000;
const plan = async () => (await objects(p, 0)).find((o) => o.kind === "plan");
const click = async (x, y, opt) => { const c = await pt(p, 0, x, y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y, opt); await p.waitForTimeout(120); };
const docScale = () => p.evaluate(() => EQP.areasState().scale);
try {
  ok(await open(p, "areas/planta_texto.pdf"), "abre a planta (1:50 escrita na folha)");
  await idle(p);
  const B = await p.evaluate(() => EQP.BRAND);
  console.log("marca:", B.id, "água quente:", B.agua);
  await p.evaluate(() => EQP.setTool("plan")); await p.waitForTimeout(400);
  let pan = await p.textContent("#panel");
  ok(/lida da folha/.test(pan) && await p.isVisible("#panel button >> text=Calibrar com uma medida"), "Croqui: mostra a escala da folha e tem o botão Calibrar com uma medida", pan.slice(0, 200));
  ok((await p.inputValue("#panel select[aria-label='Escala da folha']")) === "50", "escala 1:50, a mesma do Medir");
  await p.click("#panel button >> text=Parede"); await p.waitForTimeout(150);
  await click(300, 700); await click(400, 700); await p.keyboard.press("Enter"); await idle(p); await p.waitForTimeout(300);
  let pl = await plan();
  ok(pl && pl.props.m.walls.length === 1 && Math.abs(pl.props.m.mpp - PT50) < 1e-9 && /lida da folha/.test(pl.props.m.scale.src), "parede desenhada em 1:50 (a escala da folha)", pl && [pl.props.m.mpp, pl.props.m.scale]);
  // calibrar pelo Croqui: vale para o documento
  await p.click("#panel button >> text=Calibrar com uma medida"); await p.waitForTimeout(200);
  ok(await p.isVisible("#panel button >> text=Clique nos 2 pontos…"), "o botão fica esperando os dois pontos");
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  ok(await p.isVisible("#panel button >> text=Calibrar com uma medida"), "Esc cancela a calibração");
  await p.click("#panel button >> text=Calibrar com uma medida"); await p.waitForTimeout(200);
  // 3.38: o campo já vem com o que a medida dá na escala atual; Enter sem mudar só confere
  await click(300, 640); await click(400, 640); await p.waitForSelector("#dialogs input");
  const pre = await p.inputValue("#dialogs input"), preTxt = await p.textContent("#dialogs");
  ok(/^\d+,\d\d$/.test(pre) && preTxt.includes("essa medida dá " + pre + " m") && /lida da folha/.test(preTxt), "calibrar: o campo já vem com a medida na escala atual", [pre, preTxt.slice(0, 160)]);
  await p.keyboard.press("Enter"); await p.waitForTimeout(500);
  ok((await docScale()) == null && /Escala conferida/.test(await p.textContent("#toasts, .toasts, body")), "Enter sem mudar: a escala fica como está (conferida)", await docScale());
  await p.click("#panel button >> text=Calibrar com uma medida"); await p.waitForTimeout(200);
  await click(300, 640); await click(400, 640); await p.waitForSelector("#dialogs input");
  await p.fill("#dialogs input", "3,50"); await p.keyboard.press("Enter"); await idle(p); await p.waitForTimeout(400);
  pl = await plan();
  let sc = await docScale();
  ok(sc && sc.kind === "cal" && Math.abs(sc.mpp / 0.035 - 1) < 0.03, "calibrar no Croqui muda a escala do PDF", sc);
  ok(Math.abs(pl.props.m.mpp - sc.mpp) < 1e-9 && pl.props.m.scale.cal && /calibrada/.test(pl.props.m.scale.src) && pl.props.m.walls[0].a[0] === (await plan()).props.m.walls[0].a[0], "o croqui fica no lugar e passa para a escala calibrada (a calibração fica guardada nele)", [pl.props.m.mpp, pl.props.m.scale.src]);
  ok(/calibrada \(≈ 1:\d+\)/.test(await p.textContent("#panel")), "painel do Croqui mostra a escala calibrada");
  await p.screenshot({ path: S + "t37_croqui_" + B.id + ".png" });
  // o Medir usa a mesma
  await p.evaluate(() => EQP.setTool("areas")); await p.waitForTimeout(300);
  await p.click("#panel button:has-text('Distância')"); await p.waitForTimeout(300);
  const medTxt = await p.evaluate(() => [...document.querySelectorAll("#panel select option")].map((x) => x.textContent).join("|") + " || " + document.getElementById("panel").innerText.slice(0, 400));
  ok(/Calibrada ≈ 1:|calibrada \(≈ 1:/.test(medTxt), "o Medir usa a calibração feita no Croqui", medTxt.slice(0, 200));
  // mudar no Medir: o croqui acompanha
  await p.selectOption("#panel .sec select >> nth=0", "100").catch(async () => { await p.selectOption("#panel select >> nth=0", "100"); });
  await idle(p); await p.waitForTimeout(400);
  pl = await plan();
  ok(Math.abs(pl.props.m.mpp - PT100) < 1e-9 && pl.props.m.scale.src === "1:100" && !pl.props.m.scale.cal, "escala 1:100 no Medir: o croqui acompanha", [pl.props.m.mpp, pl.props.m.scale]);
  // mudar no Croqui (com confirmação): vale para o Medir
  await p.evaluate(() => EQP.setTool("plan")); await p.waitForTimeout(400);
  ok((await p.inputValue("#panel select[aria-label='Escala da folha']")) === "100", "o Croqui mostra a escala escolhida no Medir");
  await p.selectOption("#panel select[aria-label='Escala da folha']", "50"); await p.waitForTimeout(300);
  ok(/vale|uma só para o PDF/.test(await p.textContent("#dialogs")), "avisa que a escala é uma só para o PDF");
  await p.click("#dialogs button >> text=Mudar a escala"); await idle(p); await p.waitForTimeout(400);
  pl = await plan(); sc = await docScale();
  ok(sc && sc.kind === "scale" && sc.denom === 50 && Math.abs(pl.props.m.mpp - PT50) < 1e-9, "escala 1:50 escolhida no Croqui vale para o PDF", [sc, pl.props.m.mpp]);
  // ao reabrir: a calibração guardada no croqui volta a valer nas outras ferramentas (simulado: documento sem escala escolhida)
  await p.click("#panel button >> text=Calibrar com uma medida"); await p.waitForTimeout(200);
  await click(300, 640); await click(400, 640);
  await p.fill("#dialogs input", "2,00"); await p.keyboard.press("Enter"); await idle(p); await p.waitForTimeout(400);
  const calMpp = (await docScale()).mpp;
  await p.evaluate(() => { EQP.areasState().scale = null; });
  await p.evaluate(() => EQP.setTool("areas")); await p.waitForTimeout(700);
  sc = await docScale();
  ok(sc && sc.kind === "cal" && Math.abs(sc.mpp - calMpp) < 1e-9, "ao entrar no Medir, a calibração guardada no croqui volta a valer", sc);
  await p.evaluate(() => { EQP.areasState().scale = null; });
  await p.evaluate(() => EQP.setTool("plan")); await p.waitForTimeout(700);
  sc = await docScale();
  ok(sc && sc.kind === "cal" && /calibrada/.test(await p.textContent("#panel")), "e ao entrar no Croqui também", sc);
  // Desfazer volta a escala do croqui
  await p.keyboard.press("Control+z"); await idle(p); await p.waitForTimeout(300);
  ok(Math.abs((await plan()).props.m.mpp - PT50) < 1e-9, "Desfazer volta o croqui para a escala anterior");
  // só na interna: Água quente, botão direito termina o tubo
  const temAgua = await p.evaluate(() => !!document.querySelector('#rail .tool[data-tool="agua"]'));
  ok(temAgua === (B.id === "equiper"), "Água quente só na versão interna da Equiper", [B.id, temAgua]);
  if (temAgua) {
    await p.evaluate(() => EQP.setTool("agua")); await p.waitForTimeout(300);
    await p.click("#panel button.plan-mode >> text=Tubos"); await p.waitForTimeout(150);
    await click(600, 200); await click(700, 200);
    await click(760, 240, { button: "right" }); await idle(p); await p.waitForTimeout(300);
    const aq = (await objects(p, 0)).find((o) => o.kind === "aq");
    ok(aq && aq.props.m.pipes.length === 1 && aq.props.m.pipes[0].pts.length === 2 && aq.props.m.pipes[0].role === "ida", "desenhando um tubo, o botão direito termina (igual ao Enter)", aq && aq.props.m.pipes.map((x) => [x.role, x.pts.length]));
    ok(/botão direito do mouse/.test(await p.textContent("#panel")), "a dica do painel fala do botão direito");
    ok(Math.abs(aq.props.m.mpp - (await docScale()).mpp) < 1e-9, "e o circuito nasce na escala calibrada do documento");
  }
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const f = report();
await browser.close();
process.exit(f ? 1 : 0);
