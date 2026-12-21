// Girar carimbos, marcas, equipamentos e imagens (bolinha, botões, R, digitar o ângulo, girar ao colocar).
import { start, open, pt, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
const p = page;
const stamps = async () => (await objects(p, 0)).filter((o) => o.kind === "stamp" || o.kind === "image");
const one = async (id) => (await objects(p, 0)).find((o) => o.id === id);
try {
  ok(await open(p, "doc_a4.pdf"), "abre doc_a4");
  await idle(p);
  // 1) girar ao colocar: escolhe APROVADO, gira 90° pelo painel e clica na folha
  await p.evaluate(() => EQP.setTool("library")); await p.waitForTimeout(300);
  await p.click(".lib-item[title='APROVADO']"); await p.waitForTimeout(200);
  ok(await p.isVisible("#panel >> text=Girar ao colocar"), "Carimbos tem “Girar ao colocar”");
  await p.click("#panel .rot-row button[title^='90° para a direita']"); await p.waitForTimeout(150);
  ok((await p.textContent("#panel .rot-val")).trim() === "90°", "painel mostra 90°", await p.textContent("#panel .rot-val"));
  const c1 = await pt(p, 0, 420, 300);
  await p.mouse.move(c1.x, c1.y); await p.waitForTimeout(150);
  ok(await p.evaluate(() => !!document.querySelector("polygon.m-draw")), "prévia girada aparece no lugar");
  await p.screenshot({ path: S + "r1_previa.png" });
  await p.mouse.click(c1.x, c1.y); await idle(p);
  let L = await stamps();
  const s1 = L[0];
  ok(L.length === 1 && s1.props.rot === 90 && (s1.bounds[3] - s1.bounds[1]) > (s1.bounds[2] - s1.bounds[0]), "carimbo entrou girado 90° (em pé)", L.map((o) => [o.props.rot, o.bounds.map(Math.round)]));
  const cx1 = (s1.bounds[0] + s1.bounds[2]) / 2, cy1 = (s1.bounds[1] + s1.bounds[3]) / 2;
  ok(Math.abs(cx1 - 420) < 1 && Math.abs(cy1 - 300) < 1, "centrado onde clicou", [cx1, cy1]);
  // tecla R enquanto escolhe o lugar
  await p.keyboard.press("r"); await p.waitForTimeout(150);
  ok((await p.textContent("#panel .rot-val")).trim() === "180°", "R gira mais 90° antes de colocar");
  await p.keyboard.press("Shift+R"); await p.keyboard.press("Shift+R"); await p.waitForTimeout(150);
  ok((await p.textContent("#panel .rot-val")).trim() === "0°", "Shift+R volta");
  await p.keyboard.press("Escape"); await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  // 2) selecionar e girar pela barra
  await p.evaluate(() => EQP.setTool("select"));
  const cc = await pt(p, 0, cx1, cy1);
  await p.mouse.click(cc.x, cc.y); await p.waitForTimeout(300);
  ok(await p.isVisible("#floatbar .fb-angle"), "barra do carimbo tem o ângulo");
  ok((await p.textContent("#floatbar .fb-angle")).trim() === "90°", "mostra 90°", await p.textContent("#floatbar .fb-angle"));
  await p.click("#floatbar button[title^='Girar 90° para a esquerda']"); await idle(p);
  let o = await one(s1.id);
  ok(!o.props.rot && (o.bounds[2] - o.bounds[0]) > (o.bounds[3] - o.bounds[1]), "↺ deixa deitado de novo (0°)", o.props);
  // tecla R com o carimbo selecionado
  await p.keyboard.press("r"); await idle(p);
  o = await one(s1.id);
  ok(o.props.rot === 90, "R gira o selecionado 90°", o.props);
  // 3) digitar o ângulo
  await p.click("#floatbar .fb-angle"); await p.waitForTimeout(200);
  await p.fill("#dialogs input", "45"); await p.keyboard.press("Enter"); await idle(p);
  o = await one(s1.id);
  ok(o.props.rot === 45, "ângulo digitado (45°)", o.props);
  // 4) arrastar a bolinha: de 45° para cerca de 135° (Shift: de 15 em 15)
  const grip = await p.evaluate(() => { const g = document.querySelector(".grip.rot"); if (!g) return null; const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  ok(!!grip, "bolinha de girar aparece acima do carimbo");
  await p.screenshot({ path: S + "r2_selecionado.png" });
  const ctr = await pt(p, 0, (o.bounds[0] + o.bounds[2]) / 2, (o.bounds[1] + o.bounds[3]) / 2);
  const rad = Math.hypot(grip.x - ctr.x, grip.y - ctr.y);
  await p.mouse.move(grip.x, grip.y); await p.mouse.down();
  await p.keyboard.down("Shift");
  for (let k = 1; k <= 10; k++) { const a = -Math.PI / 2 + (Math.PI / 2) * k / 10; await p.mouse.move(ctr.x + rad * Math.cos(a), ctr.y + rad * Math.sin(a)); }
  await p.waitForTimeout(100);
  await p.screenshot({ path: S + "r3_girando.png" });
  await p.mouse.up(); await p.keyboard.up("Shift"); await idle(p);
  o = await one(s1.id);
  ok(o.props.rot === 135, "arrastar a bolinha gira (45° + 90° = 135°, com Shift de 15 em 15)", o.props);
  // 5) desfazer volta para 45°
  await p.keyboard.press("Control+z"); await idle(p);
  o = await one(s1.id);
  ok(o.props.rot === 45, "Ctrl+Z volta o giro", o.props);
  // 6) mudar o tamanho de um girado pelo canto mantém o ângulo
  await p.mouse.click(ctr.x, ctr.y); await p.waitForTimeout(300);
  const se = await p.evaluate(() => { const g = document.querySelector(".grip[data-h=se]"); const r = g.getBoundingClientRect(); return { x: r.left + 5, y: r.top + 5 }; });
  await p.mouse.move(se.x, se.y); await p.mouse.down(); await p.mouse.move(se.x + 40, se.y + 40, { steps: 5 }); await p.mouse.up(); await idle(p);
  const o2 = await one(s1.id);
  ok(o2.props.rot === 45 && o2.props.rw > o.props.rw * 1.1, "aumentar pelo canto mantém 45° e aumenta", [o.props.rw, o2.props.rw]);
  // 7) duplicar e girar a cópia não mexe no original
  await p.keyboard.press("Control+d"); await idle(p);
  L = await stamps();
  const copy = L.find((x) => x.id !== s1.id);
  ok(copy && copy.props.rot === 45, "duplicado mantém o giro", copy && copy.props);
  await p.evaluate((id) => EQP.Engine.call("updateObject", 0, id, { rot: 0 }), copy.id);
  ok((await one(s1.id)).props.rot === 45, "girar a cópia não mexe no original");
  // 8) equipamento (imagem) girado ao colocar
  await p.evaluate(() => EQP.setTool("library")); await p.waitForTimeout(300);
  const eq = await p.$(".lib-item.eq");
  if (eq) {
    await eq.click(); await p.waitForTimeout(200);
    await p.click("#panel .rot-row button[title^='90° para a esquerda']"); await p.waitForTimeout(100);
    const c3 = await pt(p, 0, 200, 600); await p.mouse.move(c3.x, c3.y); await p.mouse.click(c3.x, c3.y); await idle(p);
    let img = null;
    for (let k = 0; k < 20 && !img; k++) { img = (await stamps()).find((x) => x.kind === "image"); if (!img) await p.waitForTimeout(250); }   // o símbolo é desenhado antes de entrar
    ok(img && img.props.rot === -90, "equipamento entra girado −90°", img && img.props);
  } else ok(false, "achou um equipamento no painel");
  await p.screenshot({ path: S + "r4_folha.png" });
} catch (e) { console.log("ERRO", e.message.slice(0, 400)); await p.screenshot({ path: S + "r9_erro.png" }); }
report(errs);
await browser.close();
