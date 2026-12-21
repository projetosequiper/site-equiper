// 3.32: versão cedida a amigos e parceiros (build "amigos", publicada em editor-pdf/) — sem a Água quente e sem "uso interno".
// Rodar com EQP_URL=http://localhost:8766/ servindo dist-amigos/. Contra a versão interna (dist/), confere o contrário.
import { start, open, idle, ok, report, S } from "./lib.mjs";
const { browser, page, errs } = await start();
const p = page;
try {
  const B = await p.evaluate(() => EQP.BRAND);
  const guest = !!B.guest;
  console.log("versão:", guest ? "amigos e parceiros" : B.id === "equiper" ? "interna" : B.short, JSON.stringify({ p: B.p, w: B.w, db: B.db }));
  const DADOS = { equiper: ["eqp", "equiper-editor-pdf"], amigos: ["eqp", "equiper-editor-pdf"], braziline: ["brz", "braziline-editor-pdf"], laer: ["laer", "laer-editor-pdf"], zd: ["zd", "zd-editor-pdf"] }[B.id];
  ok(DADOS && B.p === DADOS[0] && B.db === DADOS[1], "os dados guardados continuam no mesmo lugar (assinaturas e preferências não se perdem)", [B.id, B.p, B.db]);
  const bar = (await p.innerText(".lg-cell.brandcell >> nth=1")).replace(/\s+/g, " ").trim();
  const agua = await p.evaluate(() => !!document.querySelector('#rail .tool[data-tool="agua"]'));
  await p.evaluate(() => EQP.helpDialog("sobre")); await p.waitForTimeout(300);
  const sobre = await p.textContent(".help");
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  await p.evaluate(() => EQP.helpDialog("uso")); await p.waitForTimeout(300);
  const uso = await p.textContent(".help");
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  const man = await (await p.request.get(p.url().replace(/\?.*$/, "") + "manifest.json")).json();
  const meta = await p.getAttribute('meta[name="description"]', "content");
  if (guest) {
    ok(bar === "Cedido a amigos e parceiros", "barra de baixo: Cedido a amigos e parceiros", bar);
    ok(!agua, "sem o botão Água quente");
    ok(!/uso interno/i.test(sobre), "Sobre sem “uso interno”");
    ok(/presente da Equiper Engenharia para amigos e parceiros/.test(sobre), "Sobre com a mensagem para amigos e parceiros");
    ok(!/Água quente/.test(uso), "Como usar sem o tópico da Água quente");
    ok(!/uso interno/i.test(meta) && /amigos e parceiros/.test(meta), "descrição da página", meta);
    ok(man.name === "Editor de PDF · Equiper" && /amigos e parceiros/.test(man.description), "manifesto", man.name + " | " + man.description);
    ok(await p.evaluate(() => ![...document.scripts].some((x) => /aqBathOpen|aqPresent\(/.test(x.textContent))), "o código da Água quente não está na página");
    ok(await open(p, "doc_a4.pdf"), "abre doc_a4"); await idle(p);
    await p.mouse.click(700, 450); await p.keyboard.press("u"); await p.waitForTimeout(300);
    ok(await p.evaluate(() => EQP.Tool && EQP.Tool !== undefined && !document.querySelector("#panel .aq-tabs")), "tecla U não abre a Água quente");
  } else if (B.id !== "equiper") {
    // as outras empresas (Braziline, Laer, ZD): presente da Equiper, de uso interno delas, sem a Água quente (que é só da interna da Equiper)
    ok(bar === "Uso interno", "barra de baixo: Uso interno", bar);
    ok(!agua, "sem o botão Água quente");
    ok(sobre.includes("uso interno da " + B.company) && /presente da Equiper Engenharia/.test(sobre), "Sobre: uso interno da empresa e presente da Equiper", sobre.slice(0, 200));
    ok(!/Água quente/.test(uso), "Como usar sem o tópico da Água quente");
    ok(man.name === "Editor de PDF · " + B.short, "manifesto com o nome da empresa", man.name);
    ok(B.w === B.p, "prefixos das janelas e dos dados como sempre foram (a atualização entra por cima)", [B.p, B.w]);
    ok(await p.evaluate(() => ![...document.scripts].some((x) => /aqBathOpen|aqPresent\(/.test(x.textContent))), "o código da Água quente não está na página");
    ok(await open(p, "doc_a4.pdf"), "abre doc_a4"); await idle(p);
    await p.mouse.click(700, 450); await p.keyboard.press("u"); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !document.querySelector("#panel .aq-tabs") && !/Água quente/.test(document.getElementById("panel").textContent)), "tecla U não abre a Água quente");
  } else {
    ok(bar === "Uso interno", "barra de baixo: Uso interno", bar);
    ok(agua, "tem o botão Água quente");
    ok(/uso interno/i.test(sobre), "Sobre com “uso interno”");
    ok(/Água quente/.test(uso), "Como usar com a Água quente");
    ok(man.name === "Editor de PDF · Equiper (interno)", "manifesto com (interno)", man.name);
    ok(B.w !== "eqp", "janelas com prefixo próprio (não troca PDFs com a versão para amigos)", B.w);
  }
  await p.screenshot({ path: S + "t32_" + (guest ? "amigos" : "interna") + ".png" });
} catch (e) { ok(false, "exceção: " + e.message); }
console.log("erros:", JSON.stringify(errs.filter((e) => !/repairing/.test(e)))); report();
await browser.close();
