// 3.38: o texto das medidas é preso à folha e proporcional à escala (todas as marcas) — aproximando a vista ele cresce com a
// planta; em escala mais ampliada que 1:50 cresce na proporção; nunca fica menor que 11 px na tela.
import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page: p, errs } = await start();
const click = async (x, y) => { let c = await pt(p, 0, x, y); if (!c) { await p.waitForTimeout(250); c = await pt(p, 0, x, y); } await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y); await p.waitForTimeout(150); };
const zoomTo = async (z) => { await p.evaluate((z) => { const v = document.getElementById("viewer"), r = v.getBoundingClientRect(); for (let k = 0; k < 80 && Math.abs(EQP.View.zoom / z - 1) > 0.02; k++) v.dispatchEvent(new WheelEvent("wheel", { deltaY: EQP.View.zoom < z ? -40 : 40, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true })); }, z); await p.waitForTimeout(700); };
const lab = () => p.evaluate(() => { const t = [...document.querySelectorAll("text.m-area-t.seg")].find((x) => /\d m$/.test(x.textContent)); return t ? { fs: parseFloat(getComputedStyle(t).fontSize), attr: +t.getAttribute("font-size"), px: t.getBoundingClientRect().height, txt: t.textContent, S: EQP.View.S() } : null; });
try {
  ok(await open(p, "areas/planta_texto.pdf"), "abre a planta (1:50)"); await idle(p);
  await p.keyboard.press("m"); await p.waitForTimeout(300);
  await p.click(".mode-grid button:has(span:text-is('Distância'))"); await p.waitForTimeout(150);
  await click(300, 640); await click(400, 640); await p.waitForTimeout(300);
  // vista afastada: mantém o mínimo de 11 px na tela
  await zoomTo(0.6);
  let a = await lab();
  ok(a && Math.abs(a.fs - a.attr) < 0.01 && a.px > 9, "o tamanho pedido é o que aparece (a folha de estilo não passa por cima)", a);
  ok(a && Math.abs(a.fs * a.S - 11) < 0.05 && a.fs > 7, "vista afastada: o texto da medida não fica menor que 11 px na tela", a);
  // vista aproximada: o texto fica preso à folha (7 pt em 1:50) e cresce com a planta
  await zoomTo(4);
  let b = await lab();
  ok(b && Math.abs(b.fs - 7) < 1e-6 && b.fs * b.S > 25 && b.px > 25, "aproximando, o texto cresce com a planta (7 pt da folha em 1:50)", b);
  await p.screenshot({ path: S + "t39_zoom.png" });
  await zoomTo(8);
  let c = await lab();
  ok(c && Math.abs(c.fs - 7) < 1e-6 && Math.abs(c.fs * c.S / (b.fs * b.S) - c.S / b.S) < 1e-6 && c.S > b.S * 1.8, "o dobro do zoom dá o dobro do texto na tela", [b, c]);
  // escala mais ampliada: 1:25 dobra o texto; 1:100 fica igual a 1:50
  await zoomTo(4);
  await p.selectOption("#panel select[aria-label='Escala']", "25"); await idle(p); await p.waitForTimeout(500);
  let d = await lab();
  ok(d && Math.abs(d.fs - 14) < 1e-6 && /^1,76 m$|^1,77 m$|m$/.test(d.txt), "em 1:25 o texto dobra (14 pt)", d);
  await p.selectOption("#panel select[aria-label='Escala']", "100"); await idle(p); await p.waitForTimeout(500);
  let e = await lab();
  ok(e && Math.abs(e.fs - 7) < 1e-6, "em 1:100 fica como em 1:50 (não diminui)", e);
  // texto escrito na folha (comprimento do trajeto): cresce com a escala e nunca fica menor que antes
  await p.selectOption("#panel select[aria-label='Escala']", "50"); await idle(p); await p.waitForTimeout(300);
  await p.click(".mode-grid button:has(span:text-is('Trajeto'))"); await p.waitForTimeout(150);
  const drawOn = await p.evaluate(() => EQP.Areas.drawPath);
  await click(300, 600); await click(420, 600); await p.keyboard.press("Enter"); await idle(p); await p.waitForTimeout(400);
  const t50 = (await objects(p, 0)).filter((o) => o.kind === "text" && / m$/.test(o.props.text || "")).map((o) => o.props.size);
  await p.selectOption("#panel select[aria-label='Escala']", "20"); await idle(p); await p.waitForTimeout(400);
  await click(300, 560); await click(420, 560); await p.keyboard.press("Enter"); await idle(p); await p.waitForTimeout(400);
  const t10 = (await objects(p, 0)).filter((o) => o.kind === "text" && / m$/.test(o.props.text || "")).map((o) => o.props.size);
  if (drawOn) ok(t10.length >= 1 && Math.max(...t10) === 17.5 && t50.every((x) => x >= 7 && x <= 12), "comprimento do trajeto escrito na folha: 17,5 pt em 1:20", [t50, t10]);
  else console.log("(desenhar o trajeto na folha está desligado; conferência pulada)");
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const f = report();
await browser.close();
process.exit(f ? 1 : 0);
