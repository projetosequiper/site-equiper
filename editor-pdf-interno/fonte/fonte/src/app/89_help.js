/*
 * Ajuda "Como usar": cartões coloridos por assunto, cada um com passos numerados, um desenho simples,
 * uma dica e, embaixo, "Mais detalhes" (o texto completo de antes). Procurar filtra por qualquer palavra.
 */

const HELP_CATS = {
  arq: { name: "Arquivo", color: "#2563eb" },
  txt: { name: "Texto", color: "#7c3aed" },
  rev: { name: "Revisar", color: "#ea580c" },
  pla: { name: "Planta", color: "#059669" },
  fol: { name: "Folhas", color: "#64748b" },
};

// desenhos simples (220 × 120)
const HP = {
  open: `<rect x="20" y="30" width="70" height="78" rx="6" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/><path d="M32 50h46M32 62h46M32 74h30" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/><text x="55" y="100" font-size="12" font-weight="700" fill="#2563eb" text-anchor="middle">PDF</text>
    <path d="M100 68h28" stroke="#94a3b8" stroke-width="3" stroke-dasharray="5 4"/><path d="M124 61l9 7-9 7" fill="none" stroke="#94a3b8" stroke-width="3"/>
    <rect x="140" y="22" width="66" height="90" rx="6" fill="#fff" stroke="#cbd5e1" stroke-width="2"/><rect x="140" y="22" width="22" height="10" rx="3" fill="#2563eb"/><rect x="164" y="22" width="20" height="10" rx="3" fill="#cbd5e1"/><rect x="186" y="22" width="20" height="10" rx="3" fill="#cbd5e1"/><path d="M150 48h46M150 60h46M150 72h30" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>`,
  erase: `<rect x="30" y="16" width="160" height="92" rx="6" fill="#fff" stroke="#cbd5e1" stroke-width="2"/><path d="M46 36h128M46 56h40M150 56h24M46 76h128M46 96h90" stroke="#94a3b8" stroke-width="5" stroke-linecap="round"/><rect x="92" y="47" width="52" height="18" rx="4" fill="#fee2e2" stroke="#dc2626" stroke-width="2" stroke-dasharray="4 3"/><path d="M100 50l36 12M136 50l-36 12" stroke="#dc2626" stroke-width="2.5"/>`,
  replace: `<rect x="14" y="42" width="78" height="34" rx="8" fill="#ede9fe" stroke="#7c3aed" stroke-width="2"/><text x="53" y="65" font-size="15" fill="#7c3aed" text-anchor="middle" text-decoration="line-through">R$ 100</text><path d="M100 59h26" stroke="#7c3aed" stroke-width="3"/><path d="M121 51l9 8-9 8" fill="none" stroke="#7c3aed" stroke-width="3"/><rect x="136" y="42" width="78" height="34" rx="8" fill="#7c3aed"/><text x="175" y="65" font-size="15" font-weight="700" fill="#fff" text-anchor="middle">R$ 150</text>`,
  copy: `<rect x="20" y="18" width="110" height="86" rx="6" fill="#fff" stroke="#cbd5e1" stroke-width="2"/><rect x="30" y="34" width="90" height="40" fill="#ede9fe" stroke="#7c3aed" stroke-width="2" stroke-dasharray="5 3"/><path d="M38 46h74M38 60h56" stroke="#7c3aed" stroke-width="4" stroke-linecap="round"/><path d="M138 60h20" stroke="#94a3b8" stroke-width="3"/><path d="M153 53l8 7-8 7" fill="none" stroke="#94a3b8" stroke-width="3"/><rect x="166" y="30" width="44" height="60" rx="4" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/><path d="M166 45h44M166 60h44M166 75h44M188 30v60" stroke="#16a34a" stroke-width="1.5"/>`,
  review: `<path d="M40 70c-14 0-14-22 0-22 0-14 22-14 26-4 6-10 26-8 26 6 14 0 14 20 0 20-2 12-22 12-26 4-6 8-26 8-26-4z" fill="#ffedd5" stroke="#ea580c" stroke-width="2.5"/><path d="M118 86l50-44" stroke="#ea580c" stroke-width="3"/><path d="M160 40l12-2-3 12z" fill="#ea580c"/><path d="M128 100c12-10 24 6 36-4s22 4 34-6" fill="none" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/><rect x="150" y="16" width="56" height="20" rx="4" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.5"/><text x="178" y="30" font-size="10" fill="#854d0e" text-anchor="middle">nota</text>`,
  stamp: `<rect x="26" y="30" width="110" height="44" rx="6" fill="none" stroke="#16a34a" stroke-width="3"/><text x="81" y="58" font-size="16" font-weight="800" fill="#16a34a" text-anchor="middle">APROVADO</text><text x="81" y="90" font-size="10" fill="#64748b" text-anchor="middle">11/12/2026</text><path d="M156 50l12 12 26-28" fill="none" stroke="#16a34a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M170 92l5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1z" fill="#f59e0b"/>`,
  measure: `<path d="M30 24h110v40h46v42H30z" fill="#d1fae5" stroke="#059669" stroke-width="2.5"/><circle cx="30" cy="24" r="4" fill="#059669"/><circle cx="140" cy="24" r="4" fill="#059669"/><circle cx="140" cy="64" r="4" fill="#059669"/><circle cx="186" cy="64" r="4" fill="#059669"/><circle cx="186" cy="106" r="4" fill="#059669"/><circle cx="30" cy="106" r="4" fill="#059669"/><rect x="58" y="56" width="74" height="24" rx="12" fill="#059669"/><text x="95" y="73" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">24,5 m²</text>`,
  count: `<rect x="18" y="16" width="184" height="92" rx="6" fill="#fff" stroke="#cbd5e1" stroke-width="2"/><path d="M18 62h120M138 16v92" stroke="#cbd5e1" stroke-width="2"/>${[[44, 38, 1], [104, 40, 2], [64, 88, 3], [168, 44, 4], [176, 90, 5]].map(([x, y, n]) => `<circle cx="${x}" cy="${y}" r="11" fill="#059669"/><text x="${x}" y="${y + 4.5}" font-size="12" font-weight="700" fill="#fff" text-anchor="middle">${n}</text>`).join("")}`,
  similar: `<rect x="18" y="16" width="184" height="92" rx="6" fill="#fff" stroke="#cbd5e1" stroke-width="2"/>${[[40, 34], [110, 30], [160, 70], [60, 80]].map(([x, y], k) => `<path d="M${x} ${y + 16}l10-16 10 16z" fill="${k ? "none" : "#ef4444"}" stroke="#ef4444" stroke-width="2"/><rect x="${x - 5}" y="${y - 5}" width="30" height="26" rx="3" fill="none" stroke="${k ? "#059669" : "#2563eb"}" stroke-width="2" ${k ? "" : 'stroke-dasharray="4 3"'}/>`).join("")}<text x="150" y="40" font-size="11" font-weight="700" fill="#059669">3 iguais</text>`,
  compare: `<path d="M30 30h80v60H30z" fill="none" stroke="#94a3b8" stroke-width="3"/><path d="M110 30h40v60h-40" fill="none" stroke="#16a34a" stroke-width="4"/><path d="M70 30v30" stroke="#dc2626" stroke-width="4"/><rect x="160" y="30" width="12" height="12" fill="#16a34a"/><text x="176" y="40" font-size="10" fill="#334155">entrou</text><rect x="160" y="52" width="12" height="12" fill="#dc2626"/><text x="176" y="62" font-size="10" fill="#334155">saiu</text><rect x="160" y="74" width="12" height="12" fill="#94a3b8"/><text x="176" y="84" font-size="10" fill="#334155">igual</text>`,
  plan: `<defs><pattern id="hh" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><path d="M0 0v6" stroke="#334155" stroke-width="1.2"/></pattern></defs><path d="M30 20h160v84H30zM38 28v68h144V28z" fill="url(#hh)" fill-rule="evenodd" stroke="#0f172a" stroke-width="2"/><rect x="86" y="18" width="40" height="12" fill="#fff"/><path d="M86 20h40M86 28h40M86 24h40" stroke="#0f172a" stroke-width="1"/><rect x="60" y="94" width="30" height="12" fill="#fff"/><path d="M60 96v-28" stroke="#0f172a" stroke-width="2"/><path d="M60 68a28 28 0 0 1 28 28" fill="none" stroke="#0f172a" stroke-width="1.2"/><path d="M30 12h160" stroke="#059669" stroke-width="1"/><text x="110" y="10" font-size="9" fill="#059669" text-anchor="middle">5,00</text><text x="130" y="66" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">SALA</text>`,
  agua: `<rect x="14" y="16" width="30" height="30" rx="15" fill="#fff" stroke="#0f172a" stroke-width="2.5"/><text x="29" y="35" font-size="11" font-weight="800" fill="#0f172a" text-anchor="middle">BL</text><path d="M29 46v22h96v34" fill="none" stroke="#d71a1f" stroke-width="4" stroke-linejoin="round"/><path d="M125 102h22" fill="none" stroke="#2f7fe0" stroke-width="4"/><path d="M147 108h16v-46H38V44" fill="none" stroke="#ee8418" stroke-width="2.5" stroke-dasharray="6 4"/><circle cx="96" cy="62" r="7" fill="#fff" stroke="#0f172a" stroke-width="2"/><path d="M93 58l7 4-7 4z" fill="#0f172a"/><circle cx="150" cy="96" r="7" fill="#fff" stroke="#2f7fe0" stroke-width="2.5"/><rect x="164" y="18" width="46" height="30" rx="8" fill="#0f172a"/><text x="187" y="38" font-size="14" font-weight="800" fill="#fff" text-anchor="middle">18 s</text><path d="M187 48v10" stroke="#0f172a" stroke-width="2"/>`,
  pages: `${[0, 1, 2].map((k) => `<rect x="${24 + k * 62}" y="${24 + (k === 1 ? -6 : 0)}" width="50" height="70" rx="4" fill="${k === 1 ? "#e2e8f0" : "#fff"}" stroke="${k === 1 ? "#64748b" : "#cbd5e1"}" stroke-width="2"/><text x="${49 + k * 62}" y="${110}" font-size="12" fill="#64748b" text-anchor="middle">${k + 1}</text>`).join("")}<path d="M100 36a14 14 0 1 1 -2 18" fill="none" stroke="#64748b" stroke-width="2.5"/><path d="M95 50l3 6 6-3" fill="none" stroke="#64748b" stroke-width="2.5"/>`,
  calc: `<rect x="70" y="10" width="80" height="104" rx="10" fill="#1e293b"/><rect x="78" y="18" width="64" height="22" rx="4" fill="#bbf7d0"/><text x="138" y="34" font-size="13" font-weight="700" fill="#14532d" text-anchor="end">1.250</text>${[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${78 + c * 16}" y="${48 + r * 20}" width="13" height="15" rx="3" fill="${c === 3 ? "#ea580c" : "#475569"}"/>`).join("")).join("")}`,
};

const HELP_TOPICS = [
  { id: "abrir", cat: "arq", ic: "open", pic: "open", title: "Abrir e salvar", sub: "Abrir PDFs em abas, salvar uma cópia ou por cima.",
    steps: ["Clique em <b>Abrir</b> ou arraste o PDF para a janela. Cada arquivo abre na sua <b>aba</b>.", "Faça as alterações.", "Clique em <b>Salvar como…</b>: sai uma cópia com <b>_editado</b> no nome. Depois, <kbd>Ctrl</kbd>+<kbd>S</kbd> grava de novo nela."],
    tip: "Os arquivos ficam neste computador. Nada é enviado para a internet.",
    more: () => HELP_MORE.abrir },
  { id: "copiar", cat: "txt", ic: "textsel", pic: "copy", title: "Copiar texto e tabelas", sub: "Levar texto ou uma tabela da planta para o Excel.",
    steps: ["Com <b>Selecionar</b>, arraste sobre o texto.", "Aperte <kbd>Ctrl</kbd>+<kbd>C</kbd> (ou o botão Copiar que aparece).", "Para tabela, use <b>Copiar</b> (<kbd>X</kbd>) › <b>Retângulo</b>: as colunas saem separadas, prontas para o Excel."],
    tip: "PDF escaneado (só imagem) não tem texto para copiar.", more: () => HELP_MORE.copiar },
  { id: "apagar", cat: "txt", ic: "eraser", pic: "erase", title: "Apagar de verdade", sub: "Tirar nomes, valores ou áreas do arquivo.",
    steps: ["Escolha <b>Apagar</b>.", "Clique nas palavras ou arraste uma área.", "Clique em <b>Apagar definitivamente</b>."],
    tip: "O conteúdo sai do arquivo, não fica só coberto. Para apagar um nome em todas as folhas, use a <b>Busca</b> › Marcar tudo para apagar.", more: () => HELP_MORE.apagar },
  { id: "trocar", cat: "txt", ic: "replace", pic: "replace", title: "Trocar um texto", sub: "Corrigir uma palavra ou um valor.",
    steps: ["Escolha <b>Substituir</b>.", "Clique na palavra.", "Digite o texto novo. Letra, tamanho e cor são copiados."],
    tip: "Para trocar em todas as folhas: <b>Busca</b> › <b>Substituir todos</b>.", more: () => HELP_MORE.trocar },
  { id: "revisar", cat: "rev", ic: "cloud", pic: "review", title: "Revisar o desenho", sub: "Desenho à mão, nuvem, seta, retângulo, nota.",
    steps: ["Escolha a ferramenta na barra da esquerda (Desenhar, Nuvem, Seta…).", "Arraste na folha. No <b>Desenhar</b>, escolha o pincel e a cor no painel.", "Para mover ou mudar a cor depois, use <b>Selecionar</b>."],
    tip: "Errou? No alto do painel, <b>Voltar</b> desfaz o último traço e <b>Limpar tudo</b> apaga o que aquela ferramenta fez nesta folha (com <b>Pôr de volta</b>). Vale também no Croqui, nos Carimbos e no Medir e contar.", more: () => HELP_MORE.revisar },
  { id: "carimbos", cat: "rev", ic: "stamp", pic: "stamp", title: "Carimbos, marcas e assinaturas", sub: "✓ ✕ ★, APROVADO, assinatura, equipamentos em escala.",
    steps: ["Abra <b>Carimbos</b>.", "Escolha uma marca, um carimbo ou a sua assinatura.", "Clique na folha quantas vezes quiser. <kbd>Esc</kbd> para."],
    tip: "Para <b>girar</b>: antes de colocar, use ↺ ↻ em “Girar ao colocar” (ou <kbd>R</kbd>); depois de colocado, selecione e arraste a bolinha de cima. O número no canto de cada carimbo mostra quantos já estão no PDF.", more: () => HELP_MORE.carimbos },
  { id: "medir", cat: "pla", ic: "area", pic: "measure", title: "Medir áreas e distâncias", sub: "Área, perímetro, régua, trajeto, offset e arco.",
    steps: ["Escolha <b>Medir</b> (<kbd>M</kbd>) e confira a <b>escala</b> no painel.", "Escolha o modo: Ler áreas, Área, Distância ou Trajeto.", "Clique na planta. Termine com duplo clique, <kbd>Enter</kbd> ou botão direito."],
    tip: "A <b>calibração</b> vale para todos os modos e folhas do PDF aberto, mesmo saindo e voltando ao Medir. O resultado vai para o Excel pelo botão <b>Copiar</b> ou <b>Excel</b>.", more: () => HELP_MORE.medir },
  { id: "contar", cat: "pla", ic: "target", pic: "count", title: "Contar pontos", sub: "Tomadas, ralos, pontos de água…",
    steps: ["Em <b>Medir</b>, escolha <b>Contar</b> e o item.", "Clique em cada ponto da planta.", "Errou? <b>Botão direito</b> tira a marca."],
    tip: "Shift + arrastar um retângulo tira várias marcas de uma vez.", more: () => HELP_MORE.contar },
  { id: "iguais", cat: "pla", ic: "search", pic: "similar", title: "Achar símbolos iguais", sub: "O editor conta os desenhos iguais sozinho.",
    steps: ["Em <b>Contar</b>, clique em <b>Achar iguais</b>.", "Arraste um retângulo em volta de um símbolo de exemplo.", "Confira (clique num quadro para tirar) e confirme."],
    tip: "Escolha o exemplo na própria planta, não na legenda.", more: () => HELP_MORE.iguais },
  { id: "croqui", cat: "pla", ic: "plan", pic: "plan", title: "Croqui de planta", sub: "Paredes, portas, janelas, cotas, móveis — em escala.",
    steps: ["Escolha <b>Croqui</b> (<kbd>W</kbd>) e confira a escala.", "Em <b>Parede</b>, clique ponto a ponto. Para dar a medida, digite (ex.: 4,20) e <kbd>Enter</kbd>.", "Depois, <b>Porta</b> e <b>Janela</b>: passe sobre a parede e clique. Termine com <b>Cota</b>, <b>Ambiente</b> e <b>Móveis</b>."],
    tip: "Em <b>Editar</b>, arraste uma parede e as vizinhas acompanham. O croqui sai em DXF para o AutoCAD.", more: () => HELP_MORE.croqui },
  { id: "aguaquente", cat: "pla", ic: "water", pic: "agua", title: "Água quente e circulação", sub: "Tubos, boiler e bomba — e quanto a água quente demora para chegar.",
    steps: ["Escolha <b>Água quente</b> (<kbd>U</kbd>). Em <b>Equipamentos</b>, ponha o boiler (ou o aquecedor), a ducha e os outros pontos de uso.", "Em <b>Tubos</b>, escolha CPVC ou PPR e a bitola, e clique do boiler até a ducha. Para mudar a bitola no meio, escolha a nova antes do próximo clique. O retorno volta da ducha ao boiler, com a bomba em cima.", "Em <b>Dados e resultado</b>, informe os andares acima, o pressurizador e a vazão. Depois, <b>Apresentar ao cliente</b>."],
    tip: "Na apresentação, a barra <b>Tubo parado há</b> mostra o tubo esfriando; <b>Abrir o chuveiro</b> mostra a água fria sendo empurrada até chegar a quente.", more: () => HELP_MORE.aguaquente },
  { id: "comparar", cat: "pla", ic: "compare", pic: "compare", title: "Comparar duas versões", sub: "Ver o que entrou e o que saiu na planta.",
    steps: ["Abra as duas versões (cada uma numa aba).", "Escolha <b>Comparar</b>, a nova e a antiga.", "Clique em <b>Comparar</b>: verde entrou, vermelho saiu, cinza igual."],
    tip: "Escalas diferentes (1:50 e 1:100)? Escolha a escala de cada uma no painel.", more: () => HELP_MORE.comparar },
  { id: "folhas", cat: "fol", ic: "pages", pic: "pages", title: "Folhas e espaço", sub: "Girar, excluir, juntar, extrair, abrir espaço.",
    steps: ["Escolha <b>Páginas</b>.", "Arraste as miniaturas para mudar a ordem; use os botões para girar, duplicar ou excluir.", "<b>Juntar PDF</b> traz outro arquivo. Para tirar um pedaço, escreva as folhas em <b>Extrair várias folhas</b> (ex.: <b>18-35</b> ou <b>18-fim</b>): sai um PDF novo só com elas e o arquivo aberto continua igual."],
    tip: "<b>Espaço</b> abre ou fecha um espaço numa folha e o que está embaixo acompanha.", more: () => HELP_MORE.folhas },
  { id: "calc", cat: "fol", ic: "plus", pic: "calc", title: "Calculadora", sub: "A mesma do ERP, ao lado das Configurações.",
    steps: ["Clique no botão da calculadora, no alto.", "Faça a conta pelo teclado ou pelos botões.", "<b>Inserir no campo</b> põe o resultado no último campo em que você clicou."],
    tip: "No computador ela abre numa janela própria, que pode ir para outra tela.", more: () => HELP_MORE.calc },
];

/** O texto completo de antes, por assunto (em "Mais detalhes"). */
const HELP_MORE = {};

function helpTopics() {
  const wrap = el("div", { class: "hp" });
  const q = el("input", { class: "field hp-q", type: "search", placeholder: "Procurar na ajuda (ex.: escala, tomada, assinatura)", "aria-label": "Procurar na ajuda" });
  const list = el("div", { class: "hp-list" });
  const plain = (s) => String(s).replace(/<[^>]+>/g, " ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const text = (t) => plain([t.title, t.sub, ...t.steps, t.tip, ...(t.more() || [])].join(" "));
  const card = (t) => {
    const c = HELP_CATS[t.cat];
    return el("button", { class: "hp-card", style: `--c:${c.color}`, onclick: () => open(t) }, [
      el("span", { class: "hp-ic", "data-ic": t.ic, "data-size": 22 }),
      el("span", { class: "hp-txt" }, [el("b", { text: t.title }), el("small", { text: t.sub })]),
      el("span", { class: "hp-tag", text: c.name }),
    ]);
  };
  const renderList = () => {
    const words = plain(q.value).split(/\s+/).filter(Boolean);
    const hits = HELP_TOPICS.filter((t) => { const s = text(t); return words.every((w) => s.includes(w)); });
    list.textContent = "";
    if (!hits.length) { list.append(el("p", { class: "hp-none", text: "Nada encontrado. Tente outra palavra." })); return; }
    for (const [k, c] of Object.entries(HELP_CATS)) {
      const ts = hits.filter((t) => t.cat === k);
      if (!ts.length) continue;
      list.append(el("div", { class: "hp-group", style: `--c:${c.color}` }, [el("h3", { text: c.name }), el("div", { class: "hp-grid" }, ts.map(card))]));
    }
    hydrateIcons(list);
  };
  const open = (t) => {
    const c = HELP_CATS[t.cat];
    wrap.textContent = "";
    const back = el("button", { class: "btn hp-back", text: "← Todos os assuntos", onclick: () => { wrap.textContent = ""; wrap.append(q, list); renderList(); } });
    const more = t.more() || [];
    wrap.append(
      back,
      el("div", { class: "hp-head", style: `--c:${c.color}` }, [el("span", { class: "hp-ic big", "data-ic": t.ic, "data-size": 28 }), el("div", null, [el("small", { text: c.name }), el("h3", { text: t.title })])]),
      el("div", { class: "hp-body" }, [
        el("ol", { class: "hp-steps", style: `--c:${c.color}` }, t.steps.map((s) => el("li", { html: s }))),
        el("div", { class: "hp-pic", html: `<svg viewBox="0 0 220 120" role="img" aria-label="${t.title}">${HP[t.pic] || ""}</svg>` }),
      ]),
      t.tip ? el("div", { class: "hp-tip", html: "<b>Dica:</b> " + t.tip }) : null,
      more.length ? el("details", { class: "hp-more" }, [el("summary", { text: "Mais detalhes" }), el("ul", null, more.map((h) => li(h)))]) : null,
    );
    hydrateIcons(wrap);
    wrap.scrollIntoView({ block: "start" });
  };
  q.addEventListener("input", renderList);
  wrap.append(q, list);
  renderList();
  setTimeout(() => q.focus(), 50);
  return [wrap];
}

HELP_MORE.abrir = [
  "Abra pelo botão <b>Abrir</b>, arrastando o PDF para a janela ou, com o programa instalado, por <b>Abrir com</b> no Windows. Dá para escolher vários de uma vez: cada PDF abre na sua <b>aba</b>, na barra de cima.",
  "Selecionando vários PDFs no Windows e mandando abrir, cada um chega numa janela e elas se juntam sozinhas numa só, em abas (as outras se fecham em um instante). Um PDF aberto pelo Windows mais tarde também vira uma aba na janela já aberta, e fica como aba ativa. Se essa janela estiver atrás de outras (o navegador não deixa ela vir para a frente sozinha), o ícone do editor na barra de tarefas ganha um número e o título avisa “(1 novo)”: é só clicar nela.",
  "O botão <b>+</b>, ao lado das abas, mostra a tela inicial (arquivos abertos recentemente e por onde começar) sem fechar nenhum arquivo; clique numa aba, no + de novo ou aperte Esc para voltar. O botão logo depois do nome do programa fecha as outras abas e deixa só a que está na tela. No programa instalado, a setinha na barra de título do Windows faz a barra preta do editor virar a barra de título.",
  "<b>Editor vindo para a frente:</b> em <b>Configurações</b> › PDFs abertos pelo Windows, a opção <b>Em abas, e o editor vem para a frente</b> faz a janela do editor aparecer na sua frente, mesmo minimizada, com a planta nova na aba ativa. Com essa opção ligada e o editor <b>fechado</b>, abra um PDF de cada vez: vários de uma vez só chegam todos com o editor já aberto (se faltar algum, mande abrir de novo).",
  "<b>Fechar as outras abas:</b> o botão à esquerda das abas (duas janelas com um X, como o \"Fechar vistas inativas\" do Revit) fecha todas as abas menos a que está na tela. Se alguma tiver alteração não salva, ele pergunta antes.",
  "<b>Separar uma aba numa janela:</b> arraste a aba para baixo, para fora da barra de abas, e solte (ou clique nela com o botão direito › <b>Abrir em outra janela</b>). O PDF vai com as alterações ainda não salvas; o histórico de desfazer fica para trás. Bom para pôr duas plantas lado a lado: arraste cada janela para um lado da tela (ou use <kbd>Win</kbd>+<kbd>←</kbd> e <kbd>Win</kbd>+<kbd>→</kbd>).",
  "Em <b>Configurações</b> (engrenagem na barra de cima) dá para escolher se os PDFs abertos pelo Windows vão sempre para abas (com ou sem o editor vir para a frente), só quando chegam juntos (e com quanto tempo de diferença) ou sempre para janela nova; o texto acrescentado ao nome ao salvar; o zoom ao abrir; o tema; e outros. Fica guardado neste computador.",
  "Clique numa aba para trocar de arquivo; cada uma guarda o seu zoom, a página e o desfazer. O <b>×</b> (ou o botão do meio do mouse) fecha a aba; o botão direito dá a opção de fechar as outras.",
  "<b>Salvar como…</b> cria uma cópia com <b>_editado</b> no nome. Depois disso, <kbd>Ctrl</kbd>+<kbd>S</kbd> grava de novo na mesma cópia.",
  "Na seta ao lado de Salvar dá para <b>salvar por cima do original</b> e escolher se textos e marcações ficam editáveis.",
  "<b>Arquivos .zip:</b> abrir pelo botão Abrir (ou arrastar para a janela) um .zip abre cada PDF de dentro numa aba. O editor não se cadastra no Windows para abrir .zip: o duplo clique num .zip continua com o Windows. Em <b>Salvar em .zip</b>, na seta ao lado de Salvar, o editor pergunta se vai só o arquivo da aba atual ou todas as abas; o PDF que foi alterado leva <b>_editado</b> no nome dentro do zip.",
  "Os arquivos são abertos e alterados neste computador. Nada é enviado para a internet.",
  ...(BRAND.iconTool ? [BRAND.iconTool.keep ?   "Com o editor instalado e definido como padrão para PDF, os arquivos podem aparecer com uma folha em branco no Windows. Para mostrar o ícone da " + BRAND.short + ", <a href=\"ferramentas/" + BRAND.iconTool.bat + "\" download>baixe este ajuste</a> e abra-o com dois cliques. Não precisa de administrador. O ajuste fica ligado: quando o Edge ou o Chrome atualiza o programa e tira o ícone, ele volta sozinho em até 10 minutos (ou ao entrar no Windows). Para voltar na hora, ligue em <b>Configurações › Outros</b> a opção “Manter o ícone da " + BRAND.short + " nos PDFs ao atualizar”: o clique em Atualizar já chama o ajuste." :   "Com o editor instalado e definido como padrão para PDF, os arquivos podem aparecer com uma folha em branco no Windows. Para mostrar o ícone da " + BRAND.short + ", <a href=\"ferramentas/" + BRAND.iconTool.bat + "\" download>baixe este ajuste</a> e abra-o com dois cliques. Não precisa de administrador."] : []),
];
HELP_MORE.copiar = [
  "Com <b>Selecionar</b>, arraste sobre o texto da folha e aperte <kbd>Ctrl</kbd>+<kbd>C</kbd> (ou o botão <b>Copiar</b> que aparece). Duplo clique pega uma palavra.",
  "A ferramenta <b>Copiar</b> (<kbd>X</kbd>) também tem o modo <b>Retângulo</b>: arraste uma caixa em volta de uma área da planta ou de uma tabela. Cada linha da folha vira uma linha e as colunas vão separadas, prontas para colar no Excel.",
  "O botão direito na folha tem <b>Copiar todo o texto desta folha</b>. PDF escaneado (só imagem) não tem texto para copiar.",
];
HELP_MORE.apagar = [
  "Em <b>Apagar</b>, clique nas palavras ou arraste uma área; depois, <b>Apagar definitivamente</b>. O conteúdo sai do arquivo: não dá para recuperar copiando ou tirando um retângulo de cima.",
  "Na <b>Busca</b>, <b>Marcar tudo para apagar</b> pega todas as ocorrências de uma vez (um nome, um CPF, um valor).",
];
HELP_MORE.trocar = [
  "Em <b>Substituir</b>, clique na palavra e digite. A letra, o tamanho e a cor do lugar são copiados.",
  "Para a mesma troca em todas as folhas, use a <b>Busca</b> e <b>Substituir todos</b>.",
];
HELP_MORE.revisar = [
  "<b>Texto</b> e <b>Nota</b>: clique e digite. <b>Desenhar</b>: segure e desenhe à mão livre (<kbd>Shift</kbd> faz linha reta). Pincéis: caneta, pincel (engrossa com a força da caneta ou a velocidade), marcador, esboço, tracejado, pontilhado, traço e ponto e <b>Some sozinho</b> (aponta e desaparece, não fica no PDF). Dá para pôr <b>ponta de seta</b> e <b>nome no traço</b> (ex.: — AF 25 mm —); 16 cores e outra à escolha. Botão direito em cima de um traço apaga. <b>Nuvem</b>, <b>Seta</b>, <b>Retângulo</b> e <b>Marca-texto</b>: arraste.",
  "Com <b>Selecionar</b>, mova, mude o tamanho pelos quadradinhos, troque a cor ou exclua. Duplo clique edita um texto.",
  "Ao salvar, o que foi inserido passa a fazer parte da folha.",
  "Na <b>Nuvem</b>, marque “Numerar a nuvem” para pôr o triângulo com o número da revisão; depois, <b>Inserir tabela de revisões</b> monta a tabela com data e descrição.",
  "<b>Camadas</b> (na barra de baixo): cada marcação fica numa camada (Geral, Hidráulica, Elétrica…). Esconda uma camada para ver só o que interessa. Ao salvar com camadas escondidas, o editor pergunta se elas ficam de fora, o que é bom para mandar ao cliente só uma parte. O botão direito numa marcação troca a camada.",
];
HELP_MORE.carimbos = [
  "<b>Girar</b> carimbos, marcas, equipamentos e imagens: em <b>Carimbos</b>, “Girar ao colocar” (↺ ↻, 90° de cada vez; clique no ângulo para digitar, por exemplo 45) vale para as próximas peças, e <kbd>R</kbd> / <kbd>Shift</kbd>+<kbd>R</kbd> giram enquanto escolhe o lugar. Depois de colocado: com <b>Selecionar</b>, arraste a <b>bolinha acima</b> da peça (com <kbd>Shift</kbd>, de 15 em 15°; perto de 0°, 90°, 180° e 270° ela encaixa), ou use ↺ ↻ e o ângulo na barra que aparece, ou <kbd>R</kbd>. Girar não perde qualidade, e dá para voltar a 0° quando quiser.",
  "<b>Carimbos</b> guarda assinaturas (PNG ou JPG; o fundo branco pode sair sozinho) e carimbos de texto com nome e data.",
  "Em <b>Carimbos</b>, o carimbo escolhido <b>continua escolhido</b>: clique na folha quantas vezes quiser, mesmo depois de desfazer (Ctrl+Z). Esc para parar; para mover um já colocado, use Selecionar. O número no canto de cada carimbo, marca ou equipamento mostra quantos já estão no PDF, e a lista <b>Já colocados neste PDF</b> mostra a contagem com as folhas (o botão Copiar contagem leva para o Excel).",
  "Em <b>Carimbos</b>, no alto, ficam as <b>marcas</b> (certo, seta, errado, estrela, coração e dúvida): escolha uma e clique na folha quantas vezes quiser; ela continua escolhida. Cada uma vem na sua cor, ou todas na cor que você escolher. O <b>Tamanho</b> (− e +, em mm de altura na folha) vale para as próximas que você colocar; os carimbos de texto têm o seu próprio Tamanho. O que já está na folha muda pelos quadradinhos dos cantos. Os equipamentos têm um filtro por área (Elétrica, Hidráulica, Climatização, Gás, Piscina, Sauna).",
  "Em <b>Carimbos</b>, os <b>equipamentos</b> (bomba, filtro, boiler, pressurizador, quadro…) entram no tamanho real, na escala da folha, com a identificação numerada sozinha (B-01, B-02…).",
];
HELP_MORE.medir = [
  "<b>Offset</b> (como no AutoCAD e no Revit): escreva a distância no campo (ex.: 0,60) ou use um dos botões prontos. Passe o mouse perto de uma linha — da planta ou desenhada aqui — e a cópia paralela aparece; clique do lado em que ela deve sair. Dá para repetir e fazer offset do offset. <b>Arco</b>: usa a mesma distância como raio. Clique no centro (encaixa nas pontas das linhas), depois onde começa, gire o mouse no sentido que quiser e clique onde termina. Bom para abertura de porta, alcance de mangueira ou raio de giro. As linhas saem tracejadas, em rosa, na camada “Construção”. <kbd>Esc</kbd> cancela o arco; <b>Voltar</b> e <b>Limpar tudo</b> do painel valem para elas.",
  "<b>Medir</b> (tecla M) tem cinco modos. <b>Ler áreas</b>: clique em cada ambiente e o editor acha a área escrita (ex.: 40,57 m²), o nome e o pé-direito. <b>Área</b>: clique nos cantos; dá a área e o perímetro, e o <b>recorte</b> desconta pilar ou vazio. Com pé-direito, sai o volume. <b>Distância</b>: dois cliques, como uma régua. <b>Trajeto</b>: clique ao longo do tubo, eletroduto ou cabo; soma os trechos por sistema (água fria, quente, esgoto, pluvial, gás, elétrica, piscina), com acréscimo em %. Se quiser, a linha é desenhada na folha, na cor do sistema e com o comprimento escrito, e dá para inserir a legenda. <b>Contar</b>: clique em cada ponto de água, ralo ou tomada (dá para criar outros itens), ou conte quantas vezes um texto como “TUG” aparece nas folhas. <b>Tirar marcas</b>: botão direito em cima de uma marca tira essa; botão direito fora das marcas tira a última do item escolhido; Shift + arrastar um retângulo tira todas as marcas do item dentro dele (o aviso tem “Pôr de volta”). <b>Achar iguais</b>: arraste um retângulo em volta de um símbolo de exemplo e o editor acha os desenhos iguais na folha aberta, também em pé, de cabeça para baixo e espelhados. Em plantas com alas inclinadas, marque <b>Também desenhos girados em outro ângulo</b> e escreva o ângulo (ex.: 45); o editor já sugere o ângulo das paredes da folha. Um desenho encostado no outro (tomada dupla, uma sobre a outra) conta separado. A cor também conta: um símbolo vermelho não é achado numa grelha cinza. O editor diferencia tomada baixa, média e alta (vazia, meio cheia, cheia) e com ou sem círculo em volta. Símbolos de desenho igual que mudam só pelo texto ao lado (ex.: 20A) se separam em <b>Texto junto do símbolo</b>: “Só com” ou “Só sem” o texto. Confira (clique num quadro para tirar) e confirme. Funciona em plantas exportadas do CAD, não em plantas escaneadas. Enquanto procura, o botão <b>Interromper</b> (ou <kbd>Esc</kbd>) para a procura a qualquer momento. Se a procura passar de 1 minuto, ele pergunta se continua ou interrompe (dá para marcar “Não perguntar de novo nesta procura”). Interrompendo, você confere e conta os que já foram achados.",
  "A escala é lida da folha (“ESC.: 1/50”), escolhida na lista ou calibrada clicando numa cota conhecida. <kbd>Shift</kbd> deixa o trecho reto. Na Área e no Trajeto, o <b>botão direito</b> do mouse termina o traço (o mesmo que duplo clique ou <kbd>Enter</kbd>). Ao calibrar ou trocar a escala, tudo é refeito: as medidas da lista, o comprimento escrito nos trajetos, a legenda, o quadro e os equipamentos colocados em escala (o que você editou ou redimensionou à mão fica como está). Calibrando numa folha que tem a escala escrita, as outras folhas recebem a mesma correção, proporcional à escala de cada uma.",
  "O resultado sai em <b>Copiar</b> (cola no Excel), <b>Excel</b> (.xlsx), <b>Relatório PDF</b> no padrão " + BRAND.short + ", com as folhas marcadas (na janela de impressão, escolha “Salvar como PDF”), ou <b>Inserir na folha</b>.",
  "<b>Lupa</b> (tecla <kbd>Z</kbd> ou o botão ao lado do zoom): mostra a folha 4× maior em volta do mouse, para conferir uma cota sem mudar o zoom.",
];
HELP_MORE.contar = [
  "<b>Medir</b> (tecla M) tem cinco modos. <b>Ler áreas</b>: clique em cada ambiente e o editor acha a área escrita (ex.: 40,57 m²), o nome e o pé-direito. <b>Área</b>: clique nos cantos; dá a área e o perímetro, e o <b>recorte</b> desconta pilar ou vazio. Com pé-direito, sai o volume. <b>Distância</b>: dois cliques, como uma régua. <b>Trajeto</b>: clique ao longo do tubo, eletroduto ou cabo; soma os trechos por sistema (água fria, quente, esgoto, pluvial, gás, elétrica, piscina), com acréscimo em %. Se quiser, a linha é desenhada na folha, na cor do sistema e com o comprimento escrito, e dá para inserir a legenda. <b>Contar</b>: clique em cada ponto de água, ralo ou tomada (dá para criar outros itens), ou conte quantas vezes um texto como “TUG” aparece nas folhas. <b>Tirar marcas</b>: botão direito em cima de uma marca tira essa; botão direito fora das marcas tira a última do item escolhido; Shift + arrastar um retângulo tira todas as marcas do item dentro dele (o aviso tem “Pôr de volta”). <b>Achar iguais</b>: arraste um retângulo em volta de um símbolo de exemplo e o editor acha os desenhos iguais na folha aberta, também em pé, de cabeça para baixo e espelhados. Em plantas com alas inclinadas, marque <b>Também desenhos girados em outro ângulo</b> e escreva o ângulo (ex.: 45); o editor já sugere o ângulo das paredes da folha. Um desenho encostado no outro (tomada dupla, uma sobre a outra) conta separado. A cor também conta: um símbolo vermelho não é achado numa grelha cinza. O editor diferencia tomada baixa, média e alta (vazia, meio cheia, cheia) e com ou sem círculo em volta. Símbolos de desenho igual que mudam só pelo texto ao lado (ex.: 20A) se separam em <b>Texto junto do símbolo</b>: “Só com” ou “Só sem” o texto. Confira (clique num quadro para tirar) e confirme. Funciona em plantas exportadas do CAD, não em plantas escaneadas. Enquanto procura, o botão <b>Interromper</b> (ou <kbd>Esc</kbd>) para a procura a qualquer momento. Se a procura passar de 1 minuto, ele pergunta se continua ou interrompe (dá para marcar “Não perguntar de novo nesta procura”). Interrompendo, você confere e conta os que já foram achados.",
];
HELP_MORE.iguais = [
  "<b>Medir</b> (tecla M) tem cinco modos. <b>Ler áreas</b>: clique em cada ambiente e o editor acha a área escrita (ex.: 40,57 m²), o nome e o pé-direito. <b>Área</b>: clique nos cantos; dá a área e o perímetro, e o <b>recorte</b> desconta pilar ou vazio. Com pé-direito, sai o volume. <b>Distância</b>: dois cliques, como uma régua. <b>Trajeto</b>: clique ao longo do tubo, eletroduto ou cabo; soma os trechos por sistema (água fria, quente, esgoto, pluvial, gás, elétrica, piscina), com acréscimo em %. Se quiser, a linha é desenhada na folha, na cor do sistema e com o comprimento escrito, e dá para inserir a legenda. <b>Contar</b>: clique em cada ponto de água, ralo ou tomada (dá para criar outros itens), ou conte quantas vezes um texto como “TUG” aparece nas folhas. <b>Tirar marcas</b>: botão direito em cima de uma marca tira essa; botão direito fora das marcas tira a última do item escolhido; Shift + arrastar um retângulo tira todas as marcas do item dentro dele (o aviso tem “Pôr de volta”). <b>Achar iguais</b>: arraste um retângulo em volta de um símbolo de exemplo e o editor acha os desenhos iguais na folha aberta, também em pé, de cabeça para baixo e espelhados. Em plantas com alas inclinadas, marque <b>Também desenhos girados em outro ângulo</b> e escreva o ângulo (ex.: 45); o editor já sugere o ângulo das paredes da folha. Um desenho encostado no outro (tomada dupla, uma sobre a outra) conta separado. A cor também conta: um símbolo vermelho não é achado numa grelha cinza. O editor diferencia tomada baixa, média e alta (vazia, meio cheia, cheia) e com ou sem círculo em volta. Símbolos de desenho igual que mudam só pelo texto ao lado (ex.: 20A) se separam em <b>Texto junto do símbolo</b>: “Só com” ou “Só sem” o texto. Confira (clique num quadro para tirar) e confirme. Funciona em plantas exportadas do CAD, não em plantas escaneadas. Enquanto procura, o botão <b>Interromper</b> (ou <kbd>Esc</kbd>) para a procura a qualquer momento. Se a procura passar de 1 minuto, ele pergunta se continua ou interrompe (dá para marcar “Não perguntar de novo nesta procura”). Interrompendo, você confere e conta os que já foram achados.",
];
HELP_MORE.calc = [
  "A <b>calculadora</b> (botão ao lado das Configurações) é a mesma do ERP: básica ou científica, algébrica ou RPN (como a HP 12C), com memória e histórico. No computador ela abre numa janela própria, que pode ir para outra tela. Funciona pelo teclado. <b>Inserir no campo</b> põe o resultado no último campo do editor em que você clicou (ex.: Tamanho, pé-direito). Esc fecha.",
];
HELP_MORE.comparar = [
  "<b>Comparar</b>: abra as duas versões da planta (em abas) e o editor gera um PDF novo, em vermelho o que saiu, em verde o que entrou e em cinza o que ficou igual. Se uma versão veio deslocada, ele alinha sozinho. Quando o automático não acerta (folha exportada em outra escala, carimbo diferente, desenho girado), use <b>Alinhar à mão e comparar</b>: a nova aparece em verde e a antiga em vermelho, uma sobre a outra; arraste a vermelha (ou use as setas, com <kbd>Shift</kbd> para passos maiores) até as linhas baterem e ficarem escuras. Com <b>Marcar pontos</b>, clique num canto na verde e no mesmo canto na vermelha, duas vezes, e o editor acerta posição, escala e giro sozinho. Roda do mouse dá zoom; botão do meio ou <kbd>Espaço</kbd> + arrastar anda pela folha.",
  "No <b>Comparar</b>, cada versão tem o campo <b>Escala</b>: ele já vem com a escala escrita na folha (“ESC.: 1/50”), e dá para escolher outra. Com escalas diferentes (1:50 e 1:100), a antiga é aumentada ou diminuída para o tamanho da nova e encaixada sozinha. Em <b>Alinhar à mão</b>, além de arrastar, dá para mudar o <b>Tamanho</b> da antiga: botões − e +, teclas <kbd>+</kbd> e <kbd>−</kbd> (<kbd>Shift</kbd>: passo maior) ou <kbd>Alt</kbd>+roda do mouse, no ponto do mouse.",
];
HELP_MORE.folhas = [
  "<b>Espaço</b> abre um espaço na altura clicada ou remove a faixa arrastada; o que está abaixo acompanha.",
  "<b>Páginas</b> gira, exclui, duplica, muda a ordem (arraste as miniaturas), junta outro PDF e extrai folhas.",
  "A0 e A1 abrem leves: só a parte visível é desenhada em detalhe. Aproxime com <kbd>Ctrl</kbd> + rodinha até 6400%.",
];
// a versão para amigos e parceiros não tem a Água quente
if (BRAND.agua === false) { const k = HELP_TOPICS.findIndex((t) => t.id === "aguaquente"); if (k >= 0) HELP_TOPICS.splice(k, 1); }
HELP_MORE.aguaquente = [
  "<b>Equipamentos:</b> aquecedor a gás no formato Rinnai, em tamanho real (normal 35 × 17 cm ou grande 40/43 L, 47 × 27,6 cm), boiler vertical e horizontal com as medidas da linha Solis (200, 300, 400, 500, 600, 800 e 1000 L) e bomba de circulação; pontos de uso: ducha, lavatório, pia e banheira. Escolha o modelo ou o volume no painel antes de clicar. Logo depois de colocar, aparecem os botões <b>↺ ↻</b> em cima do equipamento para girar 90° (o número no meio deixa digitar o ângulo); <kbd>R</kbd> e <kbd>Shift</kbd>+<kbd>R</kbd> também giram, e o próximo vem no mesmo giro. Um ponto de uso liga no tubo quando fica em cima da ponta (ou do meio) do tubo de ida; a bomba fica em cima do tubo de retorno.",
  "<b>Tubos:</b> ida (vermelho) e retorno (laranja tracejado), em CPVC (15, 22, 28, 35, 42 e 54) ou PPR PN 20 / PN 25 (20, 25, 32, 40, 50 e 63). Cada trecho guarda a sua bitola: mude a bitola no painel antes do próximo clique e o trecho seguinte começa ali (ex.: 28 até o lavatório e 22 até a ducha). Os cliques encaixam no boiler, nos pontos de uso, nas pontas e no meio dos tubos (um ramal começa em T). Digite o comprimento e <kbd>Enter</kbd> para dar a medida; <kbd>Shift</kbd> trava em 0°/45°/90°.",
  "<b>Escala:</b> é uma só para o PDF, a mesma do Medir: lida da folha (“ESC.: 1/50”), escolhida ou calibrada; se não achar escala, o painel avisa. Para conferir, use <b>Calibrar com uma medida</b>: clique no começo e no fim de uma cota (ou de uma porta) e digite o comprimento real. Calibrando aqui ou no Medir, tudo acompanha: os comprimentos e os tempos, o aquecedor e os boilers (que ficam em tamanho real) e as medidas do Medir. A calibração fica guardada no circuito e volta ao reabrir o PDF.",
  "<b>Editar:</b> clique num tubo para trocar ida/retorno, material, bitola e isolamento; clique num equipamento para mudar os dados. Arraste um equipamento ou o canto de um tubo: os tubos ligados acompanham. <kbd>Delete</kbd> exclui.",
  "<b>Dados e resultado:</b> andares acima do apartamento (3 mca por andar, sem pressurização), pressão com pressurizador, a pressão em que valem as vazões dos pontos de uso, a temperatura ambiente, a de “quente” e há quanto tempo o tubo está parado. O quadro mostra a espera em cada ponto de uso sem e com circulação e sem e com pressurização, a vazão, a velocidade da água em cada bitola, a água fria jogada fora por banho e quantos minutos de banho o boiler cheio dá.",
  "<b>Como é calculado:</b> a vazão de cada ponto cresce com a raiz da pressão que sobra depois da perda de carga nos tubos (Fair-Whipple-Hsiao, mais 30% das conexões). A água do tubo é dividida em fatias: parada, ela esfria trocando calor com a parede do tubo e com o ar (CPVC 0,14 W/m·K, PPR 0,24 W/m·K, isolamento de 10 mm); com o chuveiro aberto, a água quente empurra a fria e esquenta a parede no caminho. Com circulação, a bomba mantém o anel (do boiler até onde o retorno sai) quente, e só o trecho depois dele espera. Aquecedor de passagem sem boiler soma o tempo de acender.",
  "<b>Para a circulação funcionar:</b> o tubo de <b>retorno</b> (Tubos › Retorno) sai da ducha (ou do último ponto de uso) e termina em cima do boiler ou do aquecedor, e a <b>bomba de circulação</b> fica em cima dele. Enquanto faltar algo, o quadro de tempos e o botão Com circulação dizem o quê.",
  "<b>Apresentar ao cliente</b> abre a planta em tela cheia: os tubos têm a cor da temperatura (azul fria, roxo morna, vermelho quente), a barra <b>Tubo parado há</b> e o botão <b>Ver esfriando</b> mostram o tubo esfriando, e <b>Abrir o chuveiro</b> mostra a água andando, com o cronômetro, a temperatura na ducha e a água fria jogada fora. Troque entre sem e com circulação e com e sem pressurização. <kbd>Espaço</kbd> abre ou pausa; <kbd>Esc</kbd> sai. A apresentação não muda o PDF.",
  "Tudo fica no PDF (camada <b>Água quente</b>), com as etiquetas de bitola e comprimento. Para continuar mexendo ou apresentar de novo depois de salvar, salve com <b>Manter textos e marcações editáveis</b> (em Salvar como…); sem essa opção o desenho fica gravado na folha, mas os dados da simulação não voltam.",
];
HELP_MORE.croqui = [
  "<b>Parede:</b> clique ponto a ponto. Para dar a medida, digite o comprimento (ex.: 4,20) e <kbd>Enter</kbd>. <kbd>Shift</kbd> trava em 0°, 45° e 90°. Termine com <kbd>Enter</kbd>, duplo clique ou <kbd>Esc</kbd>; clicar no primeiro ponto fecha o contorno. <kbd>Backspace</kbd> ou botão direito volta um ponto. Espessuras prontas (0,10 a 0,25 m) ou qualquer outra; a parede pode ir pelo eixo ou por uma das faces. As paredes que se encontram se juntam sozinhas (L, T e cruz).",
  "Os cliques puxam para as pontas e cantos do croqui e para as linhas do desenho do PDF (dá para desligar em “Encaixar nas linhas da planta”).",
  "<b>Porta</b> (de abrir, dupla, de correr ou só o vão) e <b>Janela</b>: escolha a largura, passe sobre uma parede e clique. A porta abre para o lado do mouse; <kbd>F</kbd> troca a dobradiça.",
  "<b>Cota</b> simples ou em cadeia: clique os pontos e leve o mouse para afastar. Quase reta vira horizontal ou vertical. <b>Nível</b>: escreva (+0,15) e clique. <b>Ambiente</b>: clique os cantos; o nome e a área em m² entram no meio.",
  "<b>Móveis e louças</b> no tamanho real (vaso, pia, cama, sofá, mesa, carro…). <kbd>R</kbd> gira 90°.",
  "<b>Editar:</b> clique num item para escolher. Arraste a parede para o lado e as vizinhas acompanham; arraste a ponta para esticar. No painel, mude espessura, comprimento, largura de porta, nome do ambiente, medidas do móvel. <kbd>Delete</kbd> exclui. Tudo volta com <kbd>Ctrl</kbd>+<kbd>Z</kbd>.",
  "<b>Aparência:</b> paredes com hachura, cheias ou vazias, na cor escolhida; “Cobrir o que está embaixo” põe fundo branco nas paredes, por cima da planta.",
  "<b>Exportar o croqui em DXF</b> abre no AutoCAD, em metros, com camadas (paredes, hachura, esquadrias, cotas, níveis, ambientes, mobiliário). Cada folha tem o seu croqui, na camada Croqui.",
];
