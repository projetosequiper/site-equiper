// ------------------------------------------------------------------ revisões (o que entrou em cada versão)
//
// A tela inicial é uma prancha: acima do carimbo fica o quadro de revisões, com as últimas versões e o que cada uma trouxe.
// A lista completa abre em Ajuda › Revisões. A CADA VERSÃO NOVA, acrescente uma entrada no começo de REVS:
//   v: versão; d: data da publicação (dd/mm/aaaa) — na versão que está sendo montada pode ficar null: usa a data da montagem;
//   items: { t: título curto (até uns 32 caracteres, aparece na tela inicial), s: frase de explicação (só na lista completa),
//            only: "agua" (só onde existe a Água quente) | "interna" (só na versão interna da Equiper) | "equiper" (as duas da Equiper) }
// Escreva para quem usa o programa: o que dá para fazer agora, sem nomes de arquivo ou de função.
const REVS = [
  { v: "3.54", d: "29/12/2026", items: [
    { t: "Medir: acha a escala no carimbo", s: "A escala escrita na folha agora é achada também no carimbo, quando o rótulo “Escala:” fica em cima e o valor embaixo, e quando vem escrita com espaços (1 : 50). O Medir, o Croqui e o Comparar já começam com ela, e continua dando para trocar na lista ou calibrar. Se a folha tiver mais de uma escala, o painel avisa." },
  ] },
  { v: "3.53", d: "28/12/2026", items: [
    { t: "Ícone do programa sem o fundo branco", s: "O ícone do Equiper Studio Pro no atalho, na barra de tarefas e na aba não tem mais o quadrado branco em volta. No programa já instalado, a troca aparece depois de aceitar a atualização nos três pontinhos da barra de título.", only: "interna" },
  ] },
  { v: "3.52", d: "28/12/2026", items: [
    { t: "Calculadora: colar e exportar", s: "A calculadora aceita colar: Ctrl+V ou o botão Colar traz um número, uma conta ou uma coluna de números copiada do Excel. No histórico, Copiar contas leva a sequência de contas feitas como texto e Exportar baixa uma planilha do Excel com a data, a conta e o resultado de cada uma." },
  ] },
  { v: "3.51", d: "24/12/2026", items: [
    { t: "Ajuda: assuntos das ferramentas novas", s: "A ajuda ganhou um assunto para cada uma das ferramentas mais novas, no mesmo padrão dos outros: abas e janelas, proteger com senha, reduzir o tamanho do PDF, arquivos .zip, configurações, idioma do programa, buscar no PDF, nuvem numerada e tabela de revisões, camadas, offset e arco e equipamentos em escala." },
    { t: "Ajuda: simulações do banheiro e da ducha higiênica", s: "As duas simulações mais novas da Água quente ganharam assunto próprio na ajuda, com os passos para mostrar ao cliente.", only: "interna" },
  ] },
  { v: "3.50", d: "24/12/2026", items: [
    { t: "Idiomas: programa inteiro traduzido", s: "Espanhol, italiano, francês, alemão e inglês agora cobrem o programa inteiro: avisos, janelas, medições, croqui, comparação, calculadora, a ajuda completa e estas notas de versão. Os carimbos prontos, a tabela de revisões, a legenda e os nomes sugeridos para os arquivos também acompanham o idioma." },
    { t: "Idiomas: Água quente e Reunião", s: "As simulações da Água quente e o painel da Reunião também estão traduzidos. A página que o convidado abre aparece no idioma do navegador dele.", only: "interna" },
  ] },
  { v: "3.49", d: "24/12/2026", items: [
    { t: "Idiomas: português, espanhol, italiano, francês, alemão e inglês", s: "O botão com a bandeira, no alto, abre a lista de idiomas. A troca vale na hora e fica guardada neste computador. Nesta primeira etapa estão traduzidos a tela inicial, a barra de cima, as ferramentas e seus painéis, as Configurações, a calculadora e os menus principais; a ajuda, os avisos e as janelas menos usadas continuam em português por enquanto." },
  ] },
  { v: "3.48", d: "24/12/2026", items: [
    { t: "Reunião: Seguir o apresentador mais à vista", s: "Na tela do convidado, o botão voltou para a barra de baixo. Enquanto o convidado anda pela folha por conta própria, ele fica vermelho, com o texto Seguir o apresentador: um clique volta para o que você está mostrando.", only: "interna" },
  ] },
  { v: "3.47", d: "23/12/2026", items: [
    { t: "Reunião: mais ferramentas para o convidado", s: "O convidado entra em Mover, para não riscar sem querer, e anda pela folha por conta própria (arrastar, rodinha, Shift + rodinha, Ctrl + rodinha, pinça). Ganhou caneta fina, média e grossa, linha, seta, retângulo, elipse, a caneta que some sozinha e a borracha. Quem sai e volta continua com a mesma cor.", only: "interna" },
    { t: "Reunião: controle por convidado e sala fixa", s: "No painel, a caneta ao lado de cada nome trava ou libera só aquela pessoa, e Limpar apaga os riscos dos convidados, só os de um convidado, ou tudo, incluindo os seus desenhos feitos na reunião. Clicar no nome de um convidado deixa corrigir. Quando alguém para de riscar, o nome aparece ao lado do risco por 2 segundos. Ao abrir, dá para escolher entre uma reunião única (link novo) e a Minha sala, com o link sempre igual.", only: "interna" },
  ] },
  { v: "3.46", d: "23/12/2026", items: [
    { t: "Salvar com senha", s: "Na seta ao lado de Salvar, Salvar com senha gera uma cópia do PDF que só abre com a senha que você escolher. Para tirar a senha de um PDF continua como era: abra com a senha e salve, a cópia sai sem senha." },
  ] },
  { v: "3.45", d: "23/12/2026", items: [
    { t: "Reunião: desenhar junto", s: "O botão Reunião, na barra de cima, abre uma sessão e dá um link. Quem recebe o link abre no navegador (computador, tablet ou celular), vê a folha que você está mostrando, acompanhando o seu zoom, e risca ou aponta nela ao vivo, cada um com o seu nome e a sua cor. No fim, os riscos podem ser gravados no PDF, na camada Reunião, ou descartados.", only: "interna" },
    { t: "Configurações cabem na tela", s: "A janela de Configurações voltou a caber inteira em telas de notebook (1366 × 768), sem rolar." },
  ] },
  { v: "3.44", d: "23/12/2026", items: [
    { t: "Ícone do programa instalado", s: "O ícone do programa instalado no computador passa a acompanhar o da tela inicial. Como o navegador pede confirmação para trocar o ícone de um programa já instalado, pode ser preciso aceitar a atualização no menu de três pontinhos da janela do programa." },
    { t: "Lista de recentes protegida", s: "O programa pede ao navegador para guardar de forma permanente a lista de arquivos recentes, os carimbos e as preferências. E um arquivo só sai da lista quando não existe mais; deixar de dar a permissão de leitura não tira." },
    { t: "Botão Abrir só com o ícone", s: "Na barra de cima, o Abrir ficou só com a pasta. O atalho Ctrl+O continua valendo." },
  ] },
  { v: "3.43", d: "22/12/2026", items: [
    { t: "Ducha higiênica: água cruzando", s: "Na Água quente, Simulação 3: uma demonstração pronta, sem precisar desenhar. Com os dois registros da ducha higiênica abertos e o gatilho solto, a água fria passa para o tubo de quente (com o chuveiro aberto) e a quente passa para o tubo de fria (com a torneira de fria aberta). A água aparece andando nos tubos, com a cor da temperatura.", only: "agua" },
  ] },
  { v: "3.42", d: "22/12/2026", items: [
    { t: "Aquecedor ligado ao boiler", s: "Na Água quente, o próprio desenho diz como o aquecedor a gás trabalha com o boiler: um tubo do aquecedor ao boiler é em série, antes; um tubo do boiler ao aquecedor, com as duchas saindo do aquecedor, é em série, depois; dois tubos entre os dois, com uma bomba pequena num deles, é em paralelo (apoio a gás). A apresentação mostra a água andando em cada caso.", only: "agua" },
    { t: "Mais de uma fonte na planta", s: "Com dois aquecimentos na mesma planta (por exemplo, um boiler e um aquecedor), cada ducha é calculada e apresentada com a fonte que a alimenta. Antes só valia a última fonte colocada.", only: "agua" },
  ] },
  { v: "3.41", d: "22/12/2026", items: [
    { t: "Tempo da volta da circulação", s: "Na apresentação da Água quente, junto do botão Com circulação: o tempo que a água leva, com a bomba ligada, até o tê onde começa o retorno e até a bomba. É só informação; a vazão da bomba se ajusta na bomba.", only: "agua" },
  ] },
  { v: "3.40", d: "21/12/2026", items: [
    { t: "Retorno ligado em dois pontos", s: "Na Água quente, quando o retorno liga na ida em mais de um ponto, a circulação volta pela ligação mais perto do aquecimento. A apresentação mostra o erro: ao esfriar, a ida e o retorno depois dessa ligação esfriam.", only: "agua" },
  ] },
  { v: "3.39", d: "21/12/2026", items: [
    { t: "Barra de cima mais enxuta", s: "Saiu o texto “Editor de PDF” ao lado do nome do programa. Clicar no nome ou no ícone continua abrindo o Sobre." },
  ] },
  { v: "3.38", d: "21/12/2026", items: [
    { t: "Medidas com texto legível", s: "O texto das medidas fica preso à folha e é proporcional à escala: aproximando a vista, cresce junto com a planta. Vale também para as cotas do Croqui e para o comprimento escrito nos trajetos." },
    { t: "Calibrar já vem preenchido", s: "O campo traz o que a medida clicada dá na escala atual. Se estiver certo, é só dar Enter; se não, digite a medida real." },
    { t: "Revisões na tela inicial", s: "As últimas versões e o que cada uma trouxe, acima do carimbo, como numa prancha." },
    { t: "Novo nome: " + BRAND.product, s: "O programa passa a se chamar " + BRAND.product + ".", only: "equiper" },
    { t: "Ícone novo do programa", s: "O ícone novo aparece no programa instalado, no atalho, na aba e no carimbo da tela inicial.", only: "equiper" },
  ] },
  { v: "3.37", d: "21/12/2026", items: [
    { t: "Reduzir o tamanho do PDF", s: "Na seta ao lado de Salvar. Sugere 10 MB, o limite para assinar no Gov.br: recompacta sem alterar nada e, se não couber, diminui fotos e imagens só até caber." },
    { t: "Escala única para o PDF", s: "A escala escolhida ou calibrada numa ferramenta vale para todas. O Croqui ganhou Calibrar com uma medida." },
    { t: "Botão direito termina o tubo", s: "Na Água quente, desenhando um tubo, o botão direito do mouse vale como Enter.", only: "agua" },
    { t: "Banheiro: velocidade do tempo", s: "Na simulação do banheiro, botões para deixar o tempo mais devagar ou mais rápido (¼× a 5×).", only: "agua" },
  ] },
  { v: "3.36", d: "21/12/2026", items: [
    { t: "Água quente: duas simulações", s: "Simulação 1, a espera pela água quente até a ducha; Simulação 2, o banheiro, com o tempo depois de mexer no registro. As duas ficam sempre presentes.", only: "agua" },
  ] },
  { v: "3.35", d: "21/12/2026", items: [
    { t: "Simulação do banheiro", s: "Do registro até a ducha: registro único ou duplos, Y misturador perto dos registros ou solução Equiper, ducha de parede ou de teto.", only: "agua" },
    { t: "Dividir o tubo num ponto", s: "Em Editar, para mudar a bitola só de uma parte do tubo.", only: "agua" },
  ] },
  { v: "3.34", d: "21/12/2026", items: [
    { t: "Trocar de ducha mantém a água", s: "Na apresentação, a água quente continua no tubo ao trocar de ducha; só o botão Esfriar esfria.", only: "agua" },
  ] },
  { v: "3.33", d: "20/12/2026", items: [
    { t: "Duchas numeradas", s: "Cada ponto de uso entra numerado (Ducha 1, 2, 3…) e dá para escolher qual testar.", only: "agua" },
    { t: "Esfriar a água no tubo", s: "Botão na apresentação para recomeçar com o tubo frio.", only: "agua" },
  ] },
  { v: "3.32", d: "20/12/2026", items: [
    { t: "Duas versões da Equiper", s: "A interna, com tudo, e a cedida a amigos e parceiros.", only: "interna" },
  ] },
  { v: "3.31", d: "20/12/2026", items: [
    { t: "Aquecedores e boilers reais", s: "Aquecedor a gás normal e grande e boilers no tamanho real, na escala da planta.", only: "agua" },
    { t: "Circulação mais fácil de ligar", s: "O quadro de tempos diz o que falta para a circulação funcionar; a escala pode ser calibrada numa medida conhecida.", only: "agua" },
  ] },
  { v: "3.30", d: "20/12/2026", items: [
    { t: "Girar carimbos e imagens", s: "Carimbos, marcas, equipamentos e imagens podem ser girados." },
    { t: "Água quente e circulação", s: "Tubos de ida e retorno na planta, tempo até a água quente chegar e apresentação para o cliente.", only: "agua" },
  ] },
  { v: "3.29", d: "18/12/2026", items: [
    { t: "Medir: Offset e Arco", s: "Linhas de construção paralelas e arcos, na escala da folha." },
  ] },
  { v: "3.28", d: "17/12/2026", items: [
    { t: "Botão + para a tela inicial", s: "Mostra os arquivos recentes sem fechar o que está aberto." },
    { t: "Barra de título própria", s: "No programa instalado, a barra preta do editor pode virar a barra de título." },
  ] },
  { v: "3.27", d: "17/12/2026", items: [
    { t: "O editor vem para a frente", s: "Abrir um PDF pelo Windows traz o editor para a frente, com a planta nova na aba ativa. Passou a ser o padrão." },
  ] },
  { v: "3.25", d: "16/12/2026", items: [
    { t: "Voltar e Limpar tudo", s: "Botões no alto do painel das ferramentas de desenho, dos Carimbos, do Croqui e do Medir." },
    { t: "Fechar as outras abas", s: "Um botão fecha todas as abas menos a atual." },
  ] },
  { v: "3.24", d: "14/12/2026", items: [
    { t: "Extrair várias folhas", s: "Para outro PDF, por intervalo: 18-35, 18-fim, 3, 5-7." },
  ] },
];

