/*
 * Início: tela inicial, tema, ajuda, atalhos de teclado e a carga do programa.
 */

// ------------------------------------------------------------------ tema

function themeApply() {
  const saved = prefs.get("theme", null);
  const dark = saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("themeBtn").innerHTML = icon(dark ? "sun" : "moon", 20);
  $("themeBtn").title = dark ? "Usar o tema claro" : "Usar o tema escuro";
}
function themeToggle() {
  prefs.set("theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  themeApply();
}

// ------------------------------------------------------------------ tela inicial

const TILES = [
  { icon: "eraser", t: "Apagar de verdade", d: "Palavras ou áreas saem do arquivo, não ficam só cobertas.", tool: "erase" },
  { icon: "replace", t: "Trocar um texto", d: "Clique na palavra e digite. Letra, tamanho e cor são copiados.", tool: "replace" },
  { icon: "sign", t: "Assinar e carimbar", d: "Assinaturas, carimbos e imagens guardados para reusar.", tool: "library" },
  { icon: "cloud", t: "Revisar o desenho", d: "Desenho à mão, nuvem de revisão, seta, retângulo e nota.", tool: "draw" },
  { icon: "space", t: "Linhas em branco", d: "Abra espaço ou tire uma faixa, e o resto acompanha.", tool: "space" },
  { icon: "pages", t: "Organizar folhas", d: "Girar, excluir, mudar a ordem, juntar e extrair.", tool: "pages" },
];
let pendingTool = null;

function homeBuild() {
  const tiles = $("tiles");
  tiles.textContent = "";
  for (const t of TILES) {
    tiles.append(el("button", { class: "tile", onclick: async () => { pendingTool = t.tool; const ok = await pickAndOpen(); if (!ok) pendingTool = null; } }, [
      ic(t.icon, 26), el("b", { text: t.t }), el("span", { class: "d", text: t.d }),
    ]));
  }
}

// ------------------------------------------------------------------ ajuda e sobre

function helpDialog(tab) {
  const tabs = el("div", { class: "help-tabs", role: "tablist" });
  const body = el("div", { class: "help" });
  const show = (k) => {
    for (const b of tabs.children) b.classList.toggle("on", b.dataset.k === k);
    body.textContent = "";
    body.append(...HELP[k]().filter(Boolean));
    hydrateIcons(body);
  };
  for (const [k, label] of [["uso", "Como usar"], ["atalhos", "Atalhos"], ["revisoes", "Revisões"], ["sobre", "Sobre"]]) {
    tabs.append(el("button", { "data-k": k, role: "tab", text: label, onclick: () => show(k) }));
  }
  show(tab || "uso");
  dialog({ title: BRAND.product, tabs, body, wide: true });
}

const li = (html) => el("li", { html });
const HELP = {
  uso: () => helpTopics(),
  atalhos: () => {
    const rows = [
      ["Abrir · Salvar · Salvar como", "<kbd>Ctrl</kbd>+<kbd>O</kbd> · <kbd>Ctrl</kbd>+<kbd>S</kbd> · <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>"],
      ["Desfazer · Refazer", "<kbd>Ctrl</kbd>+<kbd>Z</kbd> · <kbd>Ctrl</kbd>+<kbd>Y</kbd>"],
      ["Buscar", "<kbd>Ctrl</kbd>+<kbd>F</kbd>, depois <kbd>Enter</kbd> e <kbd>Shift</kbd>+<kbd>Enter</kbd>"],
      ["Aproximar · Afastar", "<kbd>Ctrl</kbd> + rodinha, <kbd>+</kbd> e <kbd>−</kbd>"],
      ["Largura da folha · Folha inteira · 100%", "<kbd>Ctrl</kbd>+<kbd>0</kbd> · <kbd>Ctrl</kbd>+<kbd>9</kbd> · <kbd>Ctrl</kbd>+<kbd>1</kbd>"],
      ["Folha anterior · seguinte", "<kbd>PgUp</kbd> · <kbd>PgDn</kbd> (<kbd>Home</kbd> e <kbd>End</kbd> vão ao começo e ao fim)"],
      ["Andar pela folha", "<kbd>Espaço</kbd> + arrastar, ou o botão do meio do mouse"],
      ["Copiar o texto selecionado", "<kbd>Ctrl</kbd>+<kbd>C</kbd>"],
      ["Lupa liga/desliga", "<kbd>Z</kbd>"],
      ["Excluir · Duplicar · Empurrar", "<kbd>Delete</kbd> · <kbd>Ctrl</kbd>+<kbd>D</kbd> · setas (com <kbd>Shift</kbd>, 10×)"],
      ["Terminar um texto", "<kbd>Ctrl</kbd>+<kbd>Enter</kbd> ou clicar fora; <kbd>Esc</kbd> cancela"],
      ["Voltar para Selecionar", "<kbd>Esc</kbd>"],
      ["Trocar de aba", "<kbd>Ctrl</kbd>+<kbd>Tab</kbd> · <kbd>Ctrl</kbd>+<kbd>PgDn</kbd> / <kbd>PgUp</kbd>"],
      ["Ajuda", "<kbd>F1</kbd>"],
    ];
    const tools = TOOL_ORDER.filter((id) => id !== "|" && Tools[id].key && Tools[id].key.length === 1)
      .map((id) => [Tools[id].label, `<kbd>${Tools[id].key}</kbd>`]);
    const table = (list) => el("table", null, list.map(([a, b]) => el("tr", null, [el("td", { text: a }), el("td", { html: b })])));
    return [el("h3", { text: "Gerais" }), table(rows), el("h3", { text: "Ferramentas" }), table(tools)];
  },
  revisoes: () => revsHelp(),
  sobre: () => [
    el("div", { class: "about-block" }, [
      el("div", { class: "tb-cell tb-name" }, [el("small", { text: "Programa" }), el("b", { text: BRAND.program })]),
      el("div", { class: "tb-cell tb-icon", html: `<img src="${BRAND.appIcon}" alt="${BRAND.short}" width="84" height="84">` }),
      el("div", { class: "tb-cell tb-name" }, [el("small", { text: "Empresa" }), el("b", { text: BRAND.company })]),
      BRAND.guest ? el("div", { class: "tb-cell tb-first" }, [el("small", { text: "Cedido a" }), el("b", { text: "Amigos e parceiros" })])
        : el("div", { class: "tb-cell tb-first" }, [el("small", { text: "Uso" }), el("b", { text: "Interno" })]),
      el("div", { class: "tb-cell" }, [el("small", { text: "Versão" }), el("b", { text: APP_VERSION + " · " + fmtBuild(APP_BUILD) })]),
      el("div", { class: "tb-cell" }, [el("small", { text: "Motor" }), el("b", { text: "MuPDF " + MUPDF_VERSION })]),
    ]),
    BRAND.guest ? null : el("p", { html: "<b>Programa para uso interno da " + BRAND.company + ".</b>" }),
    BRAND.guest ? el("div", { class: "gift-note", html: '<img src="brand/mark.png" alt="" width="34" height="34"><span><b>Um presente da Equiper Engenharia para amigos e parceiros.</b> Feito pela nossa equipe para facilitar o dia a dia de quem trabalha com projetos. As melhorias chegam sozinhas: é só clicar em Atualizar quando o editor avisar.</span>' }) : null,
    BRAND.gift ? el("div", { class: "gift-note", html: '<img src="brand/equiper.png" alt="" width="34" height="34"><span>Um presente da <b>Equiper Engenharia</b> para a <b>' + BRAND.company + "</b>. O editor recebe as mesmas melhorias que a Equiper usa.</span>" }) : null,
    el("p", { text: "Os PDFs são abertos, alterados e salvos neste computador. Nenhum arquivo é enviado para a internet; a conexão só é usada para baixar o próprio programa e as atualizações." }),
    el("p", { html: "Usa o <b>MuPDF</b> (Artifex Software), sob a licença AGPL-3.0. O código-fonte deste editor acompanha o programa, na pasta <b>fonte</b> do endereço onde ele está publicado. Letras Figtree e Barlow, sob a licença SIL Open Font." }),
  ],
};

// ------------------------------------------------------------------ configurações

function cfgDialog() {
  const body = el("div", { class: "help cfg" });
  const radio = (key, opts, onChange) => {
    const name = "cfg-" + key, cur = key === "theme" ? (prefs.get("theme", null) || "auto") : String(Cfg.get(key));
    return el("div", { class: "cfg-opts", role: "radiogroup" }, opts.map((o) => {
      const r = el("input", { type: "radio", name, value: o.v });
      r.checked = cur === o.v;
      r.addEventListener("change", () => { if (r.checked) onChange(o.v); });
      return el("label", { class: "cfg-opt" }, [r, el("span", null, [el("b", { text: o.label }), o.sub ? el("small", { text: o.sub }) : null])]);
    }));
  };
  const check = (key, label, sub) => P_.check(label, Cfg.get(key), (v) => Cfg.set(key, v), sub);
  const build = () => {
    body.textContent = "";
    const mode = Cfg.get("launchMode");
    const secs = el("input", { class: "field num", type: "number", min: "2", max: "600", step: "1", "aria-label": "Segundos" });
    secs.value = String(Cfg.get("burstSec"));
    secs.addEventListener("change", () => { const v = clamp(Math.round(+secs.value || 6), 2, 600); secs.value = String(v); Cfg.set("burstSec", v); });
    const suf = el("input", { class: "field", type: "text", maxlength: "40", placeholder: "(nada)", "aria-label": "Texto acrescentado ao nome" });
    suf.value = cfgSuffix();
    const sufHint = el("small", { class: "hint" });
    const sufShow = () => { const x = String(suf.value).replace(/[\\/:*?"<>|]/g, ""); sufHint.textContent = "Exemplo: PEDIDO_010980.pdf vira PEDIDO_010980" + x + ".pdf" + (x ? "" : " (mesmo nome: o Windows pergunta antes de substituir)"); };
    suf.addEventListener("input", sufShow);
    suf.addEventListener("change", () => { Cfg.set("saveSuffix", suf.value); suf.value = cfgSuffix(); sufShow(); });
    sufShow();
    const seg = (key, opts, onChange) => {
      const cur = key === "theme" ? (prefs.get("theme", null) || "auto") : String(Cfg.get(key));
      return P_.seg(opts, cur, (v) => { onChange(v); build(); });
    };
    const col1 = el("div", { class: "cfg-col" }, [
      el("h3", { text: "PDFs abertos pelo Windows" }),
      el("p", { class: "hint", text: "Duplo clique ou “Abrir com”. O botão Abrir de dentro do editor sempre abre em aba." }),
      radio("launchMode", [
        { v: "burst", label: "Juntar em abas os que chegam juntos", sub: "Abertos de uma vez ficam numa janela, em abas. Um PDF aberto mais tarde vem numa janela nova, na sua frente." },
        { v: "always", label: "Sempre em abas, na janela já aberta", sub: "A planta nova vira a aba ativa. A janela não vem para a frente sozinha: o ícone na barra de tarefas ganha um número e o título avisa “(1 novo)”." },
        { v: "front", label: "Em abas, e o editor vem para a frente", sub: "A planta nova vira a aba ativa e a janela aparece na sua frente, mesmo minimizada. Com o editor fechado, abra um PDF de cada vez: vários de uma vez só entram todos com ele já aberto." },
        { v: "never", label: "Sempre numa janela nova" },
      ], (v) => { Cfg.set("launchMode", v); build(); }),
      // 3.26: com a 4ª opção acima, "Outros" passou para a coluna da direita (a janela tem de caber em 1366×768);
      // o ícone dos PDFs, que também é assunto do Windows, ficou aqui
      !(BRAND.iconTool && BRAND.iconTool.keep) ? null : el("div", { style: { marginTop: "10px" } }, [P_.check("Manter o ícone da Equiper nos PDFs ao atualizar", Cfg.get("iconKeep"), (v) => { Cfg.set("iconKeep", v); if (v) iconHelperRun(); build(); },
        "O clique em Atualizar também chama o ajuste do ícone. Precisa do ajuste instalado neste computador.")]),
      BRAND.iconTool && BRAND.iconTool.keep && Cfg.get("iconKeep") ? el("p", { class: "hint", html: "Na primeira vez o navegador pergunta se pode abrir um aplicativo do Windows: marque <b>Sempre permitir</b> e clique em <b>Abrir</b>. <a href=\"ferramentas/Icone_PDF_Equiper.bat\" download>Baixar o ajuste do ícone</a> · <a href=\"#\" data-icon-now>Reaplicar agora</a>" }) : null,
    ]);
    if (mode === "burst") col1.querySelector(".cfg-opt").after(el("div", { class: "row cfg-sub" }, [el("span", { text: "“Juntos” = até" }), secs, el("span", { class: "unit", text: "segundos de diferença" })]));
    const col2 = el("div", { class: "cfg-col" }, [
      el("h3", { text: "Salvar" }),
      el("label", { class: "lbl", text: "Texto acrescentado ao nome no Salvar como" }),
      suf, sufHint,
      el("label", { class: "lbl", text: "Nomes dos PDFs dentro do .zip" }),
      seg("zipNames", [{ v: "changed", label: "Só os alterados" }, { v: "all", label: "Todos" }, { v: "none", label: "Nenhum" }], (v) => Cfg.set("zipNames", v)),
      el("small", { class: "hint", text: Cfg.get("zipNames") === "changed" ? "Só os PDFs alterados levam o texto acima." : Cfg.get("zipNames") === "all" ? "Todos os PDFs levam o texto acima." : "Todos ficam com o nome original." }),
      el("h3", { text: "Tela" }),
      el("label", { class: "lbl", text: "Zoom ao abrir um PDF" }),
      seg("openZoom", [{ v: "width", label: "Largura" }, { v: "page", label: "Folha inteira" }, { v: "100", label: "100%" }], (v) => Cfg.set("openZoom", v)),
      el("label", { class: "lbl", text: "Tema" }),
      seg("theme", [{ v: "auto", label: "Igual ao Windows" }, { v: "light", label: "Claro" }, { v: "dark", label: "Escuro" }], (v) => { prefs.set("theme", v === "auto" ? null : v); themeApply(); }),
      el("h3", { text: "Outros" }),
      // o estado da guarda permanente (storageKeep) vai na mesma linha: a janela tem de caber inteira em 1366 × 768 (teste t28)
      check("recents", "Lembrar os arquivos abertos recentemente", Keep.state === true ? "Desligar apaga a lista. Ela está guardada de forma permanente." : Keep.state === false ? "Desligar apaga a lista. Guarda permanente ainda não confirmada." : "Desligar apaga a lista da tela inicial."),
      check("updateCheck", "Avisar quando houver versão nova", "Desligado, só procura quando você clica no botão de versão."),
    ]);
    body.append(
      el("div", { class: "cfg-grid" }, [col1, col2]),
      el("p", { class: "hint cfg-foot", text: "As mudanças valem na hora e ficam guardadas neste computador, para este usuário do Windows. Limpar os dados de navegação do Edge ou do Chrome, ou desinstalar o programa marcando a opção de limpar os dados, apaga as configurações, os carimbos e a lista de arquivos recentes." }),
    );
    const now = body.querySelector("[data-icon-now]");
    if (now) now.addEventListener("click", (e) => { e.preventDefault(); iconHelperRun(); toast("Ajuste do ícone chamado. Se nada aconteceu, baixe e rode o ajuste de novo."); });
    hydrateIcons(body);
  };
  build();
  dialog({
    title: "Configurações",
    body,
    wide: true,
    cls: "cfg-dialog",
    actions: [
      { label: "Restaurar padrões", value: () => "reset" },
      { label: "Fechar", value: null, kind: "primary" },
    ],
  }).then(async (v) => {
    if (v !== "reset") return;
    if (await confirmDialog("Restaurar os padrões?", "Todas as configurações desta tela voltam ao que vinha de fábrica.", "Restaurar")) {
      Cfg.reset(); themeApply(); toast("Configurações restauradas."); cfgDialog();
    } else cfgDialog();
  });
}

function logDialog() {
  const list = el("ul", { class: "loglist" }, sessionLog.map((x) => el("li", null, [
    el("time", { text: x.time.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) }), el("span", { text: x.text }),
  ])));
  dialog({ title: "O que foi feito nesta sessão", body: sessionLog.length ? list : el("p", { text: "Nada ainda." }), wide: true });
}

// ------------------------------------------------------------------ zoom e rodapé

const ZOOMS = [0.25, 0.5, 0.75, 1, 1.5, 2, 4, 8, 16, 32, 64];
function zoomStep(d) {
  const z = View.zoom;
  let next = d > 0 ? ZOOMS.find((v) => v > z * 1.01) : [...ZOOMS].reverse().find((v) => v < z / 1.01);
  if (next == null) next = d > 0 ? MAX_ZOOM : MIN_ZOOM;
  setZoom(next);
}
function zoomMenu() {
  showMenu($("zoomVal"), [
    { label: "Largura da folha", icon: "fit", key: "Ctrl+0", onClick: () => zoomFit("width") },
    { label: "Folha inteira", icon: "fit", key: "Ctrl+9", onClick: () => zoomFit("page") },
    { sep: true },
    ...[0.5, 1, 2, 4, 8, 16, 32, 64].map((z) => ({ label: Math.round(z * 100) + "%", key: z === 1 ? "Ctrl+1" : "", onClick: () => setZoom(z) })),
  ]);
}
bus.on("view:zoom", () => {
  const t = Math.round(View.zoom * 100) + "%";
  $("zoomVal").textContent = t; $("lgZoom").textContent = t;
});
bus.on("view:page", (i) => {
  const p = Doc.pages[i];
  if (!p) return;
  $("lgPage").textContent = `${i + 1}/${Doc.count}`;
  $("lgFormat").textContent = sheetFormat(p.w, p.h);
});
bus.on("doc:struct", () => bus.emit("view:page", View.page));

// ------------------------------------------------------------------ teclado

function inField(e) {
  const t = e.target;
  return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}

function keysInit() {
  document.addEventListener("keydown", (e) => {
    const ctrl = e.ctrlKey || e.metaKey, k = e.key, lower = k.length === 1 ? k.toLowerCase() : k;
    if (k === "F1") { e.preventDefault(); helpDialog(); return; }
    if (ctrl && lower === "o") { e.preventDefault(); pickAndOpen(); return; }
    if (!Doc.open) return;
    if (ctrl && k === "Tab") { e.preventDefault(); tabStep(e.shiftKey ? -1 : 1); return; }
    if (ctrl && (k === "PageDown" || k === "PageUp")) { e.preventDefault(); tabStep(k === "PageDown" ? 1 : -1); return; }
    // tela inicial por cima (botão "+"): os atalhos não mexem no arquivo que ficou escondido; Esc volta para ele
    if (document.body.classList.contains("home-peek")) { if (k === "Escape") { e.preventDefault(); homePeek(false); } return; }
    if (ctrl && lower === "s") { e.preventDefault(); if (e.shiftKey) saveAs(); else save(); return; }
    if (ctrl && lower === "f") { e.preventDefault(); setTool("search", { showPanel: true }); if (document.body.classList.contains("side-off")) sideShow(true); return; }
    if (inField(e)) return;
    if (ctrl && lower === "z") { e.preventDefault(); historyStep(e.shiftKey ? "redo" : "undo"); return; }
    if (ctrl && lower === "y") { e.preventDefault(); historyStep("redo"); return; }
    if (ctrl && (k === "0" || k === ")")) { e.preventDefault(); zoomFit("width"); return; }
    if (ctrl && k === "9") { e.preventDefault(); zoomFit("page"); return; }
    if (ctrl && k === "1") { e.preventDefault(); setZoom(1); return; }
    if ((ctrl && (k === "=" || k === "+")) || (!ctrl && (k === "+" || k === "="))) { e.preventDefault(); zoomStep(1); return; }
    if ((ctrl && k === "-") || (!ctrl && k === "-")) { e.preventDefault(); zoomStep(-1); return; }
    if (k === "Escape") {
      e.preventDefault();
      if (cancelDrag()) return;
      closeMenu();
      if (Tool && Tool.escape && Tool.escape()) return;
      if (Tool && Tool.id !== "select") setTool("select");
      return;
    }
    if (Tool && Tool.keydown && Tool.keydown(e)) { e.preventDefault(); return; }
    if (!ctrl && !e.altKey && lower === "z") { e.preventDefault(); loupeToggle(); return; }
    if (k === "PageDown") { e.preventDefault(); goToPage(View.page + 1); return; }
    if (k === "PageUp") { e.preventDefault(); goToPage(View.page - 1); return; }
    if (k === "Home" && !ctrl) { e.preventDefault(); goToPage(0); return; }
    if (k === "End" && !ctrl) { e.preventDefault(); goToPage(Doc.count - 1); return; }
    if (k === " " && !e.repeat) { spaceDown = true; setCursor("grab"); e.preventDefault(); return; }
    if (!ctrl && !e.altKey && k.length === 1) {
      const id = TOOL_ORDER.find((t) => t !== "|" && Tools[t].key && Tools[t].key.toLowerCase() === lower);
      if (id) { e.preventDefault(); setTool(id); }
    }
  });
  document.addEventListener("keyup", (e) => {
    if (e.key === " " && spaceDown) { spaceDown = false; if (!Drag) setCursor((Tool && Tool.cursor) || ""); }
  });
  window.addEventListener("blur", () => { if (spaceDown) { spaceDown = false; setCursor((Tool && Tool.cursor) || ""); } });
}

// ------------------------------------------------------------------ carga

let bootResolve;
const bootReady = new Promise((r) => { bootResolve = r; });

async function boot() {
  hydrateIcons(document.body);
  i18nInit();                     // idioma guardado neste computador: liga o tradutor da tela antes de a tela aparecer
  themeApply();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (!prefs.get("theme", null)) themeApply(); });
  railBuild();
  viewInit();
  pointerInit();
  thumbsDndInit();
  keysInit();
  dndInit();
  pwaInit();
  homeBuild();
  saveLabel();
  updateChrome();

  if (prefs.get("thumbsOff", false)) { document.body.classList.add("thumbs-off"); $("thumbsOpen").hidden = false; }
  if (prefs.get("sideOff", false)) { document.body.classList.add("side-off"); $("sideOpen").hidden = false; }

  $("openBtn").addEventListener("click", pickAndOpen);
  if (typeof meetInit === "function") meetInit();
  $("homeOpen").addEventListener("click", pickAndOpen);
  $("saveBtn").addEventListener("click", save);
  $("saveMenuBtn").addEventListener("click", saveMenu);
  $("undoBtn").addEventListener("click", () => historyStep("undo"));
  $("redoBtn").addEventListener("click", () => historyStep("redo"));
  $("zoomIn").addEventListener("click", () => zoomStep(1));
  $("zoomOut").addEventListener("click", () => zoomStep(-1));
  $("zoomVal").addEventListener("click", zoomMenu);
  $("themeBtn").addEventListener("click", themeToggle);
  $("helpBtn").addEventListener("click", () => helpDialog());
  $("cfgBtn").addEventListener("click", cfgDialog);
  $("brand").addEventListener("click", () => helpDialog("sobre"));
  $("installBtn").addEventListener("click", pwaInstall);
  $("homeInstall").addEventListener("click", pwaInstall);
  $("lgLog").addEventListener("click", logDialog);
  $("lgLayers").addEventListener("click", layersDialog);
  $("loupeBtn").addEventListener("click", () => loupeToggle());
  $("thumbsClose").addEventListener("click", () => thumbsShow(false));
  $("thumbsOpen").addEventListener("click", () => thumbsShow(true));
  $("sideClose").addEventListener("click", () => sideShow(false));
  $("sideOpen").addEventListener("click", () => sideShow(true));

  setTool("select");
  // Vários PDFs abertos de uma vez pelo Windows chegam cada um numa janela: uma delas junta todos em abas.
  if ((await winStart()) === "closed") return;
  winRescue();                                          // arquivos guardados pelo vigia da página, se o carregamento foi interrompido
  Launch.listeners.push(() => launchPump(true));
  launchPump();

  recentsLoad();
  storageKeep();
  revsHome();
  libLoad();

  const bar = $("bootBar"), msg = $("bootMsg");
  try {
    await Engine.boot((m, f) => { msg.textContent = m; bar.style.width = Math.round(f * 100) + "%"; });
    i18nAqua();                    // idiomas: o motor recebe os nomes da Água quente no idioma do programa
  } catch (e) {
    console.error(e);
    $("boot").classList.add("err");
    msg.textContent = "Não foi possível iniciar o editor";
    $("bootSub").textContent = location.protocol === "file:"
      ? "Aberto direto do arquivo, o navegador bloqueia o motor de PDF. Abra pelo endereço onde o editor foi publicado."
      : "Verifique a internet na primeira abertura (o motor de PDF é baixado uma vez) e recarregue a página. Detalhe: " + e.message;
    return;
  }
  $("boot").remove();
  setStatus("Pronto. Abra um PDF para começar.");
  bootResolve();
  pwaWatch();
  splitReceive();
}

bus.on("doc:open", () => {
  const t = pendingTool;
  pendingTool = null;
  setTool(t || (Tool ? Tool.id : "select"), { showPanel: !!t });
  bus.emit("view:page", View.page);
});
bus.on("doc:close", () => { setTool("select"); recentsRender(); });

// gancho para os testes automáticos (só com ?teste no endereço)
if (/[?&]teste\b/.test(location.search)) window.EQP = { I18n, LANGS, setLang, tr, T, BRAND, helpDialog, openFile, openHandle, Cfg, cfgDialog, Areas, areasState, Layers, layersApply, Rev, EQ, openPdfBytes, surveyXlsxBytes, surveyReportHtml, surveyTables, areasText, saveZip, zipReadPdfs, Win, Launch, Tabs, Doc, View, get PV() { return PV; }, setTool, Engine, Erase, Search, Words, Sel: () => Sel, selObj, saveAs, buildOutput, historyStep, eraseApply, eraseToggleWords, Thumbs, Lib, Keep, storageKeep, setZoom, goToPage, objAdd, get Tool() { return Tool; }, get AQUA() { return typeof AQUA === "undefined" ? null : AQUA; } };

boot();
