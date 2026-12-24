// 3.49 (todas as versões): idiomas — botão com a bandeira, lista com os seis idiomas (inglês por último), troca na hora,
// volta ao português sem sobras, escolha guardada, e o que é do usuário (abas, folhas) não é traduzido
import { start, open, idle, objects, ok, report, S } from "./lib.mjs";
const { browser, page: p, errs } = await start();
const base = (process.env.EQP_URL || "http://localhost:8765/");
const st = () => p.evaluate(() => ({ lang: document.documentElement.lang, cur: EQP.I18n.lang, save: document.querySelector("#saveBtn span:last-child").textContent, home: document.getElementById("homeTitle").textContent,
  openT: document.getElementById("openBtn").title, aria: document.getElementById("langBtn").getAttribute("aria-label"), flag: document.querySelector("#langBtn svg clipPath").id, stored: localStorage.getItem(EQP.BRAND.p + ".lang") }));
const pick = async (name) => { await p.click("#langBtn"); await p.waitForTimeout(150); await p.click(`.lang-menu >> text=${name}`); await p.waitForTimeout(350); };
try {
  let s = await st();
  ok(s.lang === "pt-BR" && s.cur === "pt" && s.save === "Salvar como…" && s.flag === "fl-pt" && /Português/.test(s.aria), "o programa abre em português, com a bandeira do Brasil no botão", s);
  await p.click("#langBtn"); await p.waitForTimeout(200);
  const menu = await p.evaluate(() => [...document.querySelectorAll(".lang-menu .menu-item")].map((b) => ({ name: b.querySelector("span:not(.ic):not(.k)").textContent, flag: (b.querySelector("svg clipPath") || {}).id, cur: b.getAttribute("aria-checked") })));
  ok(menu.map((m) => m.name).join("|") === "Português (Brasil)|Español|Italiano|Français|Deutsch|English" && menu.map((m) => m.flag).join() === "fl-pt,fl-es,fl-it,fl-fr,fl-de,fl-en", "a lista tem as seis bandeiras, com o inglês por último", menu.map((m) => m.name));
  ok(menu[0].cur === "true" && menu.slice(1).every((m) => m.cur === "false"), "o idioma em uso vem marcado");
  const box = await p.evaluate(() => { const b = document.getElementById("langBtn").getBoundingClientRect(), m = document.querySelector(".lang-menu").getBoundingClientRect(); return { below: m.top >= b.bottom, inside: m.right <= innerWidth && m.left >= 0 }; });
  ok(box.below && box.inside, "a lista abre para baixo, debaixo do botão", box);
  await p.screenshot({ path: S + "t47_lista.png" });
  await p.click(".lang-menu >> text=English"); await p.waitForTimeout(350);
  s = await st();
  ok(s.lang === "en-GB" && s.save === "Save as…" && s.home === "Drop a PDF on this sheet" && s.openT === "Open PDF (Ctrl+O)" && s.flag === "fl-en" && s.stored === "en", "English: a tela inicial, a barra e as dicas mudam na hora", s);
  ok(await open(p, "doc_a4.pdf"), "abre um PDF em inglês"); await idle(p);
  const d = await p.evaluate(() => ({ tab: document.querySelector("#tabs").textContent, rail: [...document.querySelectorAll("#rail button")].slice(0, 4).map((b) => b.textContent.trim()), panel: document.getElementById("panel").innerHTML, title: document.getElementById("sideTitle").textContent,
    log: document.querySelector("#lgLog small").textContent, msg: document.getElementById("lgMsg").textContent, fmt: document.getElementById("lgFormat").textContent, pagesNo: document.getElementById("pages").getAttribute("translate") }));
  ok(/doc_a4/.test(d.tab) && d.rail.join() === "Select,Copy,Erase,Replace" && d.title === "Select and move", "com o PDF aberto: ferramentas e painel em inglês, nome da aba como é", [d.tab.trim(), d.rail, d.title]);
  ok(/to <b>move<\/b> it, change its <b>size<\/b>/.test(d.panel), "frase com negrito no meio é traduzida inteira, com o negrito no lugar");
  ok(d.log === "Log" && /Opened doc_a4\.pdf — 3 pages/.test(d.msg) && /A4 portrait · 210 × 297 mm/.test(d.fmt) && d.pagesNo === "no", "rodapé: partes que variam (nome do arquivo, folhas, formato) entram na frase traduzida", [d.log, d.msg, d.fmt]);
  // a mesma palavra com dois sentidos: Registro do rodapé (Log) e Registro do desenho (Valve)
  await p.evaluate(() => [...document.querySelectorAll("#rail button")].find((b) => /Stamps/.test(b.textContent)).click()); await p.waitForTimeout(400);
  const eq = await p.evaluate(() => document.getElementById("panel").textContent);
  ok(/Valve/.test(eq) && /Booster pump/.test(eq) && !/Pressurizador/.test(eq), "painel de equipamentos em inglês; Registro (válvula) vira Valve, e o do rodapé, Log");
  // as ferramentas continuam funcionando em outro idioma
  const n0 = (await objects(p, 0)).length;
  await p.evaluate(() => [...document.querySelectorAll("#rail button")].find((b) => /Rectangle/.test(b.textContent)).click()); await p.waitForTimeout(250);
  const pg = await p.evaluate(() => { const r = document.querySelector("#pages .pv, #pages > *").getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await p.mouse.move(pg.x + 200, pg.y + 260); await p.mouse.down(); await p.mouse.move(pg.x + 330, pg.y + 330, { steps: 5 }); await p.mouse.up(); await idle(p);
  ok((await objects(p, 0)).length === n0 + 1, "desenhar um retângulo funciona com a tela em inglês");
  // 3.50 (lote 2): avisos e janelas — nomes de etapa do histórico, valores dentro da frase, janela do Salvar com senha
  const l2 = await p.evaluate(() => ({ undo: document.getElementById("undoBtn").title, msg: document.getElementById("lgMsg").textContent }));
  ok(l2.undo === "Undo: insert rectangle (Ctrl+Z)" && /^Inserted: rectangle on sheet 1/.test(l2.msg), "aviso do rodapé e dica do Desfazer em inglês, com o nome do que foi feito traduzido dentro da frase", l2);
  await p.click("#saveMenuBtn"); await p.waitForTimeout(150); await p.click(".menu >> text=Save with password…"); await p.waitForTimeout(250);
  ok(/only opens with the password/.test(await p.textContent(".dialog")) && /Repeat the password/.test(await p.textContent(".dialog")), "janela do Salvar com senha em inglês");
  await p.click(".pw-dialog .btn.primary"); await p.waitForTimeout(200);
  ok((await p.textContent(".pw-err")) === "Type the password.", "o aviso de erro da janela também", await p.textContent(".pw-err"));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(350);
  ok(/^Undone: Insert rectangle/.test(await p.evaluate(() => document.getElementById("lgMsg").textContent)) && (await p.getAttribute("#redoBtn", "title")) === "Redo: insert rectangle (Ctrl+Y)", "Desfazer avisa em inglês o que desfez", await p.evaluate(() => document.getElementById("lgMsg").textContent));
  await p.keyboard.press("Control+y"); await idle(p);
  await p.screenshot({ path: S + "t47_en.png" });
  // troca para outro idioma sem recarregar, e de volta ao português
  await pick("Deutsch");
  s = await st();
  const de = await p.evaluate(() => ({ title: document.getElementById("sideTitle").textContent, rail: [...document.querySelectorAll("#rail button")].slice(0, 3).map((b) => b.textContent.trim()) }));
  ok(s.lang === "de" && s.save === "Speichern unter…" && s.openT === "PDF öffnen (Strg+O)" && de.rail.join() === "Auswählen,Kopieren,Löschen" && s.flag === "fl-de", "Deutsch: troca direto do inglês para o alemão, sem recarregar", [s.save, de.rail]);
  await pick("Português (Brasil)");
  s = await st();
  const pt = await p.evaluate(() => ({ rail: [...document.querySelectorAll("#rail button")].slice(0, 3).map((b) => b.textContent.trim()), log: document.querySelector("#lgLog small").textContent,
    html: document.body.innerText + " " + [...document.querySelectorAll("[title],[aria-label],[placeholder]")].map((e) => [e.title, e.getAttribute("aria-label"), e.getAttribute("placeholder")].join(" ")).join(" ") }));
  ok(s.lang === "pt-BR" && s.save === "Salvar como…" && s.openT === "Abrir PDF (Ctrl+O)" && pt.rail.join() === "Selecionar,Copiar,Apagar" && pt.log === "Registro" && s.stored === "pt", "de volta ao português, tudo como era", [s.save, pt.rail]);
  ok(!/Speichern|Auswählen|Save as|Rechteck/.test(pt.html), "não sobra nada do outro idioma na tela");
  // a escolha fica guardada
  await pick("Español");
  await p.goto(base + "?teste"); await p.waitForFunction(() => window.EQP); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 }); await p.waitForTimeout(300);
  s = await st();
  ok(s.cur === "es" && s.save === "Guardar como…" && s.home === "Suelta un PDF en esta hoja" && s.flag === "fl-es", "a escolha fica guardada: ao abrir de novo, o programa vem em espanhol", s);
  await p.click("#cfgBtn"); await p.waitForTimeout(350);
  ok(/Configuración/.test(await p.textContent(".dialog")) && /Restaurar valores predeterminados/.test(await p.textContent(".dialog")), "janelas abertas depois também saem no idioma escolhido");
  await p.keyboard.press("Escape");
  for (const [id, re] of [["it", /Salva con nome/], ["fr", /Enregistrer sous/]]) { await p.evaluate((id) => EQP.setLang(id), id); await p.waitForTimeout(250); ok(re.test((await st()).save), "idioma " + id + " disponível"); }
  // 3.50: a ajuda inteira, as notas de versão e os textos montados em pedaços
  await p.evaluate(() => EQP.setLang("de")); await p.waitForTimeout(250);
  await p.click("#helpBtn"); await p.waitForTimeout(400);
  const nCards = await p.evaluate(() => document.querySelectorAll(".hp-card").length);
  let ptLeft = [];
  for (let i = 0; i < nCards; i++) {
    await p.evaluate((i) => document.querySelectorAll(".hp-card")[i].click(), i); await p.waitForTimeout(90);
    const t = await p.evaluate(() => { for (const d of document.querySelectorAll("details.hp-more")) d.open = true; return [...document.querySelectorAll(".hp-steps li, .hp-tip, .hp-more li, .hp-back, .hp-head h3")].map((e) => e.textContent); });
    for (const x of t) if (/\b(você|clique|arraste|não|também|escolha)\b/i.test(x)) ptLeft.push(x.slice(0, 60));
    await p.evaluate(() => { const b = document.querySelector(".hp-back"); if (b) b.click(); }); await p.waitForTimeout(70);
  }
  ok(nCards >= 12 && !ptLeft.length, "ajuda inteira em alemão: nenhum assunto ficou com texto em português (" + nCards + " assuntos)", ptLeft.slice(0, 4));
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => EQP.tr("Nenhum PDF aberto.") === "Kein PDF geöffnet." && /Blatt 2/.test(EQP.tr("Trajeto Esgoto desenhado na folha 2")) && EQP.tr("Vaso sanitário (0,38 × 0,70 m)") === "WC (0,38 × 0,70 m)"), "erros do motor, registro e nomes de móveis têm tradução");
  const piece = await p.evaluate(() => { const d = document.createElement("div"); d.innerHTML = '<span>Vazão<small>nos registros</small></span><p>Ponto 1: clique num canto ou cruzamento da planta <b style="color:#008c3c">verde</b>.</p><span>Vazão<small>texto sem tradução xyzw</small></span>'; document.body.append(d); return new Promise((res) => setTimeout(() => { const r = [...d.children].map((e) => e.textContent); d.remove(); res(r); }, 150)); });
  ok(piece[0] === "Durchflussan den Ventilen" && /^Punkt 1: Klicken Sie auf eine Ecke/.test(piece[1]) && /grünen/.test(piece[1]) && piece[2] === "Vazãotexto sem tradução xyzw", "rótulo com observação é traduzido aos pedaços; frase com cor no meio, inteira; meia tradução não acontece", piece);
  await p.evaluate(() => EQP.setLang("pt")); await p.waitForTimeout(250);
  // 3.51: assuntos das ferramentas novas, no mesmo padrão dos outros (3 passos, desenho, dica e Mais detalhes)
  await p.click("#helpBtn"); await p.waitForTimeout(400);
  const nAll = await p.evaluate(() => document.querySelectorAll(".hp-card").length), topics = [];
  for (let i = 0; i < nAll; i++) {
    await p.evaluate((i) => document.querySelectorAll(".hp-card")[i].click(), i); await p.waitForTimeout(70);
    topics.push(await p.evaluate(() => ({ t: document.querySelector(".hp-head h3").textContent, steps: document.querySelectorAll(".hp-steps li").length, tip: !!document.querySelector(".hp-tip"), more: document.querySelectorAll(".hp-more li").length, pic: document.querySelector(".hp-pic svg").innerHTML.length })));
    await p.evaluate(() => document.querySelector(".hp-back").click()); await p.waitForTimeout(60);
  }
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  const names = topics.map((x) => x.t), bad = topics.filter((x) => x.steps !== 3 || !x.tip || x.more < 1 || x.pic < 50);
  const novos = ["Abas e janelas", "Proteger com senha", "Reduzir o tamanho do PDF", "Arquivos .zip", "Configurações", "Idioma do programa", "Buscar no PDF", "Nuvem numerada e tabela de revisões", "Camadas", "Offset e arco", "Equipamentos em escala"];
  ok(novos.every((n) => names.includes(n)) && !bad.length && new Set(names).size === names.length, "ajuda: os " + novos.length + " assuntos novos existem e todos os " + names.length + " assuntos seguem o padrão", [novos.filter((n) => !names.includes(n)), bad]);
  const temAgua = names.includes("Água quente e circulação");
  ok(temAgua === names.includes("Banheiro: do registro à ducha") && temAgua === names.includes("Ducha higiênica: água cruzando"), "ajuda: os assuntos do banheiro e da ducha higiênica só aparecem onde há Água quente");
  ok(!errs.length, "sem erros no console", errs.slice(0, 3));
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
report(); await browser.close();