/** As revisões que valem para esta versão do programa (cada marca vê só o que ela tem). */
function revsList() {
  const has = (o) => !o || (o === "agua" ? BRAND.agua : o === "interna" ? BRAND.id === "equiper" : o === "equiper" ? BRAND.id === "equiper" || BRAND.id === "amigos" : true);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(APP_BUILD || ""), built = m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  return REVS.map((r) => ({ v: r.v, d: r.d || built, cur: r.v === APP_VERSION, items: r.items.filter((it) => has(it.only)) })).filter((r) => r.items.length);
}

/** Quadro de revisões da tela inicial: as três últimas, com até dois itens cada; um clique abre a lista completa. */
function revsHome() {
  const box = $("revs");
  if (!box) return;
  const list = revsList().slice(0, 3);
  box.hidden = !list.length;
  if (!list.length) return;
  box.textContent = "";
  box.append(
    el("div", { class: "revs-head" }, [el("span", { text: "Revisões" }), el("button", { class: "link", type: "button", text: "ver todas", onclick: () => helpDialog("revisoes") })]),
    el("div", { class: "revs-cols", "aria-hidden": "true" }, [el("small", { text: "Rev." }), el("small", { text: "Data" }), el("small", { text: "O que entrou" })]),
    ...list.map((r) => el("button", { class: "rev-row" + (r.cur ? " cur" : ""), type: "button", title: "Ver tudo o que entrou na " + r.v, onclick: () => helpDialog("revisoes") }, [
      el("b", { class: "rev-v", text: r.v }),
      el("span", { class: "rev-d", text: r.d.slice(0, 5) }),
      el("span", { class: "rev-t" }, r.items.slice(0, 2).map((it) => el("span", { text: it.t })).concat(r.items.length > 2 ? [el("small", { text: `e mais ${r.items.length - 2}` })] : [])),
    ])),
  );
}

/** Ajuda › Revisões: tudo o que entrou em cada versão. */
function revsHelp() {
  return revsList().map((r) => el("section", { class: "rev-sec" + (r.cur ? " cur" : "") }, [
    el("h3", null, [el("b", { text: r.v }), el("span", { text: r.d }), r.cur ? el("em", { text: "esta versão" }) : null]),
    el("ul", null, r.items.map((it) => el("li", null, [el("b", { text: it.t }), it.s ? el("span", { text: " " + it.s }) : null]))),
  ]));
}
