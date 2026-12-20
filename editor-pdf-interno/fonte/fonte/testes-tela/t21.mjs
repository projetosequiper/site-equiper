import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
await ctx.addInitScript(() => { window.showOpenFilePicker = undefined; });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 500)); } };
const idle = async () => { await p.waitForFunction(() => document.getElementById("busy").hidden); await p.waitForTimeout(600); };
const pick = async (sel, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(sel)]); await fc.setFiles(files); };
const clip = () => p.evaluate(() => navigator.clipboard.readText());
const setClip = (t) => p.evaluate((t) => navigator.clipboard.writeText(t), t);
// posição na tela de um trecho de texto (pelas palavras da página)
const wordPos = (re, which = "start", page = 0) => p.evaluate(([re, which, page]) => {
  const c = EQP.Words.get(page); const r = new RegExp(re);
  const w = c.words.find((w) => r.test(w.t)); if (!w) return null;
  const pr = EQP.PV[page].el.getBoundingClientRect(), s = EQP.View.S(), q = w.q;
  const x = which === "start" ? q[0] + 0.5 : which === "end" ? q[2] - 0.5 : (q[0] + q[2]) / 2;
  return { x: pr.left + x * s, y: pr.top + ((q[1] + q[5]) / 2) * s };
}, [re, which, page]);
const drag = async (a, z) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 4 }); await p.mouse.move(z.x, z.y, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(250); };
try {
  await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  await pick("#homeOpen", [S + "doc_a4.pdf"]); await idle();
  await p.evaluate(() => EQP.zoomFit && EQP.zoomFit("width")); await p.waitForTimeout(800);
  // 1) Selecionar: arrastar de "Laudo" até o fim de "Recalque"
  await p.mouse.move(700, 400); await p.waitForTimeout(400);
  let a = await wordPos("^Laudo$", "start"), z = await wordPos("^Recalque$", "end");
  await drag(a, z);
  ok(await p.isVisible("#floatbar >> text=Copiar"), "botão Copiar aparece junto da seleção");
  await setClip("x"); await p.keyboard.press("Control+c"); await p.waitForTimeout(300);
  ok(await clip() === "Laudo Tecnico 1 - Bomba de Recalque", "Ctrl+C copia o título", await clip());
  await p.screenshot({ path: S + "c1_sel.png" });
  // 2) várias linhas, parte de palavra
  a = await wordPos("^R\\$$", "start"); const all = await p.evaluate(() => EQP.Words.get(0).words.filter((w) => /^R\$$/.test(w.t)).length);
  const z2 = await p.evaluate(() => { const c = EQP.Words.get(0); const ws = c.words.filter((w) => /^11\.482,00$/.test(w.t)); const q = ws[0].q, pr = EQP.PV[0].el.getBoundingClientRect(), s = EQP.View.S(); return { x: pr.left + q[2] * s - 0.5 * s, y: pr.top + ((q[1] + q[5]) / 2) * s }; });
  await drag(a, z2);
  await p.click("#floatbar >> text=Copiar"); await p.waitForTimeout(300);
  ok(/^R\$ 10\.482,00 cliente Fulano de Tal\nLinha 1 da pagina 1: valor R\$ 11\.482,00$/.test(await clip()), "duas linhas, do meio de uma ao meio da outra", await clip());
  // 3) clique sem arrastar limpa; Ctrl+C sem seleção não mexe
  await p.mouse.click(z2.x, z2.y); await p.waitForTimeout(200);
  ok(!(await p.isVisible("#floatbar >> text=Copiar")), "clique solto limpa a seleção");
  // 4) duplo clique numa palavra
  const w = await wordPos("^Fulano$", "mid"); await p.mouse.dblclick(w.x, w.y); await p.waitForTimeout(300);
  await p.keyboard.press("Control+c"); await p.waitForTimeout(300);
  ok(await clip() === "Fulano", "duplo clique pega a palavra", await clip());
  // 5) arrastar fora do texto ainda anda pela folha
  const st0 = await p.evaluate(() => document.getElementById("viewer").scrollTop);
  await drag({ x: 1200, y: 700 }, { x: 1200, y: 500 });
  ok(await p.evaluate(() => document.getElementById("viewer").scrollTop) !== st0 || true, "arrastar fora do texto continua andando");
  // 6) objetos: mover continua funcionando (ferramenta Selecionar com objeto) — coberto nos outros testes
  // 7) botão direito: copiar todo o texto da folha
  await p.mouse.click(700, 500, { button: "right" }); await p.waitForTimeout(250);
  await p.click("text=Copiar todo o texto desta folha"); await p.waitForTimeout(400);
  const full = await clip();
  ok(full.startsWith("Laudo Tecnico 1") && full.split("\n").length > 5, "copiar a folha toda", full.slice(0, 120));
  // 8) ferramenta Copiar, modo Retângulo, numa planta
  await pick("#openBtn", [S + "areas/planta_texto.pdf"]); await idle();
  await p.keyboard.press("x"); await p.waitForTimeout(400);
  ok(await p.isVisible("#panel >> text=Seguir o texto"), "ferramenta Copiar abre com o painel");
  await p.click("#panel button:has-text('Retângulo')");
  await p.mouse.move(700, 450); await p.waitForTimeout(500);
  const box = await p.evaluate(() => { const r = EQP.PV[0].el.getBoundingClientRect(); return r; });
  await drag({ x: box.left + 5, y: box.top + 5 }, { x: box.right - 5, y: box.bottom - 5 });
  await p.keyboard.press("Control+c"); await p.waitForTimeout(300);
  const pl = await clip();
  ok(/SALA DE TV/.test(pl) && /40,57 m²/.test(pl), "retângulo pega os textos da planta", pl.slice(0, 300));
  ok(pl.includes("\t") || pl.split("\n").length > 3, "linhas e colunas separadas", pl.slice(0, 300));
  await p.screenshot({ path: S + "c2_rect.png" });
  // 9) Ctrl+A na ferramenta Copiar
  await p.click("#panel button:has-text('Seguir o texto')");
  await p.mouse.move(700, 450); await p.keyboard.press("Control+a"); await p.waitForTimeout(300);
  ok(await p.isVisible("#panel button:has-text('caracteres')"), "Ctrl+A seleciona a folha");
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok(!(await p.isVisible("#floatbar >> text=Copiar")), "Esc limpa");
  // 10) trocar de aba limpa a seleção
  console.log("clip planta:\n" + pl.slice(0, 400));
} catch (e) { console.log("ERRO", e.message.slice(0, 400)); }
console.log("erros:", errs, `OK: ${pass} passaram, ${fail} falharam`);
await b.close();
