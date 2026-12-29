// 3.54 (todas as versões): o Medir acha a escala escrita no carimbo (rótulo "Escala:" em cima, "1 : 50" embaixo) e já começa com
// ela, podendo trocar; avisa quando a folha tem mais de uma escala; "ESCADA 1:20" e "Prancha 1/5" não viram escala.
import { start, open, pt, idle, ok, report } from "./lib.mjs";
const { browser, page: p, errs } = await start();
const MM = 72 / 25.4;
const painel = () => p.evaluate(() => { const s = document.querySelector("#panel select[aria-label='Escala']"); return { op: s ? s.options[0].textContent : null, val: s ? s.value : null, txt: document.getElementById("panel").textContent }; });
const avisos = () => p.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((e) => e.textContent).join(" | "));
try {
  ok(await open(p, "escala/carimbo.pdf"), "abre a prancha com carimbo"); await idle(p);
  await p.evaluate(() => EQP.setTool("areas")); await p.waitForTimeout(600);
  await p.click(".mode-grid button:has(span:text-is('Área'))"); await p.waitForTimeout(500);
  let P = await painel();
  ok(P.op === "Lida da folha (1:50)" && P.val === "" && P.txt.includes("Usando 1:50 (lida da folha)."), "Medir já começa com a escala do carimbo (1:50)", [P.op, P.val, P.txt.slice(0, 200)]);
  // a sala desenhada tem 7 × 5 m em 1:50: canto de baixo à esquerda em (300, 600) no PDF; a folha tem 1684 de altura
  const X = 300, Y = 1684 - 600, W = 7000 / 50 * MM, H = 5000 / 50 * MM;
  for (const [x, y] of [[X, Y], [X + W, Y], [X + W, Y - H], [X, Y - H]]) { const c = await pt(p, 0, x, y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y); await p.waitForTimeout(150); }
  await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  const it = await p.evaluate(() => [...document.querySelectorAll("#panel .mk")].map((x) => x.querySelector(".mk-t").textContent + "=" + x.querySelector(".mk-v").textContent));
  ok(it.some((x) => /=35,00$/.test(x)) && !/Escolha a escala/.test(await avisos()), "mede sem perguntar a escala: a sala de 7 × 5 m dá 35,00 m²", [it, await avisos()]);
  // continua dando para trocar
  await p.selectOption("#panel select[aria-label='Escala']", "100"); await p.waitForTimeout(500);
  P = await painel(); ok(P.val === "100" && P.txt.includes("Usando 1:100."), "dá para trocar a escala na lista", [P.val, P.txt.slice(0, 160)]);
  await p.selectOption("#panel select[aria-label='Escala']", ""); await p.waitForTimeout(400);
  P = await painel(); ok(P.txt.includes("Usando 1:50 (lida da folha)."), "e voltar para a lida da folha");
  ok(!/mais de uma escala/.test(P.txt), "com uma escala só, sem aviso de várias");
  // croqui: a mesma escala
  await p.evaluate(() => EQP.setTool("plan")); await p.waitForTimeout(600);
  ok((await p.inputValue("#panel select[aria-label='Escala da folha']")) === "50" && (await p.textContent("#panel")).includes("lida da folha"), "Croqui: a mesma escala do carimbo");
  // folha com mais de uma escala
  ok(await open(p, "escala/indicada.pdf"), "abre a prancha com várias escalas"); await idle(p);
  await p.evaluate(() => EQP.setTool("areas")); await p.waitForTimeout(600);
  await p.click(".mode-grid button:has(span:text-is('Área'))"); await p.waitForTimeout(500);
  P = await painel();
  ok(P.op === "Lida da folha (1:50)" && /Há mais de uma escala escrita nesta folha \(1:50, 1:20\)/.test(P.txt), "várias escalas: usa a que aparece mais e avisa (o 1/5 da prancha não entra)", [P.op, P.txt.slice(0, 260)]);
  // o que não é escala
  ok(await open(p, "escala/escada.pdf"), "abre a folha sem escala"); await idle(p);
  await p.evaluate(() => EQP.setTool("areas")); await p.waitForTimeout(600);
  await p.click(".mode-grid button:has(span:text-is('Área'))"); await p.waitForTimeout(500);
  P = await painel();
  ok(P.op === "Escolha…" && P.txt.includes("Sem escala: escolha acima ou calibre numa cota."), "\"ESCADA 1:20\" e traço 1:3 não viram escala", [P.op, P.txt.slice(0, 160)]);
  ok(!errs.length, "sem erros no console", errs.slice(0, 3));
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
report(); await browser.close();
