// verificação a fundo dos idiomas: anda pela ajuda inteira e pelos painéis, clicando no que houver, e lista o que ficou em português
import { chromium } from "playwright";
const lang = process.argv[2] || "de", base = process.env.EQP_URL || "http://localhost:8765/";
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e.message)));
await p.goto(base + "?teste&lang=" + lang + "&i18n=coleta");
await p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
await p.evaluate(async () => { const b = await (await fetch("/__t/doc_a4.pdf")).blob(); await EQP.openFile(new File([b], "doc_a4.pdf", { type: "application/pdf" }), null); });
await p.waitForFunction(() => EQP.Doc && EQP.Doc.open);
const PT = /\b(não|você|folha|clique|arraste|está|são|também|então|água|ducha|escolha|tubo|registro|medida|para o|com o|da folha|na folha|planta|reunião|convidad|apagar|salvar|abrir|página)\b/i;
const bad = new Set(), seenTxt = new Set();
const scan = async (where, sel) => {
  const txt = await p.evaluate((sel) => { const out = []; for (const root of document.querySelectorAll(sel)) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const pe = n.parentElement; if (!pe || pe.closest('[translate="no"],script,style')) continue; const t = n.data.replace(/\s+/g, " ").trim(); if (t.length > 3) out.push(t); } for (const e of root.querySelectorAll("[title],[placeholder],[aria-label]")) for (const a of ["title", "placeholder", "aria-label"]) { const v = e.getAttribute(a); if (v && v.length > 3) out.push(v); } } return out; }, sel);
  for (const t of txt) if (PT.test(t)) { const k = t.slice(0, 200); if (!seenTxt.has(k)) { seenTxt.add(k); bad.add(where + " | " + k); } }
};
// ajuda: todos os assuntos
await p.click("#helpBtn"); await p.waitForTimeout(400);
const n = await p.evaluate(() => document.querySelectorAll(".hp-card").length);
await scan("ajuda", ".hp-list");
for (let i = 0; i < n; i++) {
  await p.evaluate((i) => document.querySelectorAll(".hp-card")[i].click(), i); await p.waitForTimeout(120);
  await p.evaluate(() => { for (const d of document.querySelectorAll("details.hp-more")) d.open = true; });
  await p.waitForTimeout(80);
  await scan("ajuda " + i, ".hp-head, .hp-body, .hp-tip, .hp-more, .hp-back");
  await p.evaluate(() => { const b = document.querySelector(".hp-back"); if (b) b.click(); }); await p.waitForTimeout(120);
}
await p.keyboard.press("Escape"); await p.waitForTimeout(200);
// painéis: cada ferramenta e, dentro dela, cada botão de modo/aba do painel
const tools = await p.evaluate(() => document.querySelectorAll("#rail button").length);
for (let i = 0; i < tools; i++) {
  await p.evaluate((i) => document.querySelectorAll("#rail button")[i].click(), i); await p.waitForTimeout(250);
  await scan("ferramenta " + i, "#side, #status, .toast");
  const modes = await p.evaluate(() => [...document.querySelectorAll("#panel .seg button, #panel [role=tab], #panel .tabs button, #panel .mk-t")].length);
  for (let m = 0; m < Math.min(modes, 14); m++) {
    await p.evaluate((m) => { const b = [...document.querySelectorAll("#panel .seg button, #panel [role=tab], #panel .tabs button, #panel .mk-t")][m]; if (b && !b.disabled) b.click(); }, m); await p.waitForTimeout(160);
    await scan("ferramenta " + i + " modo " + m, "#side, #status, .toast, dialog[open], .modal");
    await p.keyboard.press("Escape"); await p.waitForTimeout(80);
  }
  await p.keyboard.press("Escape"); await p.waitForTimeout(100);
}
// a fundo: em cada ferramenta, cada botão do painel (um de cada vez, voltando à ferramenta antes), olhando também as janelas que abrirem
if (process.argv.includes("--botoes")) {
  for (let i = 0; i < tools; i++) {
    await p.evaluate((i) => document.querySelectorAll("#rail button")[i].click(), i); await p.waitForTimeout(200);
    const nb = Math.min(await p.evaluate(() => document.querySelectorAll("#panel button").length), 45);
    for (let b = 0; b < nb; b++) {
      await p.evaluate((i) => document.querySelectorAll("#rail button")[i].click(), i); await p.waitForTimeout(120);
      await p.evaluate((b) => { const x = document.querySelectorAll("#panel button")[b]; if (x && !x.disabled) x.click(); }, b); await p.waitForTimeout(260);
      await scan("ferramenta " + i + " botão " + b, "body");
      await p.keyboard.press("Escape"); await p.waitForTimeout(80); await p.keyboard.press("Escape"); await p.waitForTimeout(80);
      await p.evaluate(() => { for (const x of document.querySelectorAll("dialog[open] button, .modal button, [class*=close], [class*=fechar]")) { if (/^(×|✕)$/.test(x.textContent.trim())) x.click(); } });
    }
  }
}
// tela inicial com as revisões
await p.evaluate(() => { const b = document.querySelector("#tabPlus, #newTab"); if (b) b.click(); }); await p.waitForTimeout(300);
await scan("inicio", "#home, .home, #start");
const miss = await p.evaluate(() => [...EQP.I18n.miss].filter((k) => /[ãõçáéíóúâêôà]|\b(de|do|da|com|para|sem|por|em|no|na)\b/i.test(k)));
console.log("=== pedidos à tradução que ficaram sem resposta (" + miss.length + ")"); console.log(miss.map((k) => "  " + k.slice(0, 220)).join("\n"));
await browser.close();
console.log([...bad].join("\n")); console.log("---", bad.size, "suspeitos em", lang, "| erros de página:", errs.length, errs.slice(0, 3));
