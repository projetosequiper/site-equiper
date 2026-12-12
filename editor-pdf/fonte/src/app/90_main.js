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
    body.append(...HELP[k]());
    hydrateIcons(body);
  };
  for (const [k, label] of [["uso", "Como usar"], ["atalhos", "Atalhos"], ["sobre", "Sobre"]]) {
    tabs.append(el("button", { "data-k": k, role: "tab", text: label, onclick: () => show(k) }));
  }
  show(tab || "uso");
  dialog({ title: "Editor de PDF · Equiper", tabs, body, wide: true });
}

const li = (html) => el("li", { html });
const HELP = {
  uso: () => [
    el("h3", { text: "Abrir e salvar" }),
    el("ul", null, [
      li("Abra pelo botão <b>Abrir</b>, arrastando o PDF para a janela ou, com o programa instalado, por <b>Abrir com</b> no Windows. Dá para escolher vários de uma vez: cada PDF abre na sua <b>aba</b>, na barra de cima."),
      li("Selecionando vários PDFs no Windows e mandando abrir, cada um chega numa janela e elas se juntam sozinhas numa só, em abas (as outras se fecham em um instante). Um PDF aberto pelo Windows mais tarde também vira uma aba na janela já aberta, e fica como aba ativa. Se essa janela estiver atrás de outras (o navegador não deixa ela vir para a frente sozinha), o ícone do editor na barra de tarefas ganha um número e o título avisa “(1 novo)”: é só clicar nela."),
      li("<b>Separar uma aba numa janela:</b> arraste a aba para baixo, para fora da barra de abas, e solte (ou clique nela com o botão direito › <b>Abrir em outra janela</b>). O PDF vai com as alterações ainda não salvas; o histórico de desfazer fica para trás. Bom para pôr duas plantas lado a lado: arraste cada janela para um lado da tela (ou use <kbd>Win</kbd>+<kbd>←</kbd> e <kbd>Win</kbd>+<kbd>→</kbd>)."),
      li("Em <b>Configurações</b> (engrenagem na barra de cima) dá para escolher se os PDFs abertos pelo Windows vão sempre para abas, só quando chegam juntos (e com quanto tempo de diferença) ou sempre para janela nova; o texto acrescentado ao nome ao salvar; o zoom ao abrir; o tema; e outros. Fica guardado neste computador."),
      li("Clique numa aba para trocar de arquivo; cada uma guarda o seu zoom, a página e o desfazer. O <b>×</b> (ou o botão do meio do mouse) fecha a aba; o botão direito dá a opção de fechar as outras."),
      li("<b>Salvar como…</b> cria uma cópia com <b>_editado</b> no nome. Depois disso, <kbd>Ctrl</kbd>+<kbd>S</kbd> grava de novo na mesma cópia."),
      li("Na seta ao lado de Salvar dá para <b>salvar por cima do original</b> e escolher se textos e marcações ficam editáveis."),
      li("<b>Arquivos .zip:</b> abrir pelo botão Abrir (ou arrastar para a janela) um .zip abre cada PDF de dentro numa aba. O editor não se cadastra no Windows para abrir .zip: o duplo clique num .zip continua com o Windows. Em <b>Salvar em .zip</b>, na seta ao lado de Salvar, o editor pergunta se vai só o arquivo da aba atual ou todas as abas; o PDF que foi alterado leva <b>_editado</b> no nome dentro do zip."),
      li("Os arquivos são abertos e alterados neste computador. Nada é enviado para a internet."),
      li("Com o editor instalado e definido como padrão para PDF, os arquivos podem aparecer com uma folha em branco no Windows. Para mostrar o ícone da Equiper, <a href=\"ferramentas/Icone_PDF_Equiper.bat\" download>baixe este ajuste</a> e abra-o com dois cliques. Não precisa de administrador. O ajuste fica ligado: quando o Edge ou o Chrome atualiza o programa e tira o ícone, ele volta sozinho em até 10 minutos (ou ao entrar no Windows). Para voltar na hora, ligue em <b>Configurações › Outros</b> a opção “Manter o ícone da Equiper nos PDFs ao atualizar”: o clique em Atualizar já chama o ajuste."),
    ]),
    el("h3", { text: "Copiar texto do PDF" }),
    el("ul", null, [
      li("Com <b>Selecionar</b>, arraste sobre o texto da folha e aperte <kbd>Ctrl</kbd>+<kbd>C</kbd> (ou o botão <b>Copiar</b> que aparece). Duplo clique pega uma palavra."),
      li("A ferramenta <b>Copiar</b> (<kbd>X</kbd>) também tem o modo <b>Retângulo</b>: arraste uma caixa em volta de uma área da planta ou de uma tabela. Cada linha da folha vira uma linha e as colunas vão separadas, prontas para colar no Excel."),
      li("O botão direito na folha tem <b>Copiar todo o texto desta folha</b>. PDF escaneado (só imagem) não tem texto para copiar."),
    ]),
    el("h3", { text: "Apagar" }),
    el("ul", null, [
      li("Em <b>Apagar</b>, clique nas palavras ou arraste uma área; depois, <b>Apagar definitivamente</b>. O conteúdo sai do arquivo: não dá para recuperar copiando ou tirando um retângulo de cima."),
      li("Na <b>Busca</b>, <b>Marcar tudo para apagar</b> pega todas as ocorrências de uma vez (um nome, um CPF, um valor)."),
    ]),
    el("h3", { text: "Trocar texto" }),
    el("ul", null, [
      li("Em <b>Substituir</b>, clique na palavra e digite. A letra, o tamanho e a cor do lugar são copiados."),
      li("Para a mesma troca em todas as folhas, use a <b>Busca</b> e <b>Substituir todos</b>."),
    ]),
    el("h3", { text: "Inserir e revisar" }),
    el("ul", null, [
      li("<b>Texto</b> e <b>Nota</b>: clique e digite. <b>Desenhar</b>: segure e desenhe à mão livre (<kbd>Shift</kbd> faz linha reta). Pincéis: caneta, pincel (engrossa com a força da caneta ou a velocidade), marcador, esboço, tracejado, pontilhado, traço e ponto e <b>Some sozinho</b> (aponta e desaparece, não fica no PDF). Dá para pôr <b>ponta de seta</b> e <b>nome no traço</b> (ex.: — AF 25 mm —); 16 cores e outra à escolha. Botão direito em cima de um traço apaga. <b>Nuvem</b>, <b>Seta</b>, <b>Retângulo</b> e <b>Marca-texto</b>: arraste."),
      li("<b>Carimbos</b> guarda assinaturas (PNG ou JPG; o fundo branco pode sair sozinho) e carimbos de texto com nome e data."),
      li("Com <b>Selecionar</b>, mova, mude o tamanho pelos quadradinhos, troque a cor ou exclua. Duplo clique edita um texto."),
      li("Ao salvar, o que foi inserido passa a fazer parte da folha."),
    ]),
    el("h3", { text: "Trabalhar sobre a planta" }),
    el("ul", null, [
      li("<b>Medir</b> (tecla M) tem cinco modos. <b>Ler áreas</b>: clique em cada ambiente e o editor acha a área escrita (ex.: 40,57 m²), o nome e o pé-direito. <b>Área</b>: clique nos cantos; dá a área e o perímetro, e o <b>recorte</b> desconta pilar ou vazio. Com pé-direito, sai o volume. <b>Distância</b>: dois cliques, como uma régua. <b>Trajeto</b>: clique ao longo do tubo, eletroduto ou cabo; soma os trechos por sistema (água fria, quente, esgoto, pluvial, gás, elétrica, piscina), com acréscimo em %. Se quiser, a linha é desenhada na folha, na cor do sistema e com o comprimento escrito, e dá para inserir a legenda. <b>Contar</b>: clique em cada ponto de água, ralo ou tomada (dá para criar outros itens), ou conte quantas vezes um texto como “TUG” aparece nas folhas. <b>Tirar marcas</b>: botão direito em cima de uma marca tira essa; botão direito fora das marcas tira a última do item escolhido; Shift + arrastar um retângulo tira todas as marcas do item dentro dele (o aviso tem “Pôr de volta”). <b>Achar iguais</b>: arraste um retângulo em volta de um símbolo de exemplo e o editor acha os desenhos iguais na folha aberta, também em pé, de cabeça para baixo e espelhados. Em plantas com alas inclinadas, marque <b>Também desenhos girados em outro ângulo</b> e escreva o ângulo (ex.: 45); o editor já sugere o ângulo das paredes da folha. Um desenho encostado no outro (tomada dupla, uma sobre a outra) conta separado. A cor também conta: um símbolo vermelho não é achado numa grelha cinza. O editor diferencia tomada baixa, média e alta (vazia, meio cheia, cheia) e com ou sem círculo em volta. Símbolos de desenho igual que mudam só pelo texto ao lado (ex.: 20A) se separam em <b>Texto junto do símbolo</b>: “Só com” ou “Só sem” o texto. Confira (clique num quadro para tirar) e confirme. Funciona em plantas exportadas do CAD, não em plantas escaneadas. Enquanto procura, o botão <b>Interromper</b> (ou <kbd>Esc</kbd>) para a procura a qualquer momento. Se a procura passar de 1 minuto, ele pergunta se continua ou interrompe (dá para marcar “Não perguntar de novo nesta procura”). Interrompendo, você confere e conta os que já foram achados."),
      li("A escala é lida da folha (“ESC.: 1/50”), escolhida na lista ou calibrada clicando numa cota conhecida. <kbd>Shift</kbd> deixa o trecho reto. Na Área e no Trajeto, o <b>botão direito</b> do mouse termina o traço (o mesmo que duplo clique ou <kbd>Enter</kbd>). Ao calibrar ou trocar a escala, tudo é refeito: as medidas da lista, o comprimento escrito nos trajetos, a legenda, o quadro e os equipamentos colocados em escala (o que você editou ou redimensionou à mão fica como está). Calibrando numa folha que tem a escala escrita, as outras folhas recebem a mesma correção, proporcional à escala de cada uma."),
      li("O resultado sai em <b>Copiar</b> (cola no Excel), <b>Excel</b> (.xlsx), <b>Relatório PDF</b> no padrão Equiper, com as folhas marcadas (na janela de impressão, escolha “Salvar como PDF”), ou <b>Inserir na folha</b>."),
      li("A <b>calculadora</b> (botão ao lado das Configurações) é a mesma do ERP: básica ou científica, algébrica ou RPN (como a HP 12C), com memória e histórico. No computador ela abre numa janela própria, que pode ir para outra tela. Funciona pelo teclado. <b>Inserir no campo</b> põe o resultado no último campo do editor em que você clicou (ex.: Tamanho, pé-direito). Esc fecha."),
      li("Em <b>Carimbos</b>, o carimbo escolhido <b>continua escolhido</b>: clique na folha quantas vezes quiser, mesmo depois de desfazer (Ctrl+Z). Esc para parar; para mover um já colocado, use Selecionar. O número no canto de cada carimbo, marca ou equipamento mostra quantos já estão no PDF, e a lista <b>Já colocados neste PDF</b> mostra a contagem com as folhas (o botão Copiar contagem leva para o Excel)."),
      li("Em <b>Carimbos</b>, no alto, ficam as <b>marcas</b> (certo, seta, errado, estrela, coração e dúvida): escolha uma e clique na folha quantas vezes quiser; ela continua escolhida. Cada uma vem na sua cor, ou todas na cor que você escolher. O <b>Tamanho</b> (− e +, em mm de altura na folha) vale para as próximas que você colocar; os carimbos de texto têm o seu próprio Tamanho. O que já está na folha muda pelos quadradinhos dos cantos. Os equipamentos têm um filtro por área (Elétrica, Hidráulica, Climatização, Gás, Piscina, Sauna)."),
      li("Em <b>Carimbos</b>, os <b>equipamentos</b> (bomba, filtro, boiler, pressurizador, quadro…) entram no tamanho real, na escala da folha, com a identificação numerada sozinha (B-01, B-02…)."),
      li("Na <b>Nuvem</b>, marque “Numerar a nuvem” para pôr o triângulo com o número da revisão; depois, <b>Inserir tabela de revisões</b> monta a tabela com data e descrição."),
      li("<b>Camadas</b> (na barra de baixo): cada marcação fica numa camada (Geral, Hidráulica, Elétrica…). Esconda uma camada para ver só o que interessa. Ao salvar com camadas escondidas, o editor pergunta se elas ficam de fora, o que é bom para mandar ao cliente só uma parte. O botão direito numa marcação troca a camada."),
      li("<b>Comparar</b>: abra as duas versões da planta (em abas) e o editor gera um PDF novo, em vermelho o que saiu, em verde o que entrou e em cinza o que ficou igual. Se uma versão veio deslocada, ele alinha sozinho. Quando o automático não acerta (folha exportada em outra escala, carimbo diferente, desenho girado), use <b>Alinhar à mão e comparar</b>: a nova aparece em verde e a antiga em vermelho, uma sobre a outra; arraste a vermelha (ou use as setas, com <kbd>Shift</kbd> para passos maiores) até as linhas baterem e ficarem escuras. Com <b>Marcar pontos</b>, clique num canto na verde e no mesmo canto na vermelha, duas vezes, e o editor acerta posição, escala e giro sozinho. Roda do mouse dá zoom; botão do meio ou <kbd>Espaço</kbd> + arrastar anda pela folha."),
      li("No <b>Comparar</b>, cada versão tem o campo <b>Escala</b>: ele já vem com a escala escrita na folha (“ESC.: 1/50”), e dá para escolher outra. Com escalas diferentes (1:50 e 1:100), a antiga é aumentada ou diminuída para o tamanho da nova e encaixada sozinha. Em <b>Alinhar à mão</b>, além de arrastar, dá para mudar o <b>Tamanho</b> da antiga: botões − e +, teclas <kbd>+</kbd> e <kbd>−</kbd> (<kbd>Shift</kbd>: passo maior) ou <kbd>Alt</kbd>+roda do mouse, no ponto do mouse."),
      li("<b>Lupa</b> (tecla <kbd>Z</kbd> ou o botão ao lado do zoom): mostra a folha 4× maior em volta do mouse, para conferir uma cota sem mudar o zoom."),
    ]),
    el("h3", { text: "Linhas em branco e folhas" }),
    el("ul", null, [
      li("<b>Espaço</b> abre um espaço na altura clicada ou remove a faixa arrastada; o que está abaixo acompanha."),
      li("<b>Páginas</b> gira, exclui, duplica, muda a ordem (arraste as miniaturas), junta outro PDF e extrai folhas."),
    ]),
    el("h3", { text: "Pranchas grandes" }),
    el("ul", null, [li("A0 e A1 abrem leves: só a parte visível é desenhada em detalhe. Aproxime com <kbd>Ctrl</kbd> + rodinha até 6400%.")]),
  ],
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
  sobre: () => [
    el("div", { class: "about-block" }, [
      el("div", { class: "tb-cell tb-logo", html: '<img src="brand/logo.jpg" alt="Equiper" width="120" height="110">' }),
      el("div", { class: "tb-cell wide" }, [el("small", { text: "Programa" }), el("b", { text: "Editor de PDF" })]),
      el("div", { class: "tb-cell wide" }, [el("small", { text: "Empresa" }), el("b", { text: "Equiper Engenharia" })]),
      el("div", { class: "tb-cell" }, [el("small", { text: "Uso" }), el("b", { text: "Interno" })]),
      el("div", { class: "tb-cell" }, [el("small", { text: "Versão" }), el("b", { text: APP_VERSION + " · " + fmtBuild(APP_BUILD) })]),
      el("div", { class: "tb-cell" }, [el("small", { text: "Motor" }), el("b", { text: "MuPDF " + MUPDF_VERSION })]),
    ]),
    el("p", { html: "<b>Programa para uso interno da Equiper Engenharia.</b>" }),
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
    suf.value = Cfg.get("saveSuffix");
    const sufHint = el("small", { class: "hint" });
    const sufShow = () => { const x = String(suf.value).replace(/[\\/:*?"<>|]/g, ""); sufHint.textContent = "Exemplo: PEDIDO_010980.pdf vira PEDIDO_010980" + x + ".pdf" + (x ? "" : " (mesmo nome: o Windows pergunta antes de substituir)"); };
    suf.addEventListener("input", sufShow);
    suf.addEventListener("change", () => { Cfg.set("saveSuffix", suf.value); suf.value = Cfg.get("saveSuffix"); sufShow(); });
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
        { v: "always", label: "Sempre em abas, na janela já aberta", sub: "A planta nova vira a aba ativa. Se a janela estiver atrás de outras (o navegador não deixa ela vir para a frente sozinha), o ícone na barra de tarefas ganha um número e o título avisa “(1 novo)”: clique nela." },
        { v: "never", label: "Sempre numa janela nova" },
      ], (v) => { Cfg.set("launchMode", v); build(); }),
      el("h3", { text: "Outros" }),
      check("recents", "Lembrar os arquivos abertos recentemente", "Desligar apaga a lista da tela inicial."),
      check("updateCheck", "Avisar quando houver versão nova", "Desligado, só procura quando você clica no botão de versão."),
      P_.check("Manter o ícone da Equiper nos PDFs ao atualizar", Cfg.get("iconKeep"), (v) => { Cfg.set("iconKeep", v); if (v) iconHelperRun(); build(); },
        "O clique em Atualizar também chama o ajuste do ícone. Precisa do ajuste instalado neste computador."),
      Cfg.get("iconKeep") ? el("p", { class: "hint", html: "Na primeira vez o navegador pergunta se pode abrir um aplicativo do Windows: marque <b>Sempre permitir</b> e clique em <b>Abrir</b>. <a href=\"ferramentas/Icone_PDF_Equiper.bat\" download>Baixar o ajuste do ícone</a> · <a href=\"#\" data-icon-now>Reaplicar agora</a>" }) : null,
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
    ]);
    body.append(
      el("div", { class: "cfg-grid" }, [col1, col2]),
      el("p", { class: "hint cfg-foot", text: "As mudanças valem na hora e ficam guardadas neste computador, para este usuário do Windows. Limpar os dados de navegação do Edge ou do Chrome apaga as configurações." }),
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
  Launch.listeners.push(launchPump);
  launchPump();

  recentsLoad();
  libLoad();

  const bar = $("bootBar"), msg = $("bootMsg");
  try {
    await Engine.boot((m, f) => { msg.textContent = m; bar.style.width = Math.round(f * 100) + "%"; });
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
if (/[?&]teste\b/.test(location.search)) window.EQP = { openFile, openHandle, Cfg, cfgDialog, Areas, areasState, Layers, layersApply, Rev, EQ, openPdfBytes, surveyXlsxBytes, surveyReportHtml, surveyTables, areasText, saveZip, zipReadPdfs, Win, Launch, Tabs, Doc, View, get PV() { return PV; }, setTool, Engine, Erase, Search, Words, Sel: () => Sel, selObj, saveAs, buildOutput, historyStep, eraseApply, eraseToggleWords, Thumbs, Lib, get Tool() { return Tool; } };

boot();
