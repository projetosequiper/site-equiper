import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const M = 20 * 72 / 25.4, X0 = 60, Y0 = 80, H = 841.8897637795277;
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
await ctx.addInitScript(() => { delete window.showOpenFilePicker; window.showOpenFilePicker = undefined; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 400)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden); await p.waitForTimeout(450); };
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
// ponto em metros da planta → tela (o PDF tem y para cima; o editor, para baixo)
const room = (x, y) => [X0 + x * M, H - (Y0 + 2.2 * M + y * M)];
const scr = async (pt) => p.evaluate(([x, y]) => { const r = EQP.PV[0].el.getBoundingClientRect(), s = EQP.View.S(); return { x: r.left + x * s, y: r.top + y * s }; }, pt);
const click = async (pt, opt) => { const c = await scr(pt); await p.mouse.move(c.x, c.y); await p.waitForTimeout(60); await p.mouse.click(c.x, c.y, opt); await p.waitForTimeout(150); };
const items = () => p.evaluate(() => [...document.querySelectorAll("#panel .mk")].map((x) => x.querySelector(".mk-t").textContent + "=" + x.querySelector(".mk-v").textContent));
const total = () => p.evaluate(() => document.querySelector(".mk-sum b").textContent);
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await pick("#homeOpen", [S + "areas/planta_texto.pdf"]); await idle();
  await p.evaluate(() => EQP.setTool("areas")); await p.waitForTimeout(700);
  ok(await p.isVisible(".mode-grid >> text=Ler áreas"), "ferramenta Áreas aberta");
  // clica no meio de cada ambiente (não exatamente no número)
  await click(room(3.0, 1.2));             // varanda: abaixo do texto
  await click(room(6.2 + 3.5, 4.5));       // sala: acima do nome
  await click(room(6.2 + 1.4, 5.996 + 1.443));  // gourmet: no centro
  await click(room(13.4 + 0.75, 3.2 + 0.4));    // lavabo
  await click(room(0.8, -2.0 + 0.3));           // sauna
  await click(room(13.4 + 0.5, 0.3));           // circ
  let it = await items();
  ok(JSON.stringify(it) === JSON.stringify(["VARANDA ABERTA=32,70", "SALA DE TV=40,57", "ÁREA GOURMET=8,08", "LAVABO=2,67", "SAUNA=2,44", "CIRC.=1,67"]), "acha nome e área de cada ambiente", it);
  ok(await total() === "88,13 m²", "total correto", await total());
  await p.screenshot({ path: S + "b0_areas.png" });
  // clicar de novo tira da soma
  await click(room(6.2 + 3.5, 4.5));
  ok((await items()).length === 5 && await total() === "47,56 m²", "clicar de novo tira", [await items(), await total()]);
  // copiar
  await p.click("#panel button:has-text('Copiar')"); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  ok(/VARANDA ABERTA\t32,70/.test(clip) && /TOTAL\t47,56/.test(clip), "copiar leva a lista com o total", clip);
  // medir a sala (7,0 x 5,796) com a escala lida da folha
  await p.click(".mode-grid button:has(span:text-is('Área'))"); await p.waitForTimeout(300);
  ok(await p.isVisible("text=Usando 1:50 (lida da folha)"), "escala lida da folha");
  for (const pt of [room(6.2, 0), room(13.2, 0), room(13.2, 5.796), room(6.2, 5.796)]) await click(pt);
  await p.screenshot({ path: S + "b1_medindo.png" });
  await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  it = await items();
  ok(it.some((x) => /^Medição 1=40,57$/.test(x)), "medição da sala ≈ 40,57 m² (7,00 × 5,796)", it);
  // Shift: lados retos mesmo com o mouse torto
  await click(room(0, 0)); await p.keyboard.down("Shift");
  await click(room(6.0, 0.15)); await click(room(5.9, 5.45)); await click(room(0.1, 5.45));
  await p.keyboard.up("Shift");
  if (0) console.log("   pontos antes de fechar (m):", JSON.stringify(await p.evaluate(([M, X0, Y0, H]) => EQP.Areas.draft.pts.map(([x, y]) => [+((x - X0) / M).toFixed(3), +(((H - y) - Y0 - 2.2 * M) / M).toFixed(3)]), [M, X0, Y0, H])));
  await click(room(0, 0));                  // clicar no primeiro ponto fecha
  it = await items();
  // com Shift: (0,0) (6,0) (6,5.45) (0.1,5.45) → trapézio = (6 + 5,9) / 2 × 5,45 = 32,43
  ok(it.some((x) => /^Medição 2=32,4[234]$/.test(x)), "Shift deixa reto e clicar no 1º ponto fecha (≈ 32,43)", it);
  // calibrar com a parede de 7,00 m da sala, escolhendo errado antes (1:100)
  await p.selectOption("#panel select", "100"); await p.waitForTimeout(200);
  ok((await items()).some((x) => /^Medição 1=162,2[89]$/.test(x)), "trocar a escala recalcula (1:100 → 4×)", await items());
  await p.click("#panel button:has-text('Calibrar')"); await p.waitForTimeout(200);
  await click(room(6.2, 0)); await click(room(13.2, 0));
  await p.fill("#dialogs input", "7,00"); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  it = await items();
  ok(it.some((x) => /^Medição 1=40,57$/.test(x)) && /≈ 1:(49|50|51)\b/.test(await p.textContent("#panel")), "calibrar com a cota de 7,00 m volta a 1:50", it);
  // inserir o quadro na folha
  await p.click("#panel button:has-text('Inserir na folha')"); await p.waitForTimeout(200);
  await click(room(15.5, 4.0)); await idle();
  const obj = await p.evaluate(() => EQP.Engine.call("objects", 0).then((o) => o.filter((x) => x.kind === "text").map((x) => x.props.text)));
  ok(obj.length === 1 && /ÁREA TOTAL: /.test(obj[0]) && /SAUNA: 2,44 m²/.test(obj[0]), "quadro de áreas inserido na folha", obj);
  // planta sem texto: avisa e sugere Medir
  await pick("#openBtn", [S + "areas/planta_sem_texto.pdf"]); await idle();
  await p.evaluate(() => EQP.setTool("areas")); await p.click(".mode-grid button:has-text('Ler áreas')"); await p.waitForTimeout(900);
  ok(await p.isVisible("text=Não encontrei áreas escritas nesta folha"), "planta sem texto: avisa e sugere Medir");
  ok((await items()).length === 0, "cada aba tem a sua lista");
  // painel fechado: clicar na planta sem texto oferece "Medir agora", que abre o painel no modo Medir
  ok(await p.isVisible("#panel button:has-text('Medir na planta')"), "botão Medir na planta no aviso");
  await p.evaluate(() => EQP.setTool("select"));
  await p.evaluate(() => { document.body.classList.add("side-off"); document.getElementById("sideOpen").hidden = false; });
  await p.evaluate(() => EQP.setTool("areas")); await p.waitForTimeout(300);
  ok(!(await p.evaluate(() => document.body.classList.contains("side-off"))), "entrar em Áreas abre o painel da direita");
  await p.evaluate(() => { document.body.classList.add("side-off"); document.getElementById("sideOpen").hidden = false; });
  const c0 = await p.evaluate(() => { const r = EQP.PV[0].el.getBoundingClientRect(); return { x: r.left + r.width * 0.4, y: r.top + r.height * 0.4 }; });
  await p.mouse.click(c0.x, c0.y); await p.waitForTimeout(300);
  ok(await p.isVisible(".toast button:has-text('Medir agora')"), "aviso traz o botão Medir agora");
  await p.click(".toast button:has-text('Medir agora')"); await p.waitForTimeout(300);
  ok(!(await p.evaluate(() => document.body.classList.contains("side-off"))) && await p.isVisible("#panel >> text=Escala"), "Medir agora abre o painel no modo Medir");
  await p.screenshot({ path: S + "b10_medir.png" });
  await p.click(".mode-grid button:has-text('Ler áreas')");
  await p.click(".tab >> nth=0"); await idle(); await p.waitForTimeout(300);
  ok((await items()).length === 7, "voltando à aba, a lista continua", (await items()).length);
} catch (e) { console.log("ERRO", e.message.slice(0, 300)); await p.screenshot({ path: S + "b9_err.png" }); }
console.log("erros:", errs.slice(0, 5), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
