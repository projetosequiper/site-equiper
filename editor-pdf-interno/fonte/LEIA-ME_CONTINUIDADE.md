# Editor de PDF · Equiper — documento de continuidade

**Versões em uso (24/12/2026, 14:40): as cinco na 3.50 (idiomas: o programa inteiro traduzido, incluindo a ajuda, as notas de versão, o que é gravado no PDF e os nomes de arquivo; publicada a pedido — "publicar", 14:33). A 3.49 (primeira etapa dos idiomas) tinha ido ao ar às 12:15.**

**Nada pronto à espera de publicação.** Publicar só quando o usuário pedir, na própria mensagem.
- **Equiper, uso interno: 3.44 no ar (publicada em 23/12/2026; a 3.43, de 22/12, levou junto a 3.41 e a 3.42, que não chegaram a ser publicadas sozinhas) — chama-se Equiper Studio Pro** em `https://www.equiper.com.br/editor-pdf-interno/` (build `equiper`, pasta `dist/`). Tem tudo, inclusive a Água quente. É a que a equipe da Equiper instala.
- **Equiper para amigos e parceiros:** build `amigos` (pasta `dist-amigos/`), sem a Água quente e sem "uso interno". Publicada em 20/12/2026 em `https://www.equiper.com.br/editor-pdf/`, o endereço que já tinha sido passado a outras pessoas (antes a equipe instalou a interna no endereço novo). Ao publicar, copie `dist-amigos/` por cima de `editor-pdf/` mantendo `ferramentas/`, `Ferramentas/` e `fonte/`.
- **Braziline, Laer, ZD e a de amigos e parceiros (Equiper Studio): 3.44** (publicadas em 23/12/2026; antes estavam na 3.39, de 21/12/2026). Da 3.30 à 3.36 saiu só na Equiper. A 3.37 foi feita para todas (pedido de 21/12: a escala única "para todas as versões, internas, Laer, Braziline etc., mas cuidado que a interna continuará com mais ferramentas que as demais"): elas ficam **sem a Água quente** (`agua: false` em `brands.mjs`), que é só da interna da Equiper.
Para confirmar qual versão está no ar: `…/editor-pdf-interno/version.json` ou `…/editor-pdf/version.json`, ou o botão de versão na barra do programa.

Este documento tem tudo para outra pessoa, ou outro Claude, continuar o Editor de PDF da Equiper de onde ele parou: o que o programa faz, como é publicado, como montar e testar, o mapa do código, as decisões já tomadas e o jeito como a equipe gosta de receber as entregas.

---

## 0. Para o Claude que vai continuar (comece aqui)

O editor foi feito ao longo de muitas conversas em outra conta do Claude. **Você não tem essas conversas nem a memória daquela conta**: o que importa está neste documento.

**Onde estão os arquivos** (use o que a pessoa tiver à mão):
- **No repositório do site:** `projetosequiper/site-equiper`, pasta `editor-pdf/fonte/`. Tem o código (`src/`, `static/`, `build.mjs`, `package.json`), os testes (`test/`, `testes-tela/`, `testes-instalado/`) e este arquivo. A pasta `editor-pdf/` em si é a versão publicada.
- **No computador da pessoa:** `EditorPDF_Equiper_projeto.zip`, o mesmo conteúdo, mais a cópia da versão publicada (`publicado/editor-pdf/`) e as imagens-fonte do ícone (`icone/`).

**Primeiros passos:**
1. Leia este arquivo inteiro, sobretudo as seções 2 (entregas) e 6 (decisões).
2. `npm install && npm test && npm run build`. O resultado deve ser 216 testes do motor passando (eram 187 na 3.29; 205 com o girar carimbos) e mais 47 da água quente (`test/aqua.test.mjs`), e a pasta `dist/` montada.
3. Antes de mexer em abrir, salvar, janelas ou atualização, rode os testes de `testes-instalado/` (seção 4).
4. Ao entregar, siga a seção 2 à risca.

---

## 1. O que é e o que faz

Programa **para uso interno da Equiper Engenharia**. É um editor de PDF que roda no Edge ou no Chrome e é instalado como programa no Windows (PWA): tem janela própria, aparece no menu Iniciar, funciona sem internet e abre PDFs por duplo clique ou "Abrir com". Os PDFs são abertos e alterados no próprio computador: **nada é enviado para a internet**. Quem usa são engenheiros e desenhistas de projetos de instalações (hidráulica, esgoto, gás, elétrica, piscina, sauna, SPDA), quase sempre com plantas em PDF.

**Edição**
- **Apagar** palavras ou áreas de verdade: o conteúdo sai do arquivo, não fica só coberto. Tarja preta opcional.
- **Substituir texto** clicando na palavra (copia a letra, o tamanho e a cor) e **buscar e substituir todos**.
- **Copiar texto** (tecla X ou arrastando com Selecionar): segue o texto ou pega uma área em retângulo, com as colunas separadas por tabulação para colar no Excel. O botão direito tem "Copiar todo o texto desta folha".
- **Inserir:** texto, nota, desenho à mão livre, nuvem de revisão (pode ser numerada, com tabela de revisões), seta, retângulo e marca-texto.
- **Carimbos, assinaturas e imagens** numa biblioteca guardada no computador; tira o fundo branco da assinatura.
- **Equipamentos em escala** (nos Carimbos): bomba, bomba submersa, pressurizador, filtro, boiler, aquecedor a gás, coletor solar, reservatório, quadro elétrico, quadro de comando, gerador de vapor e registro, numerados sozinhos (B-01, B-02…).
- **Linhas em branco:** inserir espaço ou remover uma faixa, com o resto da folha acompanhando.
- **Páginas:** girar, excluir, duplicar, reordenar arrastando as miniaturas, juntar e extrair.
- **Água quente e circulação** (ferramenta `agua`, tecla U): boiler/aquecedor, bomba, pontos de uso e tubos de ida e retorno em CPVC ou PPR com a bitola de cada trecho; calcula quanto a água quente demora em cada ponto (sem e com circulação, sem e com pressurização) e tem uma apresentação em tela cheia para o cliente, com a água andando e esfriando no tubo.
- **Camadas** das marcações (Geral, Hidráulica, Esgoto e pluvial, Gás, Elétrica, Piscina, Sauna, Revisões, e outras criadas pela pessoa): esconder e mostrar, e salvar sem as camadas escondidas.

**Planta**
- **Medir** (tecla M), com cinco modos:
  - **Ler áreas:** lê as áreas escritas nos ambientes ("40,57 m²"), o nome e o pé-direito.
  - **Área:** perímetro, recorte (desconta) e volume.
  - **Distância:** funciona como régua.
  - **Trajeto:** por sistema, com acréscimo em %, e opcionalmente desenhado na folha com o comprimento e a legenda.
  - **Contar:** símbolos clicados, quantas vezes um texto como "TUG" aparece, e **Achar iguais** (retângulo em volta de um símbolo de exemplo acha os desenhos iguais na folha aberta, girados e espelhados também).
- **Escala do Medir:** lida da folha ("ESC.: 1/50"), escolhida na lista ou calibrada numa cota. Calibrar ou trocar a escala reajusta tudo: a lista, os textos na folha e os equipamentos.
- **Saídas do levantamento:** Copiar, **Excel (.xlsx)**, **Relatório PDF** no padrão Equiper (pela janela de impressão) e quadro inserido na folha.
- **Comparar versões:** gera um PDF novo em que vermelho é o que saiu, verde é o que entrou e cinza é o que ficou igual. O alinhamento é automático (deslocamento) ou **à mão**: arrastar, setas, escala, giro, ou 2 pares de pontos.
- **Lupa** (tecla Z): mostra a folha 4× maior em volta do mouse.
- **Pranchas grandes** (A0/A1) ficam leves, com zoom até 6400%.

**Arquivos e janelas**
- **Vários PDFs em abas**, cada aba com o seu desfazer, zoom e posição. Arrastar uma aba para baixo, para fora da barra, abre o PDF **numa janela separada** (também pelo botão direito › "Abrir em outra janela").
- **Abrir vários pelo Windows:** os PDFs que chegam juntos entram numa janela só, em abas (seção 6).
- **.zip:** abrir um .zip abre cada PDF de dentro numa aba; **Salvar em .zip** pergunta se vai só a aba atual ou todas.
- **Recentes** na tela inicial.
- **Configurações** (engrenagem): modo de abrir os PDFs do Windows (em abas na janela aberta; **em abas com o editor vindo para a frente**, 3.26; juntar os que chegam juntos; janela nova) e o tempo da "rajada", texto acrescentado ao nome no Salvar como (`_editado`), nomes dentro do .zip, zoom ao abrir, tema, aviso de versão nova, recentes e "Manter o ícone da Equiper nos PDFs ao atualizar". Tem o botão Restaurar padrões.
- **Atualização:** confere a versão publicada, avisa e pergunta se é para atualizar; o botão de versão fica na barra.

---

## 2. Como a equipe trabalha e como entregar (importante)

- **Idioma:** português do Brasil, linguagem simples, sem jargão técnico com a pessoa. Explicar o que muda para quem usa, e não como foi programado.
- **O Claude não tem acesso de escrita ao repositório.** Quem publica é a pessoa, pelo site do GitHub.
- **Entregar só os arquivos que mudaram**, sempre dizendo o **caminho completo** de cada um no repositório (ex.: `editor-pdf/index.html`). Nunca o projeto inteiro, a não ser numa publicação do zero.
- **Formato que funcionou melhor:** um zip `editor-pdf_vX.Y_so_mudou.zip` com uma pasta `editor-pdf/` dentro, contendo só os arquivos alterados nas subpastas certas. A pessoa descompacta, abre o repositório **na raiz** (página inicial do `site-equiper`, não dentro de `editor-pdf`), clica em **Add file › Upload files**, arrasta **só a pasta `editor-pdf`** e confere que todos os nomes na lista começam com `editor-pdf/` antes do **Commit changes**.
  - **Cuidado:** um `index.html` solto na raiz do repositório substitui a página principal do site da Equiper. Sempre avisar para arrastar só a pasta.
  - **Desde a 3.22 são quatro pastas** no mesmo zip e no mesmo envio: `editor-pdf/`, `editor-pdf-brasiline/`, `editor-pdf-laer/` e `editor-pdf-zd/` (cada uma com o seu `index.html`, `version.json` e a sua cópia de `fonte/`). A pessoa arrasta as quatro de uma vez.
- **A cada versão:** aumentar `VERSION` em `build.mjs`, montar, testar e entregar `editor-pdf/index.html`, `editor-pdf/version.json` e **os arquivos de `editor-pdf/fonte/` que mudaram** (exigência da licença AGPL; seção 9). Para listar o que mudou, compare o `dist/` novo com a versão anterior publicada.
- **A cada versão, acrescentar a revisão em `src/app/88_revisoes.js`** (lista `REVS`, no começo): versão, data e o que entrou, em linguagem de quem usa, com título curto (aparece no quadro de revisões da tela inicial) e uma frase (aparece em Ajuda › Revisões). Itens só da Água quente levam `only: "agua"`; só da interna, `only: "interna"`; só das duas versões da Equiper, `only: "equiper"` — cada marca vê só o que ela tem. Depois de publicar, trocar o `d: null` da versão pela data.
- **Depois de publicar:** a pessoa clica em **Atualizar** no editor (ou no botão de versão). O site leva um ou dois minutos para atualizar.
- **Atualizar também o pacote de continuidade** (`EditorPDF_Equiper_projeto.zip`) e este documento quando algo importante mudar.
- **Testar antes de entregar** e dizer com franqueza o que **não** deu para testar (o Windows de verdade não é testável aqui; seção 8).

---

## 3. Onde está publicado

- Repositório **`projetosequiper/site-equiper`** (GitHub Pages, domínio `equiper.com.br`). O editor fica nas pastas **`editor-pdf-interno/`** (equipe da Equiper) e **`editor-pdf/`** (amigos e parceiros), além das das outras empresas; o resto do repositório é o site institucional, que não deve ser tocado.
- A página tem `noindex` (uso interno; não deve aparecer no Google).
- Conteúdo de `editor-pdf/`:
  - `index.html`: o programa inteiro, com o código embutido;
  - `version.json`;
  - `sw.js` e `manifest.json`;
  - os ícones;
  - o motor `mupdf*.js/wasm`, que só muda se trocar a versão do MuPDF;
  - `ferramentas/Icone_PDF_Equiper.bat`;
  - `fonte/`.

---

## 4. Como montar e testar

Precisa de Node.js. Na pasta do projeto (a `fonte/` do repositório, ou a raiz do pacote):

```
npm install          # baixa o motor MuPDF 1.28.1
npm test             # 152 testes do motor (apagar, substituir, objetos, camadas, páginas, salvar, A0…)
npm run build        # gera a pasta dist/ — é o conteúdo de editor-pdf/ no site
```

`VERSION` em `build.mjs` é o número que a pessoa vê; o carimbo `BUILD` (data e hora) vai para `version.json`, e é por ele que os programas instalados percebem que há versão nova.

**Ver no navegador:** sirva `dist/` por HTTP (ex.: `python3 -m http.server 8765` dentro de `dist/`). Abrir o `index.html` com dois cliques **não funciona**, porque o navegador bloqueia o motor em `file://`. Com `?teste` no endereço, o editor expõe `window.EQP` para os testes.

### Testes de tela (`testes-tela/`, Playwright)
- **Ambiente:** os scripts esperam o editor em `http://localhost:8765/` e os arquivos de teste em `EQP_TMP` (padrão `/tmp/eqp-testes/`).
- **Arquivos de teste:** copie para lá o conteúdo de `test/arquivos/` e crie o atalho `dist/__t` apontando para essa pasta.
- **Como rodar:** `node testes-tela/t2.mjs`.
- O `t13` precisa também de `PEDIDO_010980_A.pdf`, `PEDIDO_010981_B.pdf`, `PEDIDO_010982_C.pdf` e `PEDIDO_010983_D.pdf` em `EQP_TMP` (qualquer PDF pequeno com esses nomes).
- O `t10` e o `t17` regravam `dist/version.json` (rode a partir da pasta do projeto).

| Teste | O que cobre |
|---|---|
| `t2` | ferramentas de ponta a ponta |
| `t7` | desenhar |
| `t11` | abas |
| `t13` | abrir vários (arrastar e pedidos juntos) |
| `t15` | abrir e salvar .zip |
| `t16` | configurações |
| `t17` | configurações sobrevivem à atualização |
| `t18` | ler áreas, medir e calibrar |
| `t21` | copiar texto |
| `t22` | levantamento completo, Excel e relatório |
| `t23` | equipamentos, nuvem numerada, camadas, comparar e lupa |
| `t24` | calibração ajusta o que está na folha |
| `t25` | opção do ícone ao atualizar |
| `t26` | separar aba em outra janela |
| `t27` | alinhar à mão na comparação (usa `areas/planta_antiga.pdf`) |
| `t29` | 3.28: botão "+" (tela inicial sem fechar arquivos), ordem da barra, fechar as outras, regras da barra de título própria |
| `t30` | girar carimbos, marcas, equipamentos e imagens: girar ao colocar (painel e R), bolinha, ↺ ↻, digitar o ângulo, Ctrl+Z, tamanho girado, duplicar |
| `t31` | água quente: equipamentos, tubo com troca de bitola no meio, retorno com bomba, dados e quadro de tempos, editar (bitola, arrastar o boiler com os tubos), apresentação (abrir o chuveiro, com circulação, Esc) |
| `t40` | 3.40 (só interna): retorno ligado à ida em dois pontos — aviso em Dados e resultado, explicação na apresentação e, ao Esfriar com circulação, a ida e o retorno depois da primeira ligação esfriam. |
| `t41` | 3.42 (só interna): duas fontes, cada uma com a sua ducha (Dados e resultado e apresentação); aquecedor em paralelo com o boiler (circuito com bomba circulando com a ducha fechada); em série antes (água parada com a ducha fechada, andando com ela aberta) e em série depois. Usa `areas/planta_aq_a…d.pdf` (cópias de `areas/planta_texto.pdf`) na pasta de testes. |
| `t42` | 3.43 (só interna): demonstração pronta da ducha higiênica — entrada nas duas abas sem desenho; situação 1 (fria → quente: o banho cai de 38 °C e a pessoa reclama), Fechar os registros (volta), situação 2 (quente → fria: torneira de fria morna, água quente no tubo de fria), clique no registro no desenho, gatilho, boiler, pressões diferentes, Recomeçar, Esc; nada vai para o PDF. Usa `areas/planta_aq_a.pdf`. |
| `t43` | 3.44: lista de recentes — continua depois de recarregar e depois do que o botão Atualizar faz; arquivo sem permissão de leitura NÃO sai da lista; arquivo apagado sai; botão Abrir só com o ícone (com nome para leitor de tela e abrindo o seletor); ícones do manifesto com o retrato do arquivo no nome e presentes na pasta. Rodar em todas as marcas. |
| `t44` | 3.45 (só interna): Reunião — sem serviço configurado o botão só avisa; abrir a sessão (aviso do que sai do computador, painel, link); convidada no computador entra, risca (mesmo lugar e cor no apresentador), recarrega sem perder o lugar; convidado no celular aponta e risca com o dedo; apresentador amplia (convidados acompanham e recebem o detalhe), muda de folha, edita a folha (imagem refeita), vai a outra aba (pausa) e volta; Desfazer do convidado; travar o desenho; tirar convidado; Encerrar gravando (camada Reunião, um Desfazer tira tudo, serviço fica vazio); link errado; canal local com Descartar. **Sobe sozinho o servidor de teste que imita o Firebase (`test/fake-rtdb.mjs`, porta 9911).** |
| `t45` | 3.46 (todas as versões): Salvar › Salvar com senha — a janela recusa senha vazia, curta, diferente na repetição, com espaço, vírgula ou acento, e guarda o que foi digitado; Mostrar a senha; Esc não salva; a cópia sai com `_protegido` no nome e o Ctrl+S não passa a gravar nela; reaberta, pede a senha (errada não abre, certa abre as folhas); aberta com a senha e salva pelo Salvar como, sai sem senha. |
| `t46` | 3.47 (só interna): Reunião — o convidado entra em Mover (arrastar não risca), rodinha, Shift + rodinha, Ctrl + rodinha no ponto do mouse, − + e Folha inteira, Seguir o apresentador; caneta fina e grossa; linha, seta, retângulo e elipse; clique sem arrastar não cria forma; caneta que some (some de todos e do serviço, não conta); borracha só nos próprios riscos; pinça com dois dedos não risca; trava de desenho por convidado; Limpar riscos de um convidado só; sair e voltar com a mesma cor (também depois de sair da lista); gravar formas no PDF sem arredondar; Minha sala: link fixo, página do convidado esperando a sala abrir, Trocar o link. **Sobe o servidor de teste na porta 9912.** **3.50:** página do convidado no idioma do navegador (alemão) e por `?lang=` (60 verificações; o navegador dos testes abre em `pt-BR`). |
| `t47` | 3.49 (todas as versões): idiomas — bandeira do idioma em uso no botão; lista com os seis, inglês por último, abrindo para baixo; inglês na hora (tela inicial, barra, dicas, ferramentas, painel, frase com negrito, rodapé com nome de arquivo e formato); "Registro" do rodapé (Log) e do desenho (Valve); desenhar com a tela em inglês; alemão direto do inglês; volta ao português sem sobras; escolha guardada ao reabrir; janelas abertas depois no idioma escolhido. **3.50:** ajuda inteira em alemão sem texto em português, erros do motor/registro/móveis com tradução, rótulo com observação aos pedaços e frase com cor inteira (26 verificações). |
| `t48` | 3.50 (todas as versões): o que é gravado no PDF e os nomes de arquivo no idioma — sufixo `_editado` → `_edited` / `_bearbeitet` sem mexer no valor guardado; sufixo escrito pelo usuário não muda; carimbo pronto aparece e é gravado em inglês (APPROVED) e volta ao português; tabela de revisões com as colunas alinhadas; legenda; nome + número; nomes dos pontos de uso da Água quente (só na interna). 12 verificações. |
| `t39` | 3.38: texto das medidas preso à folha e proporcional à escala (confere o tamanho que de fato aparece, não só o atributo). Rodar em todas as marcas. |
| `t38` | 3.37: Salvar › Reduzir o tamanho do PDF (12 MB de fotos cabem em 10 MB no 1º degrau; limite menor desce os degraus; PDF de desenho só recompacta). Precisa de `shr/laudo12.pdf` na pasta dos testes (gerado por `mk12.mjs` com 4 fotos JPEG de 4000×3000). Rodar em todas as marcas. |
| `t27` | Comparar › alinhar à mão. **Desatualizado desde a 3.31** (o painel ganhou as listas de escala e o campo virou "Tamanho da antiga"); em 21/12 os seletores foram corrigidos, mas 2 conferências ainda falham porque o teste clica onde a planta antiga ficava antes de a tela de alinhar abrir com ela já centralizada. O Comparar não foi mexido; refazer o roteiro de cliques. |
| `t37` | 3.37: escala única — Croqui calibra/escolhe a escala do PDF, Medir e Croqui se acompanham, calibração guardada volta ao reabrir; na interna, botão direito termina o tubo. Rodar em todas as marcas (`EQP_URL`). |
| `t36` | 3.35: dividir o tubo (botão, dois cliques, canto, ponta), bitola de uma parte, Desfazer; etiqueta "água quente chegando" ao trocar de ducha com aquecedor. |
| `t35` | 3.35: simulação do banheiro (traçar o trajeto, janela, cronômetro da mudança, pessoa quente/fria, pressurização, solução Equiper, teto, registro único, medidas, guardar e desfazer). |
| `t33` | 3.33/3.34: duchas numeradas, Testar no painel e na apresentação, trocar de ducha mantém a água quente, Esfriar a água no tubo, trocar número, número livre reaproveitado. |
| `t32` | 3.32: versão interna × amigos e parceiros (barra, Sobre, ajuda, manifesto, botão e tecla da Água quente, prefixo das janelas). Rodar nas duas (`EQP_URL`). |
| `t28` | 3.26: opção "o editor vem para a frente" (troca do manifesto, tela de Configurações em 1366×768), vigia do carregamento interrompido e arquivos recuperados |
| `t3`, `t4`, `t8`, `t10`, `t14` | A0 e tema escuro, sem internet, atualização, carga (mais antigos; alguns esperam versões antigas) |

**Situação em 16/12/2026 (Chrome 158):** passam inteiros `t3`, `t4`, `t8`, `t11`, `t13`, `t14`, `t15`, `t16`, `t17`, `t18`, `t21`, `t22`, `t24`, `t25`, `t26`, `t28`. Já falhavam na 3.25 publicada, do mesmo jeito, por estarem desatualizados em relação a mudanças antigas (não são defeitos do editor): `t2` (1 item: "volta para Selecionar após carimbar", mudado na 3.17), `t7` (desenhar, refeito na 3.20), `t23` e `t27` (param num `selectOption` do Comparar, mudado na 3.16) e `t10` (espera "v2.1"). O `t16` e o `t17` esperavam o padrão antigo de abertura ("burst") e foram acertados na 3.26.

### Testes com o programa instalado (`testes-instalado/`): os mais importantes para "abrir vários" e janelas
- **Como funcionam:** instalam o editor como programa num Chromium de verdade (protocolo CDP, domínio `PWA`) e disparam aberturas de arquivo como o Windows faz, **uma chamada por arquivo, quase juntas**.
- **Ambiente:** precisam de tela (`xvfb-run -a node testes-instalado/p8.mjs`) e de `ARQ_01.pdf` … `ARQ_15.pdf` em `EQP_TMP/pwa/`. Qualquer PDF pequeno serve, copiado com esses nomes.
- **Janela minimizada (`p17`):** sem gerenciador de janelas, "minimizar" não existe na tela de teste. Instale um (`apt-get install -y openbox`) e rode `xvfb-run -a bash -c 'openbox & sleep 1; node testes-instalado/p17.mjs'`. Sem ele, o `p17` pula esses itens e avisa.
- **Rede de verdade:** o service worker confere a página na rede antes de entregar, então no site a página demora mais para começar do que em `localhost`. Para imitar, sirva `dist/` com atraso (um servidor Node de 20 linhas com `setTimeout` de 250 ms antes de responder) e aponte `ORIGIN=http://localhost:<porta>/`.

| Teste | O que cobre |
|---|---|
| `p8` | programa fechado e N arquivos de uma vez: deve dar 1 janela com N abas, nenhuma travada |
| `p9` | arquivos que chegam logo depois, devagar e mais tarde (é do modo "juntar os que chegam juntos"; desde a 3.26 o teste escolhe esse modo, que deixou de ser o padrão na 3.14) |
| `p13` | os três modos de abertura e o tempo configurável |
| `p16` | separar aba numa janela nova, dentro do programa instalado (no Chrome 158 de teste o arrasto simulado não chega à aba, já na 3.25; o teste cai para o botão direito) |
| `p18` | 3.27: a opção "o editor vem para a frente" como padrão: quem nunca mexeu passa a usá-la; quem tinha escolhido "sempre em abas" continua igual |
| `p17` | 3.26: opção "o editor vem para a frente": janela minimizada volta, sem janela extra, vários de uma vez com o editor aberto, duas janelas, ícone do programa, ligar e desligar na hora, e a medida do preço (editor fechado e vários de uma vez) |
| `p10`, `p11` | instalação no modo antigo |
| `p12`, `p15` | ainda tentam abrir .zip pelo Windows, o que deixou de existir na 2.8; ficaram obsoletos nessa parte |

**Mudanças em abrir, janelas ou atualização devem ser testadas aqui**, e não só por dedução.

---

## 5. Mapa do código

| Arquivo | O que faz |
|---|---|
| `src/engine.js` | Motor: tudo o que mexe no PDF (MuPDF). Sem tela. Testado por `test/engine.test.mjs`. |
| `src/worker.js` | Roda o motor fora da tela principal; **um motor por aba**; fila de desenho com prioridade. |
| `src/index.template.html` | Esqueleto da página (inclui o "vigia" que recarrega se a página chegar cortada). |
| `src/styles.css` | Visual (tema claro e escuro). |
| `src/app/00_util.js` | Utilidades, ícones (SVG), diálogos (`dialog()` com aviso "Role para ver mais"), menus, `Cfg` e `CFG_DEFAULTS`, `prefs`; **captura dos arquivos vindos do sistema** logo no início. |
| `src/app/10_engine.js` | Ponte com o worker (`Engine.call`, `Engine.callOn(aba, …)`); carga do motor. |
| `src/app/20_doc.js` | Documento aberto e **abas** (abrir, trocar, fechar, estado por aba, `openPdfBytes`). |
| `src/app/30_view.js` | Tela das folhas: desenho base, detalhe da região visível, zoom, rolagem, objetos. |
| `src/app/40_overlay.js` | Palavras, marcas, seleção, barra flutuante, editor de texto no lugar. |
| `src/app/50_tools.js` | Ferramentas, painel lateral (`P_`), ponteiro, Selecionar, `objAdd`, menu do botão direito. |
| `src/app/52_erase.js` · `54_replace_search.js` · `56_draw.js` · `60_space_pages.js` | Apagar, substituir/buscar, desenho e formas, espaço e páginas. |
| `src/app/55_textsel.js` | Copiar texto (ferramenta X e seleção na Selecionar). |
| `src/app/58_library.js` | Carimbos, assinaturas, imagens. |
| `src/app/59_equip_rev.js` | Equipamentos em escala (SVG → PNG) e nuvem de revisão numerada com tabela. |
| `src/app/62_thumbs.js` | Miniaturas e reordenação. |
| `src/app/64_areas.js` | Medir (levantamento): os 5 modos, escala, calibração e ajuste do que está na folha. |
| `src/app/65_survey_export.js` | Excel (.xlsx escrito à mão) e relatório para imprimir. |
| `src/app/66_layers.js` | Camadas. |
| `src/app/67_compare.js` · `67_compare_align.js` | Comparar versões e a tela de alinhar à mão. |
| `src/app/68_zip.js` | Ler e gravar .zip (sem biblioteca; usa a compactação do navegador). |
| `src/app/69_loupe.js` | Lupa. |
| `src/app/70_file.js` | Abrir (fila de aberturas), recentes, salvar, salvar em .zip, arrastar e soltar. |
| `src/app/75_windows.js` | **Várias janelas viram uma só, em abas** (seção 6). |
| `src/app/76_split.js` | Separar uma aba numa janela nova. |
| `src/app/80_pwa.js` | Instalar, detectar instalado, conferir e aplicar atualização, chamar o ajuste do ícone. |
| `src/app/90_main.js` | Início, tela inicial, tema, ajuda (texto de ajuda do programa), configurações, atalhos. |
| `static/` | `manifest.json`, `sw.js`, ícones, logo, fontes, `ferramentas/Icone_PDF_Equiper.bat`. |
| `build.mjs` | Junta tudo em `dist/` (inclusive a pasta `fonte/` com este documento e os testes). |

**Objetos do editor:** tudo o que o editor insere é uma anotação do PDF com uma marca própria (`/EQP`, JSON com `k` = tipo, mais `layer`, `name`, `eq`/`tag`/`mpp` dos equipamentos…). Ao salvar, só essas são incorporadas à folha; as anotações de outros programas não são tocadas. Desfazer e refazer usam o diário do MuPDF. As coordenadas são sempre em pontos, na folha como exibida (origem no canto de cima à esquerda).

---

## 6. Decisões já tomadas (não desfazer sem motivo)

**Identidade**
- Ajuda › Sobre diz "Programa para uso interno da Equiper Engenharia"; o rodapé diz "Equiper Engenharia · uso interno".
- O ícone do programa é a logo 3D do site, recortada. O ícone dos arquivos PDF no Windows vem de `icone/novo_src.png`.
- Cores: preto, branco e cinza, com vermelho Equiper só como destaque.

**Salvar**
- "Salvar como…" sugere o nome com `_editado` (pedido para manter assim; configurável). Depois, Ctrl+S grava na mesma cópia. "Salvar por cima do original" existe, com confirmação.
- **Salvar em .zip:** dentro do zip, o PDF alterado leva `_editado` no nome (configurável).
- **O manifesto NÃO aceita `.zip` no "Abrir com"** (só PDF). Na 2.5 aceitava, e o navegador cadastra PDF e ZIP num registro só no Windows: os .zip ganharam o ícone de PDF da Equiper e passaram a abrir no editor. Abrir .zip só pelo botão Abrir ou arrastando.
- Com camadas escondidas, salvar pergunta se elas ficam de fora do arquivo.

**Configurações**
- Ficam em `localStorage` com o prefixo `eqp.cfg.` (por computador e perfil do navegador). Atualizar o editor **não** mexe nelas. Só ficam gravadas as opções que a pessoa mudou; as outras seguem `CFG_DEFAULTS`.
- A janela tem duas colunas e precisa caber inteira em 1366×768 (na 2.9 uma opção ficava escondida embaixo e a pessoa não achava).

**Abrir vários PDFs pelo Windows: a parte mais delicada**
- O Windows chama o programa **uma vez por arquivo**. No modo antigo do manifesto (`focus-existing`), o navegador recarregava a janela a cada chamada e **descartava pedidos**; às vezes a página chegava cortada e travava em "Preparando o editor".
- **Solução em vigor:** `"launch_handler": { "client_mode": "navigate-new" }`. Cada pedido abre a sua janela, e em `75_windows.js` a primeira vira "coletora" (`navigator.locks`). As outras deixam o arquivo numa caixa de entrada (IndexedDB `eqp-pdf-inbox`), esperam a confirmação e se fecham; se a coletora não confirmar, a janela abre o arquivo ela mesma.
- **Rajada:** o tempo que a coletora fica recebendo vem de Configurações (`winQuiet()`; padrão 6 s). Um PDF aberto depois disso fica numa janela nova **de propósito**: o navegador não deixa uma janela se trazer para a frente.
- `sw.js` lê a resposta **inteira** e confere se a página termina em `</html>`.
- **Não voltar para `focus-existing` como padrão.** Desde a 3.26 ele existe como opção por computador ("o editor vem para a frente"), com o preço explicado no bloco "3.26" mais abaixo.
- **3.14** (Marcelo: "ao abrir uma segunda planta, pisca e não vai para o editor"). A janela nova entrega o arquivo à janela já aberta e se fecha (o "pisca"); a já aberta não pode se trazer para a frente. Perguntado, o Marcelo escolheu **aba na janela já aberta** (e não janela nova na frente, nem a janela nova puxar as abas). Então: padrão de `launchMode` passou a `"always"`; a planta que chega vira a aba ativa (já era); o ícone na barra de tarefas ganha um número (`navigator.setAppBadge`, em `updateChrome`), que some quando a janela ganha o foco; aviso "Chegou do Windows" quando a pessoa volta. Quem já tinha mudado a opção em Configurações fica com o que escolheu.
- **3.14 também — Carimbos** (Marcelo: "tem que ter essas opções antes dos demais desenhos" + "filtro dos ícones de elétrica, hidráulica…"). Seção **Marcas** no topo do painel (`MARKS`/`markPanelSection` em `59_equip_rev.js`): ✓ → ✕ ★ ♥ ?, cada uma com cor natural (`MK.color` = null) ou todas numa cor (pref `mkColor`; clicar na mesma cor volta às naturais). Entram como imagem na camada "Marcas", tamanho padrão `min(folha)/28` (18–60 pt), e continuam escolhidas para marcar várias seguidas. Equipamentos: filtro `P_.seg` por `layer` (pref `eqCat`, `EQUIP_CATS`) e símbolos novos: motor, gerador, transformador, medidor de energia (Elétrica) e evaporadora/condensadora (Climatização).
- **3.15** (Marcelo: as marcas saíam 4–5× menores que os carimbos; quer escolher o tamanho "como nas letras"). `P_.sizeMm` (50_tools.js): − / número / +, em mm de altura, cada clique ±25% (passo 0,5 mm, 3–200 mm). Marcas: `MK.mm` (pref `mkSize`, padrão 10 mm, fixo, não depende mais da folha). Carimbos de texto: `Lib.mm` (pref `stampSize`, padrão 10 mm = os 28 pt de antes; com nome e data a altura cresce na mesma proporção de antes, 36/28).
- **3.16 — Comparar com escalas diferentes** (Marcelo: "comparar tem que ter o campo da escala das plantas" + "ajustar o tamanho da planta também para alinhar"). `67_compare.js`: `Cmp.read` (escala lida de cada aba:folha via `Engine.callOn(id, "words", p)` + `areaScaleRead`), `Cmp.pick` (escolhida; zera ao trocar versão/folha), `cmpScale`, `cmpScaleRatio` (= antiga/nova), `cmpScaleSel` (select usado no painel e na tela de alinhar). `cmpPage`: sem alinhamento à mão e com escalas diferentes → `cmpScaleT` em volta do **centro do desenho** (`cmpInkCenter`; em volta do centro da folha jogava o desenho para fora), `cmpAlignWide` (busca na folha toda, 3 níveis: ~110, 400, 1200 px) e **refaz o warp já na posição final** (o primeiro warp corta o que sai da folha); depois `cmpAlign` fino. Folga extra na comparação (`cmpDilate` a mais na nova) porque a linha da antiga aumentada engrossa. Tela de alinhar: selects Nova/Antiga (refazem `startT`), **Tamanho** com − / + (0,5%; Shift 5%), teclas + e −, Alt+roda no ponto do mouse; o campo agora mostra o tamanho da antiga na tela (200% = aumentada 2×; antes mostrava o inverso, 50%). Corrigido também: o painel do Comparar abria com as versões em branco na primeira vez (setTool desenha o painel antes de `enter`).
- **3.17 — Carimbos e Contar** (Marcelo: "se usamos desfazer ele para de carimbar"; "carimbos iguais… contagem como de contar"; "clicar com o direito desfazer e descontar a última marca"; "retirar marcas erradas"). Causa do carimbo: `libPlace` trocava para Selecionar depois de um carimbo de texto; agora só imagem/assinatura faz isso, carimbo fica em `Lib.pick`. Motor: `countPlaced()` lê o /EQPMark de todas as folhas e agrupa por `s:texto`, `m:nome` (camada Marcas) e `e:chave`. `58_library.js`: `Lib.counts`, `libCount`/`libCountSoon` (só com a ferramenta aberta; doc:pages/struct/open), `libBadge(key)` nos quadradinhos (`.lib-n`), `libCountSection()` com Copiar contagem. `64_areas.js`: `rightclick` em Contar → `areasCountRemove` (marca mais perto até 10 px, qualquer item, empate prefere o escolhido; fora, a última do item escolhido; toast "Pôr de volta"); na revisão do Achar iguais o direito liga/desliga o quadro; Shift+arrastar → `areasCountRemoveBox`; toast do Achar iguais com "Desfazer tudo". As marcas de Contar não entram no Ctrl+Z do PDF (são do levantamento).
- **3.17.1** — 3.17 foi ao ar quebrada (SyntaxError: `;` no lugar de `,` na lista da ajuda, editado depois do teste no navegador). Regra: depois de QUALQUER mudança, montar, checar os scripts do dist/index.html com `new Function` e abrir o editor de novo antes de publicar; depois de publicar, abrir o site e ver que começa.
- **3.18 — Calculadora** (Marcelo: "pode colocar essa calculadora no editor de pdf tb", https://projetosequiper.github.io/ERP---EQUIPER/calculadora/). `src/app/77_calc.js` é GERADO por `ferramentas/calc2editor.py` a partir da página da calculadora do ERP (baixar o index.html dela e rodar `python ferramentas/calc2editor.py <calculadora.html> src/app/77_calc.js`). O script põe o CSS num `<style id="calcCss">` (com `.hidden`/`.ico` presos ao #calc), cria o `#calc`, embrulha tudo numa função (o `$`, `esc`, `ico` do ERP não mexem nos do editor), usa o `toast` do editor, copia para a janela própria (Picture-in-Picture ou pop-up) só o `#calcCss`, e para as teclas no #calc (não trocam a ferramenta). "Inserir no campo": o painel do editor refaz os campos, então `calcAlvoVivo()` acha o campo de novo pelo aria-label. Botão `#btnCalc` em `index.template.html`. Histórico separado do ERP (outro endereço, localStorage `erp-calc`). Não testado aqui: a janela própria (PiP/pop-up) — é o mesmo código do ERP.

**3.28 — Botão "+", fechar as outras abas depois do nome do programa e barra de título própria**
- **Pedido (17/12/2026, com print):** o botão de fechar as outras abas na barra de título do Windows, ao lado do nome do programa; e um "+" como primeira "aba" para chamar a tela que mostra os arquivos já abertos.
- **Barra de título:** uma página não desenha na barra de título do Windows. Explicado isso, escolheram "na barra de título mesmo". Feito com `"display_override": ["window-controls-overlay"]` nos dois manifestos: aparece uma setinha na barra de título do programa instalado; a pessoa clica **uma vez** e a barra preta do editor passa a ser a barra de título (o navegador guarda a escolha). Em `styles.css`, o bloco `@media (display-mode: window-controls-overlay)`: `#top` arrasta a janela (`app-region: drag`), botões e abas ficam `no-drag`, e a margem direita reserva o canto dos botões do Windows (`env(titlebar-area-*)`). O botão de fechar as outras foi para logo depois do nome do programa (ordem: marca, fechar as outras, Abrir, +, abas). Sem ligar a setinha, ele fica no mesmo lugar, só que abaixo da barra do Windows.
- **Conferido à mão no programa instalado** (Chrome 158, Linux, clique na setinha com `xdotool`): o modo liga, a barra arrasta, "+" e fechar as outras funcionam, a margem direita acompanha a largura dos botões. Em janela estreita (perto de 1050 px) as abas ficam espremidas, porque os botões do Windows tomam parte da barra. **No Windows e no Edge não foi testado.**
- **O manifest.json mudou** nesta versão (até aqui só o `manifest-frente.json` existia de novo): todo programa instalado passa por atualização de manifesto uma vez; pela seção 7, o ícone dos PDFs pode sumir até o ajuste recolocar (deduzido, não medido).
- **Botão "+" (`#homeBtn`, classe `tab-plus`):** parece uma aba pequena, mas é um botão e **não entra na conta** do fechar as outras (resposta deles). `homePeek()` em `20_doc.js` põe `home-peek` no `<body>`: a tela inicial aparece por cima e nenhum arquivo é fechado. Sai clicando numa aba, no "+" de novo, com Esc ou abrindo um arquivo (`tabShow` e `tabSwitch` tiram). Com ela por cima, os atalhos de teclado não chegam ao arquivo escondido (`keysInit`). Fechar as outras continua fechando todas menos a que está na tela.
- Teste novo: `t29`.

**3.26 — "Em abas, e o editor vem para a frente" (opção por computador)**
- **Pedido (16/12/2026):** com o editor minimizado, abrir um PDF pelo Windows "não abre": a aba entra na janela minimizada e ela não aparece. Queriam a janela de volta na tela, com a aba nova na frente. (É o mesmo assunto da 3.14.)
- **O que foi medido** (Chrome 158 instalado, tela de teste com gerenciador de janelas):
  - Uma página não consegue se trazer para a frente: `window.focus()`, `resizeTo` e `moveTo` não tiram a janela do minimizado; `window.restore()` e `maximize()` não existem; o modo `tabbed` do manifesto não está ligado no navegador.
  - No modo `focus-existing` do manifesto é o **navegador** que traz: com o editor aberto (mesmo minimizado) ele não abre janela nova, entrega o arquivo pelo `launchQueue` à janela usada por último e a devolve à tela. Vários de uma vez **com o editor aberto** chegam todos.
  - O preço é o da 2.x: com o editor **fechado** e vários pedidos juntos, o navegador manda os pedidos para uma janela que ainda está carregando. Com 5 arquivos: em `localhost` chegam de 0 a 5 conforme o intervalo entre os pedidos; com 250 ms de atraso de rede (mais parecido com o site), chega **1 de 5** (o último) para intervalos de 0 a 60 ms. Além de perder pedidos, o navegador pode **interromper a página**: (a) ela fica inteira na tela, mas o programa não roda e o evento `load` não vem (era o "travava em Preparando o editor" da 2.x; o vigia antigo dependia do `load`); (b) interrompida logo no começo: janela em branco, nenhum script da página roda.
  - Quando a página passa a apresentar outro manifesto com o mesmo `id`, o navegador troca o `launch_handler` do programa instalado **na hora**, sem fechar o programa (alguns segundos).
- **O que foi feito:**
  - `build.mjs` gera `manifest-frente.json`: igual ao `manifest.json`, com `focus-existing`. O HTML troca o `href` do `<link rel="manifest" id="manifestLink">` logo no começo, lendo `localStorage["<p>.cfg.launchMode"]`; `manifestSync()` (`00_util.js`) troca quando a opção muda, e pelo evento `storage` nas outras janelas. O `manifest.json` **não mudou**: quem não liga a opção não passa por atualização de manifesto.
  - `launchMode: "front"`. Em `75_windows.js`, `winQuiet()` e o `bus.on("cfg")` tratam "front" como "always": enquanto o navegador ainda não trocou o manifesto, os arquivos chegam em janelas novas e são entregues à coletora, sem perder nada.
  - `launchPump(true)` (arquivo que chegou com a janela já funcionando) chama `winArrived()` no modo front: se mesmo assim a janela não ficou à vista, número no ícone e aviso, como no "always".
  - **Vigia novo, no começo do `<head>`:** a cada 0,5 s, se `document.readyState === "complete"` e o programa não começou, ele liga uma escuta no `launchQueue`, guarda na caixa de entrada (`from: "vigia"`) os arquivos que o navegador já tinha entregue àquela página e recarrega. `winRescue()` (chamado no `boot`) abre esses arquivos e avisa: "O Windows mandou abrir PDFs enquanto o editor ainda carregava. Se faltar algum, mande abrir de novo…". O mesmo aviso aparece quando o editor instalado abre no modo front e nenhum pedido chega em 4 s (toda abertura, até pelo ícone, chama a escuta; se não chamou, os pedidos se perderam). O vigia não recarrega uma carga lenta (testado com processador 30× mais lento e rede lenta) nem conta tentativa em dobro (`acted`).
  - Configurações: quarta opção. Para continuar cabendo em 1366×768, "Outros" passou para a coluna da direita; o ícone dos PDFs ficou na esquerda, junto do que é do Windows.
- **Decisões:**
  - **3.27 (17/12/2026): virou o padrão, a pedido**, um dia depois de usarem a opção no Windows: "se a pessoa trocou, deixa o que colocou; se nunca mexeu, fica esta". Feito do jeito descrito a seguir: `CFG_DEFAULTS.launchMode = "front"` e o script do `<head>` troca o manifesto também quando não há valor guardado. Quem tinha escolhido outra opção tem o valor guardado e continua com ela; "Restaurar padrões" leva para "front". Vale para as quatro marcas. O preço (editor fechado e vários de uma vez) passou a valer para todos que nunca mexeram. Nos testes do programa instalado, `setup()` (p2) agora grava "always" antes de instalar, porque os testes antigos são desse modo; `setup(nome, null)` testa o de fábrica (`p18`).
  - **Na 3.26 era opção, desligada de fábrica.** O padrão era "always" (escolha do Marcelo na 3.14). Para virar padrão, trocar `CFG_DEFAULTS.launchMode` **e** a condição do script do `<head>`, que só troca o manifesto quando o valor guardado é "front".
  - **Não trocar o manifesto com frequência** (por exemplo, ligar o modo ao abrir o editor e desligar ao fechar): pelo que a seção 7 registra, cada atualização do programa faz o navegador refazer o cadastro no Windows, e o ícone dos PDFs some até o ajuste recolocar (isto não foi medido aqui, só deduzido). E não existe momento para trocar de volta: ao fechar a janela, a página morre antes de o navegador ler o manifesto.
  - **Sem solução pela página** (tudo tentado em 16/12/2026): trazer a janela para a frente no modo `navigate-new`; recuperar os pedidos que o navegador descarta antes de a página existir; e a janela em branco do caso (b), em que a pessoa precisa fechar a janela e abrir de novo. Ideia não feita para (b): o service worker conferir se a página deu sinal de vida e mandar recarregar (`client.navigate`); mexe no `sw.js`, que é delicado.
  - "A janela nova puxar as abas" continua descartado: o desfazer de cada aba (diário do MuPDF, só em memória) e o levantamento não passam de uma janela para outra.
  - Efeito colateral bom: no modo front, clicar no ícone do programa com ele aberto traz a janela que já existe, em vez de abrir outra vazia. Para ter duas janelas, separar uma aba.
- **Conferido antes de entregar:** `p17` (34 itens), `p8`, `p9`, `p13`, `p16` e os testes de tela da lista da seção 4; e o pacote aplicado por cima da 3.25 publicada, com a 3.25 já instalada: o botão de versão oferece a 3.26, a atualização entra, nada muda para quem não liga a opção (fechado + 6 de uma vez chegam os 6; minimizada continua minimizada) e, ligando a opção, a janela minimizada volta. No `p17`, a janela em branco do caso (b) é mostrada como medida, não como falha.
- **Dica para quem liga a opção:** deixar o editor aberto (minimizado) durante o dia. Ele também pode abrir junto com o Windows: no Edge, em `edge://apps`, os detalhes do programa têm uma opção para iniciar ao entrar no Windows (o nome exato da opção não foi conferido aqui).

**Separar aba em outra janela**
- A janela nova é aberta **já no clique** (`window.open(?janela=<chave>)`), senão o navegador bloqueia.
- O PDF vai por IndexedDB `eqp-pdf-split`, como `exportDoc` sem achatar, com o handle, o nome de salvar, o estado de alterado, a folha e o zoom.
- A janela nova responde por BroadcastChannel `eqp-split`, e só então a original fecha a aba. O histórico de desfazer não vai junto.

**Medir e levantamento**
- **Achar iguais** (`findSimilar` no motor, tela em `64_areas.js`): compara a forma das linhas (vetor), não a imagem. Peça-chave = maior subcaminho inteiro dentro do exemplo; candidatos = peças do mesmo tamanho nos 8 jeitos (4 giros × espelho); confere ida (≥ 92% do exemplo está lá) e volta (≥ 95% do que está inteiro dentro do quadro está no exemplo; um traço a mais reprova, um tubo que atravessa não). Pedido do Marcelo: só na folha aberta, por enquanto; **depois de cada minuto procurando, perguntar se continua ou interrompe**, com a caixa "Não perguntar de novo nesta procura" (vale só para aquela procura). Por isso a procura anda em pedaços: `similarBegin` / `similarStep(job, ms)` / `similarEnd(job)` (o worker atende os desenhos da tela entre um pedaço e outro); `findSimilar` faz tudo de uma vez (testes). Na 3.8 a pergunta não aparecia em plantas reais: a montagem da grade era um passo só (linhas longas ocupavam milhares de células) e travava antes; na 3.9 tudo anda num gerador (`work()`, cada `yield` é ponto de parada) e as linhas longas (> 8 células) vão para a grade grossa (células 32×). `busy(msg, fração, onStop)` mostra o botão Interromper e aceita Esc. Nos testes de tela, `window.__eqpAskMs` e `window.__eqpStepMs` encurtam o minuto e o pedaço. Não funciona em PDF escaneado. Texto do CAD exportado como linhas (fonte SHX) dentro do quadro conta como parte do desenho.
  - **3.10** (planta real Albino Pinho, térreo tomadas): (a) a redução dos pontos do exemplo era um `while` sem fim quando o exemplo tinha > 1200 segmentos (caixa de passagem hachurada = ~790 pedacinhos de 0,38 pt) e ficava fora do gerador: travava sem pergunta; agora são no máximo 12 voltas e depois pega 1 de cada k pontos. (b) **Ângulos escolhidos** (`opt.angles`, ex.: `[45]`, medidos na tela, y para baixo): cada ponta de segmento da folha é tentada como o canto mais longe do centro do exemplo, nos 4 giros de 90° e espelhado. Nesses ângulos o CAD refaz a hachura em outra direção e quebra o contorno: a conferência usa só o contorno (hachura = 5+ traços paralelos fora da borda), e exige que tenha hachura se o exemplo tiver. Um **mapa de ocupação** (células do tamanho da tolerância) descarta rápido os pontos sem linha perto (22 s → 7 s na planta A0). `pageAngles(i)` sugere os ângulos pelas linhas longas (> 20 pt, > 4% do comprimento). Na tela: caixa "Também desenhos girados em outro ângulo" + campo de ângulos (`prefs simRot`, `simAngles`). (c) **Tomada dupla** (uma encostada na outra): a conferência de volta olha só um pouco para dentro do quadro do exemplo (margem 2× tolerância, girada junto), então a ponta da tomada vizinha que entra na borda não reprova. (d) A hachura do girado precisa ter quantidade parecida (0,5× a 2×) e listras de borda a borda — sem isso uma grelha cinza (grade de piso) passava. (e) A seleção ganha uma folga de 6% da diagonal (0,5 a 3 pt): seleção justa demais, que cortava a borda da caixa, perdia o contorno e achava menos.
  - **3.11** (pedido do Marcelo: não misturar tomada baixa / média / alta, com e sem círculo, nem os outros símbolos da legenda). (a) `samplePts` agora põe pontos **pelo comprimento do traço** (contando seguido entre segmentos): o CAD quebra tudo em pedacinhos de 0,4 pt e, contando por pedaço, a caixinha da tomada pesava mais que o círculo inteiro. (b) `pageGeom` guarda os **preenchimentos** (`fills`: caixa, área, cor; fundo branco não conta) e a **cor de cada segmento** (`segC`, `colors`). `fillOk`: a área preenchida, por cor, dentro do quadro (só preenchimentos inteiros dentro e só nas cores do próprio exemplo, para o eletroduto azul que passa por cima não contar) tem de bater com a do exemplo (±30% + 1,5% da área do quadro). (c) `partsOk`: o exemplo em 8×8 casas; casa com traço e mais da metade faltando = falta um pedaço (ex.: o círculo); no girado em outro ângulo usa só o contorno. (d) `aroundOk`: traços que não são do exemplo, até meio desenho para fora, juntados pelas pontas; se o maior grupo dá a volta (12+ de 16 fatias) e no exemplo não, é outro símbolo (círculo em volta). Só traços tangentes (que andam em volta) contam, para eletrodutos que chegam numa caixa não parecerem círculo. (e) **Texto junto do símbolo** (`opt.text = { t, mode: "with"|"without" }`): para símbolos de desenho igual que mudam só pelo texto ao lado (tomada 20A); palavra com o centro até 0,6× o tamanho do quadro. Na tela: "Não olhar / Só com / Só sem" + campo. Conferido na planta Albino Pinho térreo: os 11 símbolos da legenda não se misturam mais (só os 20A, que têm desenho igual, e para eles há o texto); 31 tomadas baixas, todas certas; caixas de passagem: 17 (a 18ª da 3.10 era engano). O exemplo da legenda pode não achar os da planta quando a legenda desenha a caixinha diferente: melhor escolher o exemplo na planta.
  - **3.12** (Marcelo: com 45° ligado, a tomada quadrada achava a grelha da churrasqueira, o tanque hachurado e eletrodutos ao lado de caixa de passagem). Nos girados em outro ângulo só o contorno é comparado e lugar cheio de linhas "serve" para qualquer contorno. `colorOk`: o traço de cada grupo de cor do exemplo (tons parecidos juntos, distância RGB < 0,3; ≥ 15% da tinta do exemplo) tem de estar no achado em pelo menos 25% (a caixinha da tomada na planta é mais simples que na legenda, por isso não 50%). Grelha cinza, tanque e eletroduto azul não têm vermelho e saem. `pageGeom` já guardava a cor de cada segmento (3.11).
  - **3.13** (Marcelo: com a 1ª tomada da legenda e 45°, achou "tomadas" nos eletrodutos encostados numa caixa de passagem). (a) `colorFwdOk`: 70% dos pontos do exemplo têm de estar perto de traço de uma cor do exemplo (a hachura vermelha da caixa entrando no quadro bastava para o `colorOk`, que só soma tinta). (b) **Pedaços soltos do vizinho saem do exemplo**: os traços do exemplo são agrupados pelo que se encosta (ponta com ponta e ponta no meio de outro traço); grupo pequeno (< 12% do traço) com o centro fora do quadro do grupo maior sai. Numa legenda com os símbolos juntos, a folga da seleção pegava a ponta do símbolo de baixo e a procura caía de 32 para 8 tomadas; agora dá 32 com seleção justa ou folgada. O caso exato do print não foi reproduzido (não sei o retângulo usado).
- A escala lida de cada folha fica em cache (`ScaleSeen`), porque as palavras são recarregadas a cada alteração da folha.
- Calibrar numa folha que tem a escala escrita guarda um fator (`ratio`) que vale proporcionalmente para as outras folhas.
- `areasScaleChanged()` reajusta textos e equipamentos na folha **só se ainda estiverem como o editor deixou**: texto editado à mão e equipamento redimensionado à mão (`mpp = -1`) ficam como estão.
- O levantamento (a lista) e a lista de revisões ficam **só enquanto o arquivo está aberto**; para guardar, a pessoa salva o Excel ou o relatório.
- **Relatório:** HTML no padrão Equiper, impresso por um iframe; a pessoa escolhe "Salvar como PDF".

**Comparar**
- O resultado é um PDF novo, montado à mão com JPEGs (`jpegPdf`). As marcações do editor não entram.
- **Alinhamento à mão:** ponto na antiga = A·ponto na nova + b (pontos do PDF; A no formato do canvas [a,b,c,d]), guardado em `Cmp.T` por par de folhas. `cmpWarp` reamostra a antiga na grade da nova.

**Atualização**
- O botão Atualizar chama `pwaUpdate()`. Se `Cfg.iconKeep` estiver ligado, ela chama antes o endereço `equiper-icone:` (precisa do clique da pessoa).

---

## 7. Ícone da Equiper nos PDFs do Windows

- O Edge/Chrome não cadastra ícone para o tipo de arquivo, só para o programa. Por isso existe `ferramentas/Icone_PDF_Equiper.bat`, que não precisa de administrador. Ele:
  - grava o ícone em `%LOCALAPPDATA%\EquiperEditorPDF`;
  - põe o `DefaultIcon` na chave do programa (`HKCU\Software\Classes\<ProgID>`, achada pelo `ApplicationName` "Editor de PDF … Equiper").
- **O navegador recria essa chave quando atualiza o programa ou a si mesmo, e o ícone some.** Por isso o .bat também deixa:
  - um `reaplicar-icone.ps1`, que só mexe se o ícone sumiu, e um `.vbs` que o roda escondido;
  - essa verificação ligada ao entrar no Windows (`HKCU\…\Run`) e a cada 10 minutos (tarefa agendada "Equiper - icone dos PDFs");
  - o endereço **`equiper-icone:`**, que o editor chama no clique de Atualizar (opção "Manter o ícone…" nas Configurações). Chamado por esse endereço, o script vigia por 10 minutos.
- Renomear o .bat para terminar em `_remover.bat` desliga a verificação automática e o endereço.
- Para trocar o ícone, gere um `.ico` novo e embuta em base64 no .bat.

---

## 8. O que NÃO foi testado em Windows de verdade

Tudo foi desenvolvido e testado em Linux (Chromium, inclusive como programa instalado). Faltam confirmações em Windows e Edge reais:
- `Icone_PDF_Equiper.bat`: a parte básica funciona na prática (a pessoa confirmou o ícone nos PDFs); a verificação automática e o `equiper-icone:` da 3.1 a 3.3 ainda aguardam retorno;
- "Abrir com" de vários arquivos e as janelas extras se fechando (o mesmo mecanismo funcionou no Chromium de teste; uso real sem queixas desde a 2.4);
- separar aba em outra janela e o alinhamento à mão, no Windows;
- **3.26, opção "o editor vem para a frente":** tudo foi medido no Chrome 158 em Linux. Em 16/12/2026 a pessoa ligou a opção no Windows e relatou que funcionou (o primeiro PDF logo depois de ligar ainda chegou do jeito antigo; depois ficou). Continuam sem medida no Windows e no Edge: a janela minimizada voltar (o código do navegador que traz a janela é o mesmo, mas o Windows às vezes só pisca o botão na barra de tarefas; nesse caso o editor avisa com o número no ícone); em quanto tempo o navegador troca o modo depois de ligar a opção; e se o ícone dos PDFs some nessa troca (seção 7).

---

## 9. Licenças

- O motor **MuPDF** (Artifex) é **AGPL-3.0**. Por isso o código-fonte vai junto na publicação (`editor-pdf/fonte/`) e o `LICENSE.txt` acompanha. **Sempre que o código mudar, os arquivos de `fonte/` que mudaram vão junto na entrega.**
- As fontes Figtree e Barlow Semi Condensed têm licença SIL Open Font.

---

## 10. Histórico resumido

| Versão | O que mudou |
|---|---|
| 2.x até 2.9 | ferramentas básicas, abas, várias janelas viram uma (2.4), arrastar vários (2.3), recentes entre janelas (2.7), .zip só pelo Abrir (2.8), configurações e Restaurar padrões, somar áreas |
| 2.10 | Configurações em duas colunas; aviso de rolagem nas janelas |
| 2.11 | copiar texto |
| 2.12 | "Medir agora" quando a folha não tem áreas escritas |
| 3.0 | Medir com 5 modos, Excel, relatório, equipamentos, nuvem numerada, camadas, comparar, lupa |
| 3.1 | o ícone dos PDFs volta sozinho |
| 3.2 | calibração ajusta tudo; cache da escala |
| 3.3 | Atualizar já chama o ajuste do ícone (`equiper-icone:`) |
| 3.4 | separar aba em outra janela |
| 3.5 | alinhar à mão na comparação |
| 3.6 | botão direito termina o traço na Área e no Trajeto do Medir (com traço começado; sem traço, abre o menu como antes) |
| 3.7 | Contar › Achar iguais (só na folha aberta); avisa e pergunta se a procura for passar de 1 minuto |
| 3.8 | Achar iguais: a cada minuto procurando, pergunta se continua ou interrompe ("Não perguntar de novo" vale só para aquela procura); interrompendo, confere e conta o que já achou; não para mais no limite por contar o mesmo desenho várias vezes |
| 3.9 | Achar iguais: botão **Interromper** e Esc durante a procura; montagem da grade também em pedaços (antes ficava travada sem perguntar); linhas longas numa grade à parte (prancha cheia de linhas: de 20 s e 2,9 GB para 0,3 s) |
| 3.10 | Achar iguais: desenhos girados em outro ângulo (caixa + ângulo, com sugestão pelas paredes); tomada dupla encostada conta as duas; exemplo com muitos pedacinhos (caixa de passagem hachurada) não trava mais |
| 3.11 | Achar iguais: não mistura tomada baixa, média e alta nem com e sem círculo (compara o preenchimento, partes que faltam e o que dá a volta); opção "Texto junto do símbolo" (ex.: 20A) |
| 3.12 | Achar iguais: a cor conta (símbolo vermelho não é achado em grelha cinza, tanque ou eletroduto), principalmente nos girados a 45° |
| 3.13 | Achar iguais: o desenho tem de estar em cima de traço da cor dele (eletroduto azul ao lado de caixa hachurada vermelha não vira tomada); pedaço do símbolo vizinho pego na seleção é ignorado |
| 3.14 | Plantas abertas pelo Windows vão sempre em abas na janela já aberta (novo padrão); número no ícone da barra de tarefas quando chega planta com a janela atrás. Carimbos: marcas ✓ → ✕ ★ ♥ ? no topo; filtro de equipamentos por área; motor, gerador, transformador, medidor, ar-condicionado |
| 3.15 | Carimbos: escolher o tamanho (mm, com − e +) das marcas e dos carimbos de texto; marcas no mesmo tamanho dos carimbos |
| 3.16 | Comparar: escala de cada versão (lida da folha ou escolhida); escalas diferentes são acertadas e encaixadas sozinhas; Tamanho com − e + no alinhamento à mão |
| 3.17 | Carimbo continua escolhido (desfazer não para de carimbar); número de cada carimbo/marca/equipamento no PDF e lista "Já colocados"; Contar: botão direito tira a marca (ou a última), Shift+arrastar tira várias |
| 3.17.1 | Correção: um ";" no texto da ajuda impedia o editor de abrir |
| 3.18 | Calculadora do ERP no editor (botão ao lado das Configurações) |
| 3.19 | Calculadora com visual 3D (cópia refeita da calculadora do ERP publicada em 10/12) |
| 3.20 | Desenhar à mão livre refeito: traço novo (kind `pen`, aparência própria) com a mesma espessura da prévia; pincéis caneta, pincel (largura variável por pressão/velocidade), marcador, esboço, tracejado, pontilhado, traço e ponto e "some sozinho" (só na tela); ponta de seta; nome no traço (no meio ou repetido, a linha abre espaço); 16 cores + outra + recentes; suavizar; botão direito apaga o traço |
| 3.21 | Croqui de planta (ferramenta `plan`, tecla W): paredes com hachura e encontros limpos, portas (abrir/dupla/correr/vão), janelas, cotas simples/em cadeia (horizontal/vertical sozinha), nível, ambientes com área, móveis e louças em escala, Editar (mover parede com as vizinhas, esticar, propriedades), exportar DXF. Ajuda (F1) refeita em cartões coloridos com passos, desenho, dica e busca. Calculadora copiada de novo do ERP no commit 3fde018 (11-4: √x e 1/x ao lado do % no RPN) |
| 3.22 | Versões por empresa: o mesmo programa sai também como Braziline e Laer (logo, cores, nome, ícone, dados guardados separados), com o aviso "Um presente da Equiper Engenharia". `node build.mjs` monta `dist/`, `dist-braziline/` e `dist-laer/` |
| 3.23 | Versão ZD Arquitetura (Zinho Martinho), verde-petróleo, logo de letras "ZD" |
| 3.24 | Páginas › "Extrair várias folhas para outro PDF": campo com intervalo (18-35, 18-fim, 3, 5-7) e atalho "Desta até o fim"; o arquivo aberto não muda (`parsePageRange` em 60_space_pages.js) |
| 3.25 | Botões **Voltar** e **Limpar tudo** no alto do painel (toolUndoBar/undoBarEl em 50_tools.js; Tool.undoBar = config ou função): Desenhar, Retângulo, Seta, Marca-texto, Nuvem, Carimbos (carimbos/marcas/equipamentos, não assinaturas), Croqui; Voltar = Desfazer geral; Limpar = apaga os objetos daquele tipo só na folha da tela, num passo (Pôr de volta = Desfazer). Medir e contar: Voltar tira o último item do modo (no Contar, do item escolhido) e Limpar tira os do modo na folha; trajetos levam junto as linhas da folha (areasTake). Botão "Fechar as outras abas" (#closeOthersBtn) à esquerda das abas, como o "Fechar vistas inativas" do Revit. |
| 3.26 | Opção por computador em Configurações: **Em abas, e o editor vem para a frente** (a janela volta para a tela, mesmo minimizada, com a planta nova na aba ativa; usa `manifest-frente.json`). Vigia novo no começo da página: se o navegador interrompe o carregamento, ela guarda os arquivos que já tinham chegado, recarrega e os abre. "Outros" foi para a coluna da direita nas Configurações. Testes: `p17` e `t28` novos; `p9`, `p16`, `t16` e `t17` acertados |
| 3.27 | **Em abas, e o editor vem para a frente** passou a ser a opção de fábrica. Quem já tinha escolhido outra opção nas Configurações continua com ela. Teste novo `p18`; `p2`, `p17`, `t16`, `t17` e `t28` acertados para o padrão novo |
| 3.28 | Botão **+** ao lado das abas mostra a tela inicial (arquivos recentes) sem fechar nada. Botão de fechar as outras abas logo depois do nome do programa. **Barra de título própria**: clicando uma vez na setinha da barra de título do programa instalado, a barra preta do editor vira a barra de título. Teste novo `t29` |
| 3.29 | Medir ganhou os modos **Offset** e **Arco** (64_areas_offset.js; estado OFS, distância em prefs "offsetDist"). Offset: linha mais perto (traços/medidas do editor + linhas da planta via segsNear) → cópia paralela do lado do clique. Arco: centro (encaixa em pontas), início, fim; o ângulo acumula conforme o mouse gira (até 360°). Saem como objeto "pen" brush "dash", rosa, camada "Construção", usando areaMpp (escala/calibração do Medir). Voltar = Desfazer; Limpar tudo = camada Construção da folha. | (Feita em paralelo com as 3.26–3.28 de outra conversa e juntada a elas na 3.29.)
| 3.30 | **Girar carimbos, marcas, equipamentos e imagens** e **Água quente e circulação** (ferramenta `agua`, tecla U: boiler/aquecedor, bomba, pontos de uso, tubos de ida e retorno em CPVC ou PPR com bitola por trecho, tempo até a água quente sem/com circulação e sem/com pressurização, apresentação em tela cheia para o cliente). Correção de um defeito antigo: mudar a cor de um carimbo duplicado mudava também a do original. **Publicada só na versão Equiper** (20/12/2026, a pedido); Braziline, Laer e ZD ficaram na 3.29 — para levá-las, é só montar as outras marcas (`node build.mjs`) e publicar as pastas delas. Testes: motor 216, `test/aqua.test.mjs` 47, `t30` e `t31` |
| 3.31 | Água quente: **calibrar a escala** numa medida conhecida (como no Medir) e aviso quando a escala não foi achada na folha; a escala escolhida não fica mais guardada para outros arquivos (era um defeito: valia para tudo). **Circulação mais fácil de ligar** (ele não conseguia rodar com circulação): a fonte liga pelo tubo de ida mesmo com o retorno terminando no centro do boiler; o retorno liga na ida com folga de 4 pt ou dentro do símbolo da ducha, pode voltar pelo aquecedor, e a bomba conta mesmo fora do retorno; aviso quando o retorno foi desenhado como ida. O quadro de tempos e o botão Com circulação dizem o que falta. **Equipamentos em tamanho real:** aquecedor a gás no formato Rinnai (normal 350 × 170 mm; grande 40/43 L 470 × 276 mm, campo `model`) e boilers da linha Solis (`BOILERS` em `aqua.js`: volume, diâmetro, comprimento tubo a tubo e distância entre suportes, 200 a 1000 L; o volume escolhe o tamanho). Botões ↺ ângulo ↻ em cima do equipamento logo depois de colocar e no Editar (`aqFbUpdate`); R/Shift+R giram o escolhido e o próximo vem no mesmo giro. **Escala única:** a escala da Água quente é a do Medir (`areasState().scale`): escolher ou calibrar na Água quente chama `areasScaleChanged`, e este refaz também os circuitos `aq` de todas as folhas (o aquecedor e os boilers mudam de tamanho junto); a calibração fica guardada em `m.scale.cal` e é retomada pelo Medir ao reabrir. Só na versão Equiper. Testes: aqua 61, t31 39 |
| 3.32 | **Duas versões da Equiper:** a interna (com tudo) passa para `editor-pdf-interno/`, e `editor-pdf/` vira a versão cedida a amigos e parceiros (sem Água quente e sem "uso interno"; build `amigos`). Prefixo `w` das janelas e caches separado entre as duas. Corrigido o "null" que aparecia no Sobre. |
| 3.33 | Água quente (só na interna): pontos de uso entram **numerados** (Ducha 1, 2, 3…; número editável, troca com o outro); **Testar** escolhe a ducha em Dados e resultado e na apresentação; botão **Esfriar a água no tubo** na apresentação. |
| 3.34 | Água quente (só na interna): **trocar de ducha não tira a água quente do tubo** (memória da água de toda a rede); só o botão Esfriar esfria. Trocar circulação ou pressurização também mantém a água. |
| 3.35 | Água quente (só na interna): **simulação do banheiro** — trajeto do registro até a ducha traçado na planta (Tubos › Banheiro, numerado) e janela em vista com registros (único ou duplos), Y nos registros ou solução Equiper, ducha de parede ou de teto, cronômetro da mudança de temperatura, cores fortes por faixa, pessoa que sai e reclama, jato e nota da vazão. Também: **dividir um tubo num ponto** (Editar) para mudar a bitola de uma parte; na apresentação, a etiqueta "água quente chegando" acompanha a água quente que chega primeiro (ao trocar de ducha saía do aquecedor). |
| 3.36 | Água quente (só na interna): **as duas simulações ficam separadas e as duas sempre presentes** — "Simulação 1 · Espera pela água quente" (do aquecedor até a ducha, Apresentar ao cliente) e "Simulação 2 · Banheiro" (ajuste da temperatura). O banheiro deixou de ser uma opção de Tubos (ficava marcada e os tubos seguintes saíam como trajeto de banheiro, sumindo com a Simulação 1): agora é o botão **Traçar o trajeto de um banheiro**. Se a ida vai só até o registro, o trajeto do banheiro vale como trecho final da ida na Simulação 1. |
| 3.37 | **Todas as marcas:** a escala é uma só para o PDF em todas as ferramentas — o **Croqui** ganhou "Calibrar com uma medida", usa e muda a mesma escala do Medir e acompanha quando ela muda em outra ferramenta (fica no lugar; cotas, áreas e paredes refeitas); a calibração guardada no croqui ou no circuito volta a valer ao reabrir o PDF (Medir, Carimbos, Croqui). Braziline, Laer e ZD passam da 3.29 para a 3.37 sem a Água quente (recebem também o girar dos carimbos, da 3.30). **Só na interna:** desenhando um tubo da Água quente, o botão direito termina (igual ao Enter); na simulação do banheiro, botões de velocidade do tempo (¼× ½× 1× 2× 5×). **Todas as marcas:** **Salvar › Reduzir o tamanho do PDF** (limite sugerido de 10 MB, o do Gov.br): recompacta sem perda e, se não couber, diminui fotos e imagens aos poucos até caber; sai um PDF novo `_reduzido`. |
| 3.38 | **Todas as marcas (publicada em 21/12/2026):** em "Calibrar" (Medir, Croqui e Água quente) o campo já vem com o que a medida clicada dá na escala atual (`calAsk` em `64_areas.js`): Enter sem mudar só confere e a escala fica como está; corrigindo o número, calibra. | **Nomes (21/12):** interna = **Equiper Studio Pro**, amigos e parceiros = **Equiper Studio** (campo `product` em `brands.mjs`: nome do manifesto, título da aba, janela Sobre, texto de instalação e cabeçalho); Braziline, Laer e ZD seguem "Editor de PDF · marca". **Só na interna:** ícone "Professional" (e + PROFESSIONAL + equiper) nos ícones do programa instalado, do atalho e da aba (`brands/equiper/static/icons/`, copiado por cima de `static/` no build). O `brand/mark.png` (e redondo do cabeçalho) e a versão amigos ficam com o ícone antigo. Para trocar: gerar de novo os 4 arquivos (192, 512, maskable com margem de 14% e favicon.ico com 7 tamanhos). **Texto das medidas (todas as marcas, pedido de 21/12: "o tamanho da letra precisa ser proporcional à escala, para ser possível ler"):** (1) defeito antigo corrigido — as regras `.m-area-t` e `.m-pt-t` tinham `font: 700 1px`, que passa por cima do atributo `font-size` dos textos do Medir: a medida aparecia com 1 ponto da folha (quase ilegível) em vez do tamanho pedido; **não pôr tamanho de fonte nessas regras**. (2) Os textos de tela do Medir/Offset/Contar ficam presos à folha e proporcionais à escala (`scaleK`, `pageTextK`, `sheetFs` em `64_areas.js`): 7 pt da folha em 1:50, crescendo na proporção em escala mais ampliada (1:25 → 14 pt; máximo 12×), iguais a 1:50 nas escalas menores (1:75, 1:100…) e nunca menores que 11 px na tela. Os avisos que andam com o mouse no Croqui e na Água quente (`svgLabel`) seguem a mesma regra, limitados a 22 px. (3) Textos escritos na folha: comprimento do trajeto, legenda e quadro = o maior entre o tamanho antigo (pelo formato da folha) e 7 / 7,5 / 8 pt × fator da escala. (4) Croqui (`plan.js`, `textK`): cotas, nomes, áreas, níveis e textos dos móveis × fator; Água quente (`aqua.js`, `szOf`): símbolos, espessura dos tubos e etiquetas × fator. Em 1:50 e escalas menores nada muda; croquis e circuitos já salvos em escala mais ampliada passam a sair maiores ao serem redesenhados. **Revisões na tela inicial (todas as marcas, pedido de 21/12: "a página inicial lembra uma página de projeto; podia ter ali as últimas revisões com as funcionalidades novas de cada uma"):** quadro de revisões acima do carimbo (`#revs`, `revsHome`), com as 3 últimas versões que têm algo para a marca e até 2 itens de cada; clicar abre Ajuda › Revisões (`revsHelp`) com tudo desde a 3.24. Dados em `REVS` (`88_revisoes.js`). O carimbo e o Sobre mostram o nome do programa (`BRAND.program`: Equiper Studio Pro / Equiper Studio; nas outras marcas, Editor de PDF). **Carimbo mais baixo (pedido de 21/12, para sobrar espaço para os Abertos recentemente):** o logotipo grande saiu de cima do carimbo; o **ícone do programa** fica numa célula à direita de Programa e Empresa, na altura das duas linhas (`.tb-name`, `.tb-icon`, `.tb-first`; igual no Sobre). Ícone: `BRAND.appIcon` — `brand/app.png` nas duas versões da Equiper (interna = Professional; amigos e parceiros = o ícone sem "Professional", que também passou a ser o ícone do programa dela: `brands/amigos/static/`); Braziline, Laer e ZD usam a marca delas (`brand/mark.png`). O `brand/logo.jpg` (logotipo da empresa) continua nos relatórios do levantamento. **Marca da Laer refeita** a partir da imagem mandada em 21/12 (464 × 102; a marca tem 96 × 94 px): `brand/mark.png` em 512 px e os ícones do programa dela. É só a ampliação da imagem recebida (sem redesenhar); para ficar perfeita em tela de alta resolução falta um arquivo maior ou vetorial da Laer.
| 3.39 | **Todas as marcas (publicada em 21/12/2026):** saiu o texto "Editor de PDF" da barra de cima, ao lado do nome/logotipo (pedido: abria a mesma janela que o nome ou o ícone). O botão `#brand` continua abrindo o Sobre. |
| 3.40 | **Só na interna (publicada em 21/12/2026; as outras marcas ficam na 3.39):** Água quente — retorno ligado à ida em mais de um ponto. Pedido: "se tiver mais de uma ligação entre a ida e o retorno, o retorno se dá na interligação mais perto do aquecimento; isto é um erro, e o legal é mostrar esse erro na apresentação: ao esfriar, a parte depois da primeira interligação, ida e retorno, tem que esfriar". `analyze`: as ligações são um nó em comum ou a PONTA de um tubo de retorno na ida/num ponto de uso (vértice do meio do retorno que só passa perto da ida não conta mais; sem nenhuma ligação assim, vale a regra antiga); com mais de uma, o anel é só a ida até a ligação de caminho de ida e volta mais curto (`res.short = { count, p, others }`, aviso em `issues`) e `res.retLiveSet` são os trechos do retorno por onde a água volta. `makeField` passou a guardar os trechos do retorno (`F.ret`, uma temperatura por trecho, `live`): `hold` segura só os vivos, `cool` esfria os outros. Apresentação: retorno desenhado trecho a trecho (vivo = temperatura do anel e traços andando; parado = cor da água que esfria), etiqueta "a circulação volta por aqui" na primeira ligação e explicação no quadro (`.aqp-short`). Consequência nos números: a ducha de depois volta a ter trecho sem circulação e tempo de espera "com circulação". Testes: `aqua.test.mjs` (seção 3.40) e `t40`. |
| 3.41 | **Só na interna (publicada em 22/12/2026, junto com a 3.43):** Água quente — tempo da volta da circulação, junto do botão "Com circulação" da apresentação. Pedido: "quando clico em com circulação ele podia informar o tempo para a água chegar no tê onde começa a tubulação de retorno e o tempo até chegar na bomba pela tubulação de retorno; fica perto desse botão e é informativa só, não altera nada mais". `analyze` devolve `res.loop = { q, tee: { L, V, t, p }, pump: { L, V, t, on } ou null, total }`: percurso do boiler/aquecedor pela ida até o tê (a ligação por onde a água volta) e dali pelo retorno até a bomba; tempo = volume do tubo ÷ vazão da bomba (não é simulação térmica). A vazão é o campo novo `q` da bomba (L/min, **5 por padrão — valor que eu supus, não informado por ele**; campo "Vazão da bomba" ao editar a bomba) e não entra em mais nada (os tempos das duchas não mudam). Tela: `aqPresLoopInfo`, `.aqp-circ`/`.aqp-loop` (a linha guarda o lugar com a circulação desligada, para a barra não mudar de altura). Testes: `aqua.test.mjs` (seção 3.41) e `t40`. |
| 3.42 | **Só na interna (publicada em 22/12/2026, junto com a 3.43):** Água quente — várias fontes e aquecedor ligado ao boiler. Pedidos (por voz): "as duas fontes funcionando com as duchas diferentes" (antes só valia a última fonte colocada) e "poder botar o aquecedor em série com boiler, antes ou depois, e em paralelo com um sisteminha circulando, mostrando como isso funciona. Para o cliente entender, sem nenhum dimensionamento"; e, sobre como colocar: "o próprio desenho que se faz mostra como está sendo feito". O dimensionamento (potência, tamanho do boiler) foi cancelado pelo usuário: NÃO fazer. Ver "Várias fontes e aquecedor ligado ao boiler (3.42)". |
| 3.43 | **Só na interna (publicada em 22/12/2026; as outras marcas ficam na 3.39):** Água quente — Simulação 3, demonstração pronta da ducha higiênica. Pedido (por voz): "fazer uma versão com água fria, colocando um misturador, por exemplo, de ducha higiênica... mostrar para o cliente o problema que dá quando ele deixa a ducha higiênica fechada no gatilho, e os registros abertos desse misturador na parede. Que a água quente pode passar para a água fria e a água fria pode passar para a água quente. E eu queria poder simular essas duas coisas". Perguntado onde ficaria, escolheu **Tela pronta** (esquema pronto da parede, sem desenhar nada) em vez de desenhar a água fria na planta. Disse também: "vai acabar virando uma plataforma de ensino esse app". Ver "Ducha higiênica: água cruzando (3.43)". |
| — | **Decisão (22/12), nada a mudar:** na apresentação, com aquecedor a gás, testar a ducha 1 e passar para a ducha 2 faz sair do aquecedor "esse pedaço de linha azul que vem no meio da linha quente" — são os segundos de acender (`delay`, 4 s) passando como água fria (`makeSim.step`). O usuário achou que era erro; cheguei a tirar e ele mandou voltar: "pode deixar esse tubo azul desses 4 s e explico o porquê ele entra lá. É um bom momento." **Fica como está; não tirar.** Há um teste unitário que garante. |
| 3.44 | **Todas as versões (publicada em 23/12/2026):** (1) "o ícone do editor de pdf do pc não é o mesmo da tela inicial. Precisa atualizar" — os arquivos publicados já eram o ícone novo desde a 3.38, mas com o MESMO nome; o navegador só troca o ícone de um programa já instalado quando o endereço do ícone muda no manifesto. Agora o `build.mjs` põe o retrato (hash) do arquivo no nome. (2) "não quero que suma a lista de arquivos abertos recentemente quando o programa é atualizado" — não consegui reproduzir a lista sumindo na atualização (ver "Recentes e dados guardados (3.44)"); entraram duas proteções. (3) "tire o texto abrir do abrir, deixe só o ícone" (barra de cima). |
| 3.45 | **Só na interna (publicada em 23/12 à noite):** Reunião, desenhar junto. Pedido: "teria como fazer pelo editor uma ferramenta que o apresentador permita que quem esteja na reunião possa desenhar no mesmo arquivo que ele está apresentando em pdf? Seria muito legal isto, e tornaria esse editor bem famoso" (no Zoom todos desenham na tela; no Teams ele achava que não dava — dá, pelo Anotar, só compartilhando a tela inteira). Depois de perguntar sobre atraso, peso do arquivo e hospedagem: "pode executar então, gostei". Ver "Reunião: desenhar junto (3.45)". |
| 3.45 | **Todas as versões (na interna foi na 3.45; nas outras quatro, junto com a 3.46):** conserto de um escorregão da 3.44 — a linha nova sobre a guarda permanente fez a janela de Configurações passar da altura de uma tela de 1366 × 768 (o `t28` acusa; eu não o tinha rodado antes de publicar a 3.44). O estado passou para a mesma linha da opção "Lembrar os arquivos abertos recentemente". **Rodar o `t28` sempre que mexer nas Configurações.** |
| 3.46 | **Todas as versões (publicada em 23/12 à noite):** Salvar com senha. Pergunta: "tem como abrir um pdf com senha digitar a senha salvar ele sem precisar de senha? E tem como inserir uma senha num pdf?" — tirar a senha já existia (abrir com a senha e salvar); colocar não. Resposta ao "quer que eu inclua?": "sim em todas as versões". Ver "Salvar com senha (3.46)". |
| 3.47 | **Só na interna (publicada em 23/12, 22:30):** Reunião, pedidos depois do primeiro teste real — "1) Quando o convidado sai e volta, ele fica com o mesmo nome mas troca de cor. Tinha que ser a mesma. 2) pode ser a caixinha de convidados podem desenhar, mas tem que ter controle individual por convidado também. 3) o modo que entra para o convidado tem que ser o de zoom, para ele poder mexer sem sair rabiscando sem querer. 4) ele tem que ter mais opções de desenho como caneta fina, grossa, linha, formas geométricas, caneta que apaga com tempo além do apontador e apagar. O organizador pode apagar os desenhos todos, só dos convidados ou ainda selecionar de qual convidado"; "quando criar o link pode ser uma reunião única ou pode ser o mesmo link como se fosse a minha sala"; "a rodinha do mouse com shift não funcionou na tela do convidado". Ver "Reunião: segunda leva (3.47)". |
| 3.48 | **Só na interna (foi ao ar junto com a 3.49, em 24/12):** depois de testar a 3.47 — "gostei, mas saiu o segue o apresentador, que acho que tinha que ter também". O botão não tinha saído: na 3.47 virou uma pílula branca solta no canto de cima da folha e ele não viu. Voltou para a barra de baixo (nas telas estreitas fica solto no alto, porque a barra não tem espaço) e, quando o convidado não está seguindo, fica **vermelho**, com o texto "Seguir o apresentador". |
| 3.49 | **Todas as versões (publicada em 24/12, 12:15):** idiomas. Pedido (24/12, 08:04): "quero que faça agora um ícone de bandeira que quando clicado abre para baixo a lista das bandeiras dos respectivos idiomas que o studio precisa ter. São brasil (português br), espanha (espanhol), itália (italiano), frança (francês), alemanha (alemão), UK (inglês), sendo sempre inglês a última opção, isto vale para todas as versões". Primeira etapa: botão, tradutor e 593 textos por idioma. Ver "Idiomas (3.49)". |
| 3.50 | **Todas as versões (publicada em 24/12/2026, 14:40):** idiomas, o programa inteiro — "pode publicar parcial em todas as versões e continuar traduzindo", "continuar tradução" e "pode traduzir tudinho, ajuda completa, textos orientativos etc". Lotes 2 a 6 (avisos e janelas; medições, croqui, comparação e calculadora; Água quente e Reunião; Ajuda; notas de versão), erros do motor, nomes de móveis e itens de contagem; carimbos prontos, tabela de revisões, legenda, levantamento, nomes de arquivo e nomes dos pontos de uso no idioma ("quero traduzir também"); página do convidado no idioma do navegador dele; calculadora solta e relatório do levantamento no idioma do programa; tradutor com frase de cor/link inteira e "rótulo + observação" aos pedaços; dicionários embutidos em formato compacto (index.html: 2118 KB na interna, 1819 KB nas outras). |

---

## 11. Ideias oferecidas e ainda não feitas

- Aumentar o limite de recentes de 8 para 20, configurável (oferecido; sem resposta).
- Arrastar uma aba de uma janela para dentro de outra (o caminho de volta do "separar aba").
- Trajeto e área "grudando" nas linhas e cantos do desenho (hoje os pontos são só os cliques).
- Guardar o levantamento e as revisões junto do PDF, para reabrir depois.
- Nuvem de revisão em forma livre (clicando nos cantos ou à mão livre): perguntado em 08/12/2026; ele pediu para não fazer ainda.
- Recortar um trecho e levar para outro lugar da folha como caixa (como imagem, ou mantendo o vetor): perguntado em 08/12/2026; não fazer ainda.
- Opção "o editor vem para a frente" (3.26): oferecida desligada. Se a equipe gostar, pode virar o padrão (seção 6, bloco 3.26, diz o que trocar). Ainda por fazer, se a janela em branco aparecer na prática: o service worker mandar recarregar a página que não deu sinal de vida.

### Desenhar à mão livre (3.20)
- **Defeito antigo:** a prévia usava `stroke-width` em pixels da tela (a camada SVG tem `vector-effect: non-scaling-stroke`), e o traço gravado usa pontos do papel. Com zoom baixo, o traço "afinava" ao soltar. A prévia agora usa `style="vector-effect:none"` e a largura em pontos.
- **Objeto:** os traços novos são `kind: "pen"` (anotação Stamp com aparência própria, `penGeom` / `buildPen` no motor). Os pontos, as larguras (`ws`, só no pincel) e as opções ficam na marca EQP, e o traço é redesenhado a cada alteração. Os traços antigos (`ink`) continuam funcionando.
- **Tracejado:** é feito no motor, picando a linha. O padrão de traço (`dashes`) da aparência se perde ao gravar o PDF.
- **Some sozinho:** fica só na camada SVG (grupo `.ink-fade`), não vai para o PDF.

### Croqui de planta (3.21)
- Geometria em `src/plan.js` (mesmo arquivo no motor e no app; o `build.mjs` põe na frente dos dois). Modelo: `{v, mpp, st, walls, ops, dims, lvls, rooms, furn}` em pt da folha; `mpp` = metros por pt.
- Motor: objeto `kind: "plan"` (anotação Stamp com aparência própria, camada "Croqui"), um por folha; `updateObject(…, {m})` troca o modelo; `segsNear(i, rect, max)` dá as linhas do PDF para o encaixe.
- App: `src/app/63_plan.js` (modos Parede, Porta, Janela, Cota, Nível, Ambiente, Móveis, Editar). Cada gravação é um passo do Desfazer.
- DXF R12 com camadas PAREDES, HACHURA, ESQUADRIAS, COTAS, NIVEIS, AMBIENTES, MOBILIARIO, em metros.
- Testes: seção "croqui de planta" em `test/engine.test.mjs`.

### Ajuda (3.21)
- `src/app/89_help.js`: `HELP_TOPICS` (cartões por categoria, passos, desenho `HP`, dica) e `HELP_MORE` (o texto completo de antes, em "Mais detalhes"). Assunto novo = um item em `HELP_TOPICS` e, se quiser, um desenho em `HP`.
- A calculadora (`src/app/77_calc.js`) é gerada: `python ferramentas/calc2editor.py <calculadora/index.html do ERP> src/app/77_calc.js`.

### Versões por empresa (3.22)
- `brands/brands.mjs`: uma entrada por marca (prefixo `p` dos dados no navegador, nome do banco `db`, nome, empresa, cor da barra, logo, arquivos do service worker, ajuste do ícone, CSS de cores). **Não mude `p` nem `db` de uma marca já publicada**: assinaturas, carimbos e preferências ficam guardados com eles.
- `brands/<id>/static/`: logo, ícones e o selo da Equiper (`brand/equiper.png`) da marca; vão por cima de `static/`.
- No código do app, use `BRAND.short`, `BRAND.company`, `BRAND.p`, `BRAND.logo.src` em vez de escrever "Equiper". A cor da marca na folha clara é `--brand`; nos botões, `--red`.
- `node build.mjs laer` monta só uma marca.
- **Quem tem o quê:** só a `equiper` (interna) tem a Água quente (as duas simulações). `amigos`, `braziline`, `laer` e `zd` têm `agua: false`: os arquivos `71`–`73` e o `aqua.js` do app ficam fora da página. Ferramenta nova que seja só da interna precisa de uma chave assim nas marcas (e do teste `t32`, que confere cada tipo de versão). O que é comum (Medir, Croqui, Carimbos, etc.) sai igual em todas.
- **Rodar os testes de tela numa outra marca:** sirva `dist-<marca>/` em outra porta e use `EQP_URL=http://localhost:PORTA/`; os testes antigos têm `localhost:8765` escrito (copie o arquivo trocando a porta, ou sirva a marca na 8765).
- **Interna × amigos e parceiros (3.32).** As duas usam o logo e as cores da Equiper e **os mesmos dados** (`p: "eqp"`, `db: "equiper-editor-pdf"`): assinaturas, carimbos e preferências ficam no site equiper.com.br e servem às duas. O que muda:
  - `w`: prefixo das janelas (caixa de entrada, canais `-caixa`/`-split`, trava `-coletora`, `bootRetry`) e dos caches do service worker. Interna `eqpi`, amigos `eqp` (o mesmo de antes, para quem já tinha instalado não precisar reinstalar). Assim, num computador com as duas, uma não manda PDFs para a janela da outra e uma não apaga o cache da outra.
  - `guest: true` (amigos): troca "Uso interno" por "Cedido a amigos e parceiros" (barra de baixo, quadro da tela inicial, Sobre, descrição da página e do manifesto) e mostra a faixa "Um presente da Equiper Engenharia para amigos e parceiros".
  - `agua: false` (amigos): `71_aguaquente.js`, `72_aguaquente_apres.js` e o `aqua.js` do app ficam fora da página; o botão, a tecla U e o tópico da ajuda somem. O motor continua com o `aqua.js` (um PDF com circuito feito na interna abre normal, só não dá para mexer no circuito).
  - `name` (interna): o programa instalado se chama "Editor de PDF · Equiper (interno)", para a equipe distinguir no menu Iniciar. O `.bat` do ícone procura "Editor de PDF" e "Equiper" no nome, então serve às duas.
  - `equiperAssets: true`: as duas ficam com os arquivos da Equiper (`brand/logo.jpg`); a pasta `ferramentas/` (o `.bat` do ícone) não sai do build — ela está só no site, em `editor-pdf/ferramentas/`, e foi copiada para `editor-pdf-interno/ferramentas/`.
  - Teste `t32` (rodar nas duas): `EQP_URL=http://localhost:8766/` aponta os testes de tela para outro endereço (ex.: `dist-amigos/` servido na 8766).
- Publicação: Equiper em `site-equiper/editor-pdf/`; Laer em `site-equiper/editor-pdf-laer/` (https://www.equiper.com.br/editor-pdf-laer/); ZD Arquitetura (Zinho Martinho; sem logo próprio, o logo de letras "ZD" foi feito aqui) em `site-equiper/editor-pdf-zd/` (https://www.equiper.com.br/editor-pdf-zd/); Braziline em `site-equiper/editor-pdf-brasiline/` (https://www.equiper.com.br/editor-pdf-brasiline/, com S no endereço, a pedido do Marcelo). O endereço antigo (marceloratto.github.io/editor-pdf-braziline) vai ser desligado pelo Marcelo; o que estava guardado lá (assinaturas, carimbos) não passa sozinho para o endereço novo.

### Girar carimbos, marcas, equipamentos e imagens (3.30)
- **Motor** (`rotateAppearance` em engine.js): vale para os kinds `stamp` e `image` (carimbos de texto, marcas, equipamentos, assinaturas, imagens). A aparência original **não é refeita nem tocada**: a ficha `/AP` do objeto passa a apontar para um quadro novo (Form XObject com `/Matrix` de giro e `/EQPRot 1`) que desenha a original como `/X0`. Girar de novo ou voltar a 0° troca só esse quadro (não perde qualidade, não duplica a imagem). O `/Rect` vira a caixa em volta da peça girada, com o mesmo centro.
- **Marca EQP:** `rot` (graus, sentido horário como se vê na tela, entre −180 e 180) e `rw`, `rh` (largura e altura sem giro, em pt). Sem giro, esses campos não existem.
- `updateObject(i, id, { rot })` gira; `addObject` aceita `rot` (gira em volta do centro da caixa dada). Mover, mudar o tamanho pelo canto (`rw`/`rh` acompanham), duplicar, desfazer, salvar achatado e salvar editável mantêm o giro; em folha com `/Rotate`, o sentido continua o da tela.
- **Cada objeto tem a sua ficha `/AP`:** duplicar passou a criar uma ficha nova apontando para o mesmo desenho (antes a ficha era dividida, e girar ou mudar a cor de um mudava o outro). Trocar texto ou cor de um carimbo apaga a `/AP` antes de refazer.
- **Tela:** bolinha `.grip.rot` acima da caixa (`gripsFor`, `rotateDrag` em 50_tools.js; Shift = 15 em 15°, encaixa perto de 0/90/180/270); botões ↺, ângulo (clique para digitar) e ↻ na barra flutuante (`rotNodes`); a barra sobe 34 px para não cobrir a bolinha; tecla `R` / `Shift+R` com a peça selecionada.
- **Carimbos:** “Girar ao colocar” (`Lib.rot`, não fica guardado entre sessões) com prévia girada; `R` / `Shift+R` enquanto escolhe o lugar; arrastar define a caixa da peça já girada. `libPlace` põe `PlaceRot`, que `objAdd` aplica às peças `stamp`/`image`.

### Idiomas (3.49)

**O que existe.** Botão `#langBtn` na barra de cima, com a bandeira do idioma em uso; a lista (`langMenu`) abre para baixo com Português (Brasil), Español, Italiano, Français, Deutsch e **English sempre por último** (pedido). A troca vale na hora, sem recarregar, e fica em `localStorage` (`<p>.lang`). `?lang=en` força um idioma (testes e links). Vale nas cinco versões.

**Como a tradução funciona (`src/app/01_i18n.js`).** O programa continua escrito em português. Fora do português, um tradutor **de tela** (um `MutationObserver` no `body`) troca os textos, e os `title`, `placeholder`, `aria-label` e `alt`, pelos do dicionário do idioma, usando **o próprio texto em português como chave**. Nenhuma tela foi reescrita; o que não tem tradução fica em português. Em português o tradutor fica desligado (nada muda, e os testes antigos valem como estão).
- Não traduz o que é do usuário: tudo dentro de `translate="no"` (`#pages`, `#tabs`, `#thumbList`, nomes na lista de recentes) e o que está em campos.
- Frase com `<b>`, `<kbd>` etc. no meio é traduzida **inteira**: a chave é o HTML do bloco (só vale quando há texto solto direto no bloco e as marcas não têm atributos). Sem tradução, a frase fica toda em português.
- Partes que variam: `{0}`, `{1}` na chave e na tradução ("Folha {0} de {1}"). No código, `T("…{0}…", valor)` para textos que não passam pela tela.
- Palavra com dois sentidos: o elemento leva `data-i18n="contexto"` e o dicionário, a chave `contexto|Texto` (hoje: `log|Registro` no rodapé; "Registro" solto é a válvula).
- O tradutor guarda o original de cada pedaço (`I18n.src/attr/html`), por isso dá para voltar ao português ou trocar de idioma na hora.

**Dicionários.** `src/i18n/<idioma>.json`, embutidos na página pela montagem (hoje +210 KB no `index.html` das cinco). São **gerados**: não editar à mão. A fonte são os lotes em `tools/`:
- `tools/i18n-coleta.mjs [idioma]`: anda pelo programa (versão interna, servida em 8765) e grava em `<EQP_TMP>/i18n-coleta.json` os textos que a tela pediu, exatamente como o tradutor os vê, com a etapa em que apareceram e se falta tradução.
- `tools/i18n-loteN-chaves.json`: a lista numerada de um lote; `tools/i18n-loteN-<idioma>.tsv`: `número<TAB>tradução`.
- `python3 tools/i18n-monta.py`: junta os lotes nos dicionários; confere se as marcas e os `{n}` batem com a chave; troca os textos de exemplo pelas chaves com `{n}` (`TROCA`) e acrescenta as chaves que a coleta não vê (`EXTRA`).

**Duas formas de achar o que falta:**
- pela tela: `tools/i18n-coleta.mjs` (só o que aparece no passeio que ele faz);
- pelo código: `tools/i18n-fonte.mjs [idioma]` lê `src/app/*.js` e `src/engine.js` e tira os textos já no formato de chave (`Salvo ${nome} com senha` → "Salvo {0} com senha"; escolhas como `${n === 1 ? "folha" : "folhas"}` viram uma chave por variante). Precisa do `acorn`: `npm i acorn acorn-walk` numa pasta qualquer e `I18N_TOOLS=<pasta>/node_modules`. Grava `<EQP_TMP>/i18n-fonte.json` e diz quantos faltam por arquivo. **Vem junto muito lixo** (classes, fontes, comandos de PDF): no lote, é só não traduzir a linha.
- `tools/i18n-extra.json`: textos que nenhuma das duas acha (nomes das etapas do histórico montados no motor, "folha {0}", substantivos que entram dentro de outras frases).

**Como o tradutor casa as frases com partes que variam:** `{n}` aceita vazio; a frase com mais texto fixo é tentada primeiro; o valor que entra na frase também passa pelo tradutor (por isso "Inserido: {0} na folha {1}" sai "Inserted: rectangle on sheet 1").

**O que está traduzido (3.50, 2236 textos por idioma — o programa inteiro):** lote 1 (pela tela) e lote 2 (avisos e janelas), como antes; **lote 3** medições, contagem, achar iguais, offset, croqui, comparação e calculadora; **lote 4** Água quente (`71`–`74`) e Reunião (`79`); **lote 5** a Ajuda inteira (`89_help`, 145 textos); **lote 6** as notas de versão (`88_revisoes`); e, em `tools/i18n-extra.json` ("outros"), os erros do motor (`fail(...)` de `src/engine.js`), os nomes definidos como dado (móveis de `src/plan.js`, itens de contagem, notas do jato em `src/aqua.js`, unidades) e as frases que chegam à tela com atributo no meio.
- **Página do convidado da reunião** (`src/reuniao`): é outra página, sem o tradutor de tela. Tem dicionário próprio, `src/reuniao/i18n.json`, **gerado** por `python3 tools/i18n-convidado.py` (os textos ficam nesse script). No `guest.js`, `L("texto {0}", valor)` e `pageLang()`. O idioma é o do **navegador do convidado** (`navigator.languages`; fora dos seis, inglês) ou `?lang=xx` no link. Os testes t44 e t46 abrem o navegador em `pt-BR` por isso.
- **O que é gravado no PDF e os nomes de arquivo também acompanham o idioma** (pedido de 24/12, 13:58: "quero traduzir também"): carimbos **prontos** (`stampText` em `58_library.js`; os que o usuário criou saem como ele escreveu), tabela de revisões (`T("TABELA DE REVISÕES")` e a linha de colunas, com o mesmo alinhamento), legenda das redes, quadro e tabelas do levantamento (Copiar, Excel — título, aba e nome do arquivo —, relatório e quadro na folha), legenda do PDF de comparação e o nome dele, sufixos `_editado` / `_protegido` / `_reduzido` e os nomes dos equipamentos e pontos de uso da Água quente ("Ducha 1" → "Shower 1"), na tela e nas etiquetas da folha. O que já está gravado num PDF não muda ao trocar o idioma.
  - **Sufixo do Salvar como:** o valor guardado continua `_editado`; `cfgSuffix()` troca pelo do idioma quando o guardado é o padrão de qualquer idioma (`i18nAllOf`). O que o usuário escreveu fica como está.
  - **Água quente:** `AQUA.setNames(fn)` (núcleo `src/aqua.js`) e o comando `aquaNames` do motor, que recebe a lista de nomes porque o worker não tem o dicionário; `i18nAqua()` manda os dois ao iniciar o motor e ao trocar o idioma. Os avisos do núcleo ("Ligue o tubo de ida ao…") estão em `i18n-extra.json`.
  - **Textos desenhados em canvas** (apresentação, banheiro, ducha higiênica, legenda da comparação) não passam pelo tradutor de tela: levam `tr()` no ponto em que são desenhados.
  - **Intervalo de folhas:** além de `fim`, o programa aceita `end`, `fin`, `fine` e `Ende`; as dicas mostram a palavra do idioma (troca feita no `i18n-monta.py`, junto com os sufixos).
  - **`T()` com `{0}`:** até a 3.49 o `T()` não achava as chaves com partes que variam (elas só entravam na lista de padrões); corrigido com `I18n.raw`. Onde a função já usa `T` para outra coisa, usar `i18nT()`.
  - **Nome + número:** "Banheiro 3", "Ducha 12" aproveitam a tradução do nome (último recurso do `tr`).
- **Continuam em português, de propósito:** os nomes das camadas dentro do PDF (são dados; na tela aparecem traduzidos), os carimbos e nomes criados pelo usuário e `PDFs_<marca>_<data>.zip`.
- **Regras novas do tradutor (3.50):** (1) frase com marca **com atributo** no meio (cor, link) é trocada inteira quando o dicionário tem exatamente o HTML dela, como o navegador devolve (`i18nRichAttr`; aspas duplas, atributo vazio com `=""` — ver `TROCA[3]` e `TROCA[5]` no `i18n-monta.py`); (2) bloco "rótulo + observação" (`Vazão<small>da ducha</small>`) sem tradução da frase inteira é traduzido **aos pedaços, só se todos os pedaços tiverem tradução** (`i18nPieces`); meia frase nunca; (3) outras janelas do programa entram com `i18nAdopt(doc)`: a calculadora solta e o relatório de impressão; (4) os dicionários vão embutidos em formato compacto (`"#"`: as chaves uma vez; cada idioma, só as traduções na mesma ordem).
- **Cuidado com chave genérica:** "{2} na folha {3}{4}" chegou a entrar e traduziu pedaço de frase da ajuda ("… iguais auf Blatt aberta"); foi retirada. Chave que é quase só `{n}` não entra.
- **Como conferir:** `tools/i18n-fonte.mjs en` (o que falta pelo código; o que sobra hoje é ruído: classes, fontes, XML, operadores de PDF, carimbos); `tools/i18n-fundo.mjs <idioma> [--botoes]` anda pela ajuda inteira e por todos os painéis (com `--botoes`, clica cada botão de cada painel, uns 7 min) e lista o que ficou com palavras em português e os pedidos sem tradução. Em 24/12, em inglês e alemão: só os carimbos e os títulos dentro das zonas `translate="no"`.
**Glossário usado:** folha = sheet/hoja/foglio/feuille/Blatt; planta = plan/plano/pianta/plan/Plan; camada = layer/capa/livello/calque/Ebene; carimbo = stamp/sello/timbro/tampon/Stempel; teclas no idioma (de: Strg, Umschalt, Entf, Eingabe; fr: Maj, Suppr, Entrée, Échap; es: Mayús, Supr, Intro; it: Maiusc, Canc, Invio).
**Cuidados:** o intervalo de folhas continua aceitando a palavra `fim` (as dicas traduzidas mantêm "18-fim"); nomes de camadas são dados do PDF e aparecem traduzidos só na tela; mudar um texto em português no código faz a tradução dele sumir até o dicionário ser atualizado (rodar a coleta com o idioma para ver o que falta).

### Reunião: segunda leva (3.47)

- **Mesma cor ao voltar:** a identidade do convidado (uid, cor, nome) fica no `localStorage`, por reunião (`eqp.meet.id.<código>`, limpas depois de 30 dias). Antes ficava só na aba (`sessionStorage`): fechar e abrir o link criava outro participante, com outra cor.
- **Trava por convidado:** `users/<uid>/mute: 1`, gravado pelo apresentador (a caneta ao lado do nome no painel). Vale junto com a caixinha geral (`meta.draw`).
- **Convidado entra em Mover** e anda pela folha por conta própria (`G.follow = false`, `G.cam`): arrastar, rodinha (vertical), Shift + rodinha (de lado), Ctrl + rodinha (zoom no ponto do mouse), botões − + e Folha inteira, pinça com dois dedos, botão do meio do mouse. **Seguir o apresentador** volta. Se o apresentador muda de folha, o convidado vai junto (a imagem que existe no serviço é só a da folha atual) e começa pela folha inteira. Fora da parte que o apresentador ampliou, a imagem é a da folha inteira (2000 px): ampliando muito por conta própria, fica menos nítida.
- **Ferramentas do convidado:** Caneta (fina 1,5 px, média 3 px, grossa 7 px na tela de quem risca), Formas (`t`: `l` linha, `a` seta, `r` retângulo, `o` elipse — só as duas pontas vão para o serviço; `MEET.drawPts` monta a linha), Some (`x: 1`: fica inteira 3 s, some em 1,5 s; quem riscou apaga do serviço; se ele saiu, o apresentador apaga depois de 9 s; não conta nem é gravada), Apontar, Apagar (toca nos **próprios** riscos, `MEET.hitStroke`) e Desfazer.
- **Limpar ▾** (menu): riscos dos convidados; só os de um convidado; **Tudo, incluindo os meus desenhos**. Pedido final (23/12, 21:50): "o dono da reunião pode escolher apagar o dos outros ou tudo, incluindo os seus desenhos". Os desenhos do apresentador não são riscos da reunião: são objetos do PDF. Ao abrir a reunião o editor guarda os números das anotações que já existem (`Engine annotIds` → `Meet.own0`); "Tudo" apaga os riscos do serviço e chama `deleteNewer(own0, MEET_OWN)`: sai, numa etapa só do histórico (um Desfazer traz de volta), o que foi criado depois e é desenho (`pen`, `ink`, `rect`, `cloud`, `arrow`, `highlight`). Texto, nota, carimbo e tudo o que já estava no PDF ficam.
- **Gravar no PDF:** formas vão como caneta com `smooth: false` (cantos vivos); a caneta que some não vai.
- **Minha sala:** código fixo em `prefs.meetRoom`; o link leva `&sala=1` e a página do convidado, em vez de dizer que a reunião não existe, espera ("aguardando") e entra sozinha quando o cabeçalho aparece. `prefs.meetMode` lembra a escolha. **Trocar o link da minha sala** sorteia outro código. Ao abrir a sala, restos de uma reunião não encerrada são apagados (só se houver cabeçalho: sem ele o serviço recusa a gravação).
- **Nome de quem riscou** (pedido das 21:54: "quando a pessoa desenha pode aparecer o nome da pessoa ao lado do ponto que parou de desenhar dentro de um retângulo por 2 segundos"): quando chega a marca de risco terminado (`MEET.endedBy`), o apresentador e os outros convidados mostram o nome num retângulo da cor do autor, ao lado do último ponto, por `MEET.TAG_MS` (2 s). Quem riscou não vê o próprio. A carga inicial da sessão não dispara etiquetas.
- **Corrigir o nome de um convidado** (pedido das 21:56: "o dono da reunião pode editar o nome das pessoas que estão entrando"): clicar no nome, no painel, abre a janela; grava `users/<uid>/name`. A página do convidado passa a usar o nome novo (só naquela reunião). O menu Limpar usa o nome de agora.
- Ainda não feito: ata da reunião; login anônimo e regras por papel; endereço curto; levar para as outras marcas.

### Salvar com senha (3.46)

- Menu da seta do Salvar › **Salvar com senha…** (`saveProtected` em `src/app/70_file.js`): pede a senha duas vezes, gera a cópia pelo mesmo caminho do Salvar como (`buildOutput({ password })` → `exportDoc`) e sugere o nome com `_protegido`. **Não vira o destino do Ctrl+S** (senão a gravação seguinte sairia sem senha por cima da cópia protegida).
- Motor (`exportDoc`, opção `password`): `encrypt=aes-256` com a mesma senha de abertura e de dono, todas as permissões liberadas. Conferido com `pdfinfo` e `qpdf` (AES-256, R = 6).
- **Senha aceita:** 4 a 64 caracteres visíveis do teclado sem acento, **sem espaço e sem vírgula** (`PASSWORD_OK`). A vírgula não pode porque as opções de gravação do MuPDF são separadas por vírgula; acento e espaço ficaram de fora para a senha ser digitada igual em qualquer leitor.
- Tirar a senha continua como era: abrir com a senha e salvar (o `exportDoc` sem `password` grava com `encrypt=none` quando o original pedia senha).
- Não feito: senha no Salvar em .zip, no Reduzir o tamanho e no Extrair folhas; restrições sem senha de abertura (só impedir impressão ou cópia).

### Reunião: desenhar junto (3.45)

**23/12/2026, 10:24 — o usuário criou o projeto Firebase `equiper-studio-reuniao` e mandou o endereço do banco: `https://equiper-studio-reuniao-default-rtdb.firebaseio.com` (Realtime Database, us-central1). Já está em `brands/brands.mjs`. Ainda NÃO confirmado: se ele colou as regras abaixo, e o funcionamento contra o serviço real (daqui a rede não chega ao firebaseio.com).**

Só na versão interna (`meet` em `brands/brands.mjs`). **Primeira etapa pronta e testada aqui dentro; ainda não rodou contra o Firebase de verdade** (daqui a rede não alcança o Firebase; o que roda nos testes é um servidor que o imita).

**O que falta para funcionar entre dois computadores (depende do usuário):**
1. Criar um projeto Firebase só para isto (sugestão: `equiper-studio-reuniao`), **separado** do "Projeto Equiper" (painel) e do `equiperservico` (app de serviços) — nenhum convidado deve chegar perto desses dados.
2. Nele, criar o **Realtime Database** (pode começar em modo bloqueado) e colar as regras abaixo.
3. Mandar o endereço do banco (termina em `firebaseio.com` ou `firebasedatabase.app`); ele entra em `brands/brands.mjs` → `equiper.meet.db`. Com `db` vazio, o botão Reunião só avisa que o serviço não foi configurado.
4. Para eu testar daqui contra o serviço real, o usuário precisa liberar o domínio do banco nas capacidades de rede da conta (claude.ai › Configurações › Capacidades); senão o primeiro teste real é ele quem faz (dois navegadores).

**Regras do Realtime Database (colar em Regras):**
```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "r": {
      "$code": {
        ".read": "$code.length >= 20",
        "meta": {
          ".write": "$code.length >= 20",
          ".validate": "newData.hasChildren(['v', 'host'])"
        },
        "$other": {
          ".write": "$code.length >= 20 && root.child('r').child($code).child('meta').exists()"
        }
      }
    }
  }
}
```
O que elas fazem: ninguém lista as sessões; quem tem o código (20 letras sorteadas, no link) lê e grava **dentro** daquela sessão; só se grava enquanto o cabeçalho (`meta`) existe; apagar a sessão inteira de uma vez é recusado (por isso o programa apaga por partes e o `meta` por último); um `meta` sem `v` e `host` é recusado (não nasce sessão fantasma). **Limite conhecido desta etapa:** não há login — um convidado mal-intencionado, com o link, consegue bagunçar a sessão (apagar riscos dos outros, trocar a imagem que os outros veem). Ele não toca no PDF nem na tela do apresentador. Travar o desenho e tirar convidado valem para quem usa a página normal. Próxima etapa prevista: entrada anônima do Firebase (Authentication) e regras por papel.

**Como funciona**
- `src/meet.js` (`MEET`): núcleo comum ao editor e à página do convidado — código da sessão, traços (pontos em **pt da folha**, uma casa decimal, em pedaços `k/c000…`), cópia local dos dados (`room()`), canal `firebase` (API REST: gravações por `fetch` com `x-http-method-override`, que não dispara a pergunta de permissão do navegador; leitura por `EventSource`; fila por caminho em que vale a gravação mais nova) e canal `local` (`BroadcastChannel`, abas do mesmo navegador: testes e demonstração).
- Árvore de uma sessão em `/r/<código>`: `meta` (título, apresentador, `draw`, batida `hb`, `end`), `view` (folha, tamanho, parte visível, ou `pause`), `img` (folha inteira, ~2000 px, WebP), `det` (detalhe da parte visível com 15 % de folga, quando o apresentador amplia), `users/<uid>` (nome, cor, batida, apontador, `out`), `strokes/p<folha>/<sid>`.
- `src/app/79_reuniao.js` (apresentador): `meetInit`, `meetAsk`/`meetStart`, publica vista (120 ms), imagem (quando muda a folha ou o `Doc.rev`) e detalhe (450 ms depois de parar); mostra riscos e apontadores no grupo `meet` da camada de cima de cada folha; painel `#meetPanel`; `meetEnd` → `meetKeep` (`Engine.call("addPens", …)`: todos os riscos numa etapa só do histórico, camada "Reunião") → `meetStop` (apaga do serviço). A sessão é da aba em que abriu (`Meet.tab`): noutra aba, pausa; aba fechada, acaba. Se o programa fechar com a sessão aberta, tenta apagar (`sendBeacon`) e, de qualquer jeito, apaga na próxima abertura (`prefs meetLast`).
- `src/reuniao/` (convidado): `index.template.html` + `guest.css` + `guest.js`, montados com o `meet.js` num arquivo só em `dist/reuniao/index.html` (44 KB, sem o motor de PDF). Link: `…/editor-pdf-interno/reuniao/?s=<código>`. O service worker do editor ignora `/reuniao/`. A identidade do convidado fica no `sessionStorage` (recarregar não cria outro participante); o nome, no `localStorage`.
- Só para testes: `?teste&meet=local` e `?teste&meetdb=http://localhost:9911` no editor; `canal=local` e `db=http://localhost:…` na página do convidado (o `db` só aceita `localhost`).
- A espessura do risco é a que dá ~3 px na tela de quem riscou, guardada em pt da folha.

**Ainda não feito (ideias combinadas com o usuário):** ata da reunião (folha com quem marcou o quê); convidado navegar/ampliar por conta própria; apagar só os riscos de uma pessoa; login anônimo e regras por papel; endereço curto para o link; levar para as outras marcas.

**Testes:** `node test/meet.test.mjs` (núcleo, canal local e canal Firebase contra `test/fake-rtdb.mjs`) e tela `t44`.

### Ícone do programa instalado (3.44)

- O navegador guarda o ícone na hora de instalar. Depois, **só troca quando o endereço (`src`) do ícone muda no manifesto** (Chrome 144 em diante; antes disso o Chrome de computador nem trocava). Trocar a imagem mantendo o nome do arquivo não atualiza ninguém — foi o que aconteceu com o ícone "Professional" da 3.38.
- Por isso o `build.mjs` renomeia, em cada montagem, `icons/icon-192.png`, `icon-512.png` e `icon-maskable-512.png` para `icon-192-<8 letras do sha1>.png` etc. e troca o nome no `index.html`, nos dois manifestos e no `sw.js`. **Nas fontes (`static/`, `brands/<id>/static/`) os nomes continuam os de sempre.** Imagem igual → nome igual (o navegador nem percebe); imagem nova → nome novo.
- Mudança grande de imagem (mais de 10 % dos pontos) não é aplicada sozinha: o usuário aceita em ⋮ (três pontinhos da janela do programa) › revisar a atualização do app. Mudança pequena entra sozinha.
- No repositório os ícones antigos ficam (a publicação nunca apaga): quem ainda não atualizou continua achando o arquivo.
- Não testei no Windows de verdade (só a montagem e a página); a regra vem da documentação do Chrome ("A better way to update your web apps", Chrome 144).

### Recentes e dados guardados (3.44)

- A lista de recentes fica no IndexedDB `BRAND.db`, tabela `recents` (com o `FileSystemFileHandle` de cada arquivo); as preferências, no `localStorage` com o prefixo `BRAND.p`. **A interna e a de amigos usam o mesmo banco e o mesmo prefixo** (mesma lista nas duas).
- Atualizar o programa (botão Atualizar: o service worker baixa de novo os arquivos e a página recarrega) **não mexe** nesses dados — conferido em teste (`t43`). O que apaga: o "limpar" da própria lista, desligar "Lembrar os arquivos abertos recentemente", limpar os dados de navegação, ou desinstalar o programa marcando a opção de limpar os dados do site.
- O usuário relatou a lista sumindo "quando o programa é atualizado" e eu não reproduzi. Proteções que entraram: (a) `storageKeep()` (`00_util.js`) pede `navigator.storage.persist()` ao abrir, ao instalar e ao guardar um recente — sem isso o navegador pode apagar por conta própria; o estado aparece em Configurações › Outros (`Keep.state`); (b) clicar num recente e não dar a permissão de leitura apagava o item (`getFile()` sem permissão dá erro e era lido como "arquivo sumiu") — agora só sai o que dá `NotFoundError`.
- Se voltar a acontecer: perguntar se a lista sumiu sozinha ou depois de desinstalar/reinstalar, e olhar Configurações › Outros (guarda permanente confirmada ou não).

### Ducha higiênica: água cruzando (3.43)

Só na versão interna. É a **Simulação 3** da Água quente: uma **demonstração pronta**, que não usa a planta e não grava nada no PDF. As três simulações são independentes (nenhuma tira a outra).

**O que mostra.** Parede de banheiro em esquema: aquecedor a gás (ou boiler), tubo de quente por cima, tubo de fria por baixo, lavatório com torneira de fria, bacia com ducha higiênica de misturador (registros Q e F na parede + gatilho na mangueira) e chuveiro com misturador (registros já ajustados para o banho a 38 °C). Com Q e F abertos e o gatilho solto, o misturador liga os dois tubos:
- **1 · Fria passando para a quente** — chuveiro aberto: parte da água chega ao tubo de quente pelo misturador, sem passar pelo aquecedor; o banho esfria e a pessoa reclama ("Esfriou!"; abaixo de 33 °C sai do chuveiro).
- **2 · Quente passando para a fria** — torneira de fria aberta: a água quente entra no tubo de fria e sai morna na torneira.
- **Fechar os registros** — o conserto; basta um dos dois fechado.
- Pressões diferentes na quente e na fria (em "Pressões e temperaturas"): passa o tempo todo, mesmo com tudo fechado.

**Modelo (`src/aqua.js`, `makeCross(par)`)**
- Rede de 12 trechos e 7 nós (`A` `B` tês da quente, `C` `D` `E` tês da fria, `M` corpo do misturador, `Y` misturador do chuveiro); `SH`, `SC` e `ATM` têm pressão fixa. Trechos: `h1 h2` (quente), `c1 c2 c3` (fria), `hg cg` (ramais do misturador, com os registros), `g` (mangueira e gatilho), `hd cd` (ramais do chuveiro), `d` (subida e chuveiro), `cl` (lavatório).
- `network(ctl)`: pressões nos nós pelo método da teoria linear (condutância = vazão ÷ perda, média com a vazão anterior, até 120 voltas). Perda de cada trecho: `a·q^1,75` (tubo, Fair-Whipple-Hsiao + 30 %) `+ b·q²` (aquecedor, registros, saídas). Vazão em L/s, positiva de `u` para `v`.
- `flow.cross = { dir, lpm }`: `dir = 1` fria → quente (o ramal `hg` anda ao contrário), `dir = -1` quente → fria (o `cg` anda ao contrário).
- Temperatura: cada trecho guarda "pistões" `{v, T}` do começo ao fim; `advance(dt)` empurra a água no sentido da vazão, com a temperatura do nó de onde ela vem (mistura das que chegam). `steady` = temperaturas de regime; `out` = o que sai agora no chuveiro, na torneira e no gatilho.
- `comfort()`: acha a abertura dos registros do chuveiro que dá `tBath` com a ducha higiênica fechada (é "como a pessoa deixou"); depois eles não mudam.
- **Perdas admitidas (`CROSS_K`) — foram escolhidas por mim, o usuário ainda não conferiu:** aquecedor a gás 0,02 mca/(L/min)² (≈ 8 mca a 20 L/min), boiler 0,002; cada registro de ½" do misturador passa 17 L/min com 10 mca; 8 m de tubo 28 até o banheiro na quente e 6 m de 22 na fria; mangueira de 8 mm. Não considera a vazão mínima para o aquecedor a gás acender, nem a água esfriando no tubo. Com os valores de partida (12 mca, 50/22 °C, aquecedor a gás): 2,4 L/min de fria → quente, banho de 38 para 34,5 °C; 1,1 L/min de quente → fria, torneira a 26,7 °C. Com boiler entra bem menos fria (banho a 37 °C).
- Dados (`CROSS_DEF`): `src, pH, pC, Th, Tc, qDuc, qTap, qHig, pRef, tBath, tMin, tMax`. Geometria do esquema em `CROSS_G` (metros na parede).

**Tela (`src/app/74_aguaquente_cruza.js`)** — fora das versões sem Água quente (`AGUA_FILES` no `build.mjs`).
- `aqCrossOpen()`; estado em `AqCrz`; os dados ficam em `AqCrzPar` enquanto o programa está aberto (na primeira vez, pega pressão, água fria e aquecimento da Água quente da folha, se houver).
- `aqCrzPreset("fq" | "qf" | "ok" | "zero")`, `aqCrzToggle(k)` com `k` = `gq gf trig duc tap`; clique no desenho usa `AqCrz.hits`.
- `aqCrzState()` = título e explicação do que está acontecendo (é o texto que o cliente lê).
- Entrada: `aqCrossSec()` em `71_aguaquente.js`, no fim das abas Desenhar e Dados e resultado.

**Testes**: `test/aqua.test.mjs`, seção "ducha higiênica: água cruzando entre quente e fria (3.43)"; tela `t42`.

**Ideia do usuário para depois:** o programa virar uma "plataforma de ensino" (outras demonstrações prontas). Ele também tinha a opção de desenhar a água fria na planta; não pediu.

### Várias fontes e aquecedor ligado ao boiler (3.42)

Só na versão interna. **É demonstração para o cliente; não há dimensionamento** (o usuário pediu e cancelou potência/tamanho do boiler — isso fica no ERP).

**Regra: o desenho define o arranjo.** Não existe campo "série/paralelo". O aquecedor é um equipamento separado na planta, ligado ao boiler por tubos:

| Desenho | O programa entende | Quem alimenta os pontos |
|---|---|---|
| fontes sem tubo entre elas | sistemas separados | cada ponto, a fonte de onde vem o tubo dele |
| 1 tubo aquecedor–boiler, pontos saindo do boiler | em série, **antes** (`antes`) | boiler |
| 1 tubo boiler–aquecedor, pontos saindo do aquecedor | em série, **depois** (`depois`) | aquecedor (saída = a maior das duas temperaturas; vale a demora de acender) |
| 2 tubos entre boiler e aquecedor (+ bomba num deles) | em **paralelo**, apoio a gás (`paralelo`) | boiler |
| os dois alimentam pontos | `serie`; três fontes ou mais ligadas | `varios` |

**Modelo (`src/aqua.js`, `analyze`)**
- *porta*: ponta de tubo em cima de uma fonte; *ligação* (`res.links`): cadeia de tubos entre duas fontes sem ponto de uso nem derivação no meio (`{a, b, steps, pump}`); *planta*: fontes unidas por ligações.
- Para cada fonte roda um caminho mais curto pelos tubos de serviço (sem as ligações); cada ponto fica com a fonte mais perto (`pt.sys`). `res.systems[]` = `{ i, source, mates, pump, ring, ringNote, issues, loop, short, plant, boiler, tOut, Tring, ringEdges }`; `plant = { kind, boiler, heater, flows:[{dir:"serie"|"vai"|"volta", steps}], pump }`.
- Os campos de cima (`res.source`, `res.pump`, `res.ring`, `res.loop`, `res.short`, `res.plant`, `res.tOut`, `res.Tring`) continuam existindo e valem para o sistema principal (o que tem mais pontos). `AQUA.sysOf(an, ponto)` devolve o sistema de um ponto; `res.edgeSys` diz de que sistema é cada trecho.
- Anel de conforto, bomba, tempo da volta e "retorno ligado em dois pontos" são por sistema. A bomba em cima de uma ligação é a bomba da planta (não a de conforto). Paralelo sem bomba gera o aviso "Falta a bomba no circuito entre o boiler e o aquecedor…".
- `makeSim` usa a fonte e a temperatura do sistema do ponto; `makeField` guarda em cada trecho `Ts`, `sys`, `link`; `results` põe `r.sys` em cada ponto e esconde "boiler mínimo" quando o arranjo é `antes` ou `paralelo`.

**Telas**
- `71_aguaquente.js`: `aqPlantTxt(sys)` → título e explicação de cada arranjo (é o texto que o cliente lê; mexer com cuidado); Dados e resultado ganha a linha **Alimentada por** (quando há mais de um sistema ou uma planta) e o quadro do arranjo.
- `72_aguaquente_apres.js`: `aqPresSys()` = sistema da ducha em teste; a circulação de conforto, o cinza da bomba e os avisos são do sistema; passada "3b" desenha as ligações com setas andando — **em série só com a ducha daquele sistema aberta; em paralelo o tempo todo, se houver bomba** — e escreve a temperatura da água que passa no trecho; etiqueta "aquecedor ligado / em espera" em cima do aquecedor; o quadro mostra o texto do arranjo (`.aqp-plant`).
- `window.EQP.AQUA` existe só no modo `?teste` (os testes de tela usam).

**Testes**: `test/aqua.test.mjs`, seção "várias fontes e aquecedor ligado ao boiler (3.42)"; tela `t41`.

### Água quente e circulação (3.30)
- **Pedido (20/12/2026):** desenhar a tubulação saindo do aquecedor/boiler e o retorno, e mostrar ao cliente, **durante a apresentação** (não é para enviar), a água quente andando e esfriando no tubo, para ele entender a circulação de conforto. Dados: vazão do chuveiro, pressão do apartamento sem pressurização (andares acima × 3 mca) e com pressurizador, bitola de cada trecho (ex.: 28 do aquecedor e no teto, 28 até o lavatório e 22 até a ducha), material CPVC ou PPR. Pediu também os aquecedores, o boiler (vertical ou horizontal) e a bomba de circulação junto, para a simulação.
- **Geometria e simulação** em `src/aqua.js` (global `AQUA`; como o `plan.js`, vai na frente do motor e do app no `build.mjs` e é `require`-ável nos testes). Modelo `{v, mpp, pipes:[{id, role: ida|ret, mat: cpvc|ppr20|ppr25, d, ins, pts}], eq:[{id, type, p, rot, …dados}], par:{pRef, floors, mcaFloor, pPress, tAmb, tHot, hours}, st:{labels, size}}` em pt da folha.
- **Tubos:** CPVC Tigre Aquatherm 15–54 (diâmetro externo e parede da tabela da Tigre); PPR PN 20 (SDR 7,4) e PN 25 (SDR 6) 20–63. `equiv()` troca para a bitola do outro material com o diâmetro interno mais parecido (28 CPVC ↔ 32 PPR, 22 → 25).
- **Equipamentos:** símbolos desenhados em vetor. Aquecedor e boilers em **tamanho real** na escala da folha (`real` em `EQ`: aquecedor Rinnai normal/grande; boilers da linha Solis pelo volume); bomba e pontos de uso em tamanho fixo no papel (× `st.size`): aquecedor, boilerV, boilerH, bomba; pontos de uso ducha, lavatório, pia, banheira (vazão própria). Um tubo liga num equipamento quando um canto do tubo cai dentro do símbolo, ou o símbolo cai em cima do meio do tubo (o trecho é cortado ali). As etiquetas dos equipamentos procuram um lado sem tubo (embaixo, direita, em cima, esquerda).
- **Rede (`analyze`):** nós nos cantos dos tubos (cortes em T e nos equipamentos), Dijkstra pela ida da fonte (boiler de preferência; senão o aquecedor) até cada ponto de uso. Anel de circulação = caminho da fonte até onde o retorno sai da ida (o retorno tem de voltar à fonte e ter a bomba em cima). Trecho morto = parte do caminho depois do anel.
- **Física:** vazão = q0·√(P_sobra/pRef), com perda de carga Fair-Whipple-Hsiao (plástico) +30% das conexões, resolvida por bisseção. Água dividida em fatias de volume igual; com o chuveiro aberto, cada passo empurra uma fatia (sem difusão numérica) e cada fatia troca calor água↔parede (Dittus-Boelter) e parede↔ar (h = 10 W/m²K; CPVC 0,14 e PPR 0,24 W/m·K; isolamento de 10 mm, 0,036). Parado, esfria a partir da temperatura da fonte. Com circulação, o anel fica na média entre a fonte e a temperatura em que a bomba religa. Aquecedor de passagem sem boiler soma o tempo de acender. `results()` dá os 4 cenários, velocidades e minutos de banho do boiler.
- **Motor:** objeto `kind: "aq"` (Stamp com aparência própria, cores, camada "Água quente"), um por folha, como o croqui. `updateObject(…, {m})`; circuito vazio sai da folha.
- **App:** `src/app/71_aguaquente.js` (abas Desenhar e Dados e resultado; modos Equipamentos, Tubos, Editar; trocar a bitola no meio do tubo começa um trecho novo no último ponto) e `src/app/72_aguaquente_apres.js` (apresentação: esconde as barras, enquadra o circuito — se a rolagem não alcança, desloca a folha com `transform` —, esconde o desenho do PDF e redesenha tudo num canvas por cima: tubos na cor da temperatura, setinhas andando, símbolos e etiquetas maiores; quadro com cronômetro, temperatura no ponto, água jogada fora e comparação; Espaço abre/pausa, Esc sai).
- **Salvar:** o desenho vai para o PDF; para continuar editando ou apresentar depois de reabrir, é preciso salvar com "Manter textos e marcações editáveis" (achatado, os dados da simulação não voltam).
- **Pontos de uso numerados (3.33):** pedido de 20/12: "quando inserirmos uma ducha ela precisa entrar numerada, 1, 2, 3… quando abrimos a ficha temos que poder fazer o teste com cada uma, escolhendo" e "um botão esfriar água no tubo".
  - `e.n` em cada ponto de uso (numeração por tipo: Ducha 1, 2…, Lavatório 1…). `norm()` dá número a quem não tem ou repete (o menor livre), então circuitos antigos ganham números ao abrir. `eqName(e, long)` monta o nome; `nextNum(m, type)` dá o próximo livre (usado ao colocar, `aqPlaceExtra(type, i)`). Em Editar, o campo **Número** troca com o outro do mesmo tipo que já tinha o número (`aqSetNum`).
  - **Testar:** `Aq.point` guarda o id do ponto escolhido (só na sessão). Em Dados e resultado, os botões "Testar" mostram só o quadro do ponto escolhido e o botão vira "Apresentar ao cliente · Ducha N". A apresentação começa nele; os botões "Testar" ficam no alto do quadro da direita e a troca volta para o painel (`aqTestIdx`).
  - **Esfriar a água no tubo** (`aqPresCool`, substitui o "Ver esfriando"): fecha o chuveiro e, em 5 s, esfria a água que está no tubo até o tempo de "Tubo parado há" (0 vira 2 h) com `sim.cool()` em pedaços; antes de abrir o chuveiro, parte de logo depois de um banho. No fim refaz o cenário (`aqPresRebuild`) para testar de novo. Enquanto esfria, "Abrir o chuveiro" fica desabilitado.
- **Água dos tubos entre duchas (3.34):** pedido de 20/12: "quando clicamos em outra ducha ele não pode tirar a água quente do tubo, por isto eu pedi o botão esfriar a água do tubo". `AQUA.makeField(m, an)` guarda a água e a parede de cada trecho de ida da rede em amostras de ~2 cm (`reset(h)`, `hold(Tring)`, `cool(seg, circ)`, `link(sim, pt)`, `load(sim)`, `store(sim)`; os trechos do caminho levam `pc.ed`, o índice da aresta). Na apresentação, `aqPresLoad()` substitui o antigo `aqPresRebuild()`: trocar de ducha, de circulação ou de pressurização guarda a simulação atual nos tubos e começa a nova do que está lá (o tronco quente faz a outra ducha esquentar antes). Só o **Esfriar** esfria (todos os tubos, `field.cool`). "Tubo parado há" refaz os tubos só enquanto nenhum chuveiro foi aberto (`P.fresh`); depois de um banho vira "Ao esfriar: X parado". Depois de "chegou", Abrir o chuveiro de novo começa da água quente que ficou. Os tempos de referência do quadro (sem/com circulação) continuam com o tubo parado há X h (`aqPresTimes`); a linha "a água quente vai levar" é a do estado atual.
- **Escala única do PDF (3.31 e 3.37).** A escala mora em `areasState().scale` (por aba, na memória): `null` = lida da folha ("ESC.: 1/50"); `{kind:"scale", denom}` = escolhida; `{kind:"cal", mpp, label, page, ratio}` = calibrada. `areaMpp(i)` dá metros por ponto da folha. Quem muda a escala chama `areasScaleChanged(antes, msg)`, que refaz o que está em escala: medidas e textos do Medir, equipamentos dos Carimbos, **croqui** (`kind "plan"`: `m.mpp` novo, fica no lugar) e circuito de água quente (`kind "aq"`). Calibram e escolhem a escala: Medir, Croqui (3.37: `planSetDocScale`, `planCalStart/Hover/Click`, aviso quando o croqui e o Medir estão em escalas diferentes) e Água quente (`aqSetDocScale`). A calibração não fica no PDF sozinha: fica guardada no croqui e no circuito (`m.scale = { src, cal }`, `docScaleMark`) e volta a valer ao entrar no Medir, nos Carimbos, no Croqui ou na Água quente (`docScaleAdopt`, só se o documento ainda não tem escala escolhida nem medidas). Escala apenas escolhida (não calibrada) não é readotada ao reabrir, de propósito: num PDF de várias folhas ela passaria por cima da escala escrita nas outras. A preferência antiga `PlanCfg.denom` (escala própria do croqui) foi apagada.
- **Reduzir o tamanho do PDF (3.37, todas as marcas).** Pedido: assinar no Gov.br exige até 10 MB. Menu da seta do Salvar › "Reduzir o tamanho do PDF…" (`saveReduced` em `70_file.js`). No motor (`engine.js`): `shrinkInfo` (tem assinatura digital? avisa que reduzir invalida), `shrinkStart` (roda o `exportDoc` como no Salvar e guarda os bytes), `shrinkStep({ step })` (uma tentativa; guarda a menor), `shrinkTake`, `shrinkCancel`. `shrinkOnce(bytes, step)`: sem `step` só regrava (`garbage=deduplicate,compress,compress-fonts,compress-images,objstms` + `subsetFonts`); com `step = { dpi, q, requant }` acha cada imagem (objetos `/Subtype /Image`), mede o tamanho dela na folha rodando as páginas num `Device` que só anota `fillImage` (casa pelo ponteiro da imagem; se não achar, por largura×altura), diminui com `DrawDevice` até `dpi` e grava JPEG de qualidade `q` **no mesmo objeto** (mantém `SMask`, `Mask`, `OC`). Não mexe em: 1 bit, máscaras, cor transparente por faixa (`/Mask` em lista), CMYK e outras cores especiais, imagens pequenas (< 200×200 ou < 12 KB), as que não diminuiriam 10%. Cada degrau parte sempre do original (não regrava JPEG em cima de JPEG). Degraus em `SHRINK_STEPS`: 300/85, 220/80, 150/75, 120/68, 96/60, 72/50 (os quatro últimos regravam também JPEG que não precisa diminuir); para no primeiro que cabe. Limite em bytes = MB × 1.000.000 × 0,97 (`shrinkLimit`), para servir a quem conta MB de um jeito ou de outro. O resultado aparece numa janela (antes → depois, o que foi feito) e só então se salva — o clique nessa janela também é o que permite ao navegador abrir o "Salvar como" depois de um processamento demorado. Não rasteriza folhas: PDF pesado só de desenho em linha recebe o aviso para dividir em Extrair folhas. Não foi testado com os arquivos reais do pedido (10,2, 11 e 12,4 MB), só com laudo de fotos montado para o teste.
- **Simulação do banheiro (3.35).** Pedido de 21/12: traçar o trajeto no banheiro para saber a distância do registro até a ducha e abrir uma janela para simular a partir dos registros, mantendo pressão e pressurizador; opções: registro único ou duplos; Y misturador perto dos registros ou solução Equiper (quente e fria separadas, Y perto da ducha); ducha de parede (alimentada por baixo: sai do misturador a 0,90 m, horizontal a 1,20 m, sobe até a ducha a 2,10 m) ou de teto (dois joelhos de 45° subindo e um de 90° para baixo, para não pingar); controle dos registros; o objetivo é ver o tempo entre a mudança de temperatura e a chegada dessa água na ducha; cores não realistas (a mudança tem que aparecer); pessoa genérica que sai de baixo da ducha e reclama (abaixo de 33 °C e acima de 44 °C; 36 a 40 °C confortável); jato proporcional à vazão (abaixo de 12 L/min baixa, 12 a 20 boa, 20 a 30 muito boa, acima de 30 excelente).
  - **Modelo (`aqua.js`):** o trajeto é um tubo de `role: "ban"` em `m.pipes` (número `n`, opções em `bath` = `DEF_BATH`: `reg` unico/duplo, `mix` reg/eqp, `duc` parede/teto, `hMix`, `hRun`, `hDuc`, `hTeto`, `q` e `tq`; 0 = automático). `norm()` numera e completa; `analyze()` tira os `ban` da rede (não mudam a espera da água quente nem aparecem na apresentação do circuito), menos quando são o único tubo que chega na ducha (ver "duas simulações" abaixo); `geom()` desenha pontilhado verde com o "R" no registro e a etiqueta "Banheiro N · X m". `par.tMin`/`par.tMax` (33/44) são os limites da pessoa.
  - `bathInfo(m, id)` (distância na escala, ducha na ponta, vazão dela ou 12 L/min, água quente = a do boiler/aquecedor ou 50 °C, fria = `par.tAmb`), `bathGeom(cfg, D)` (desenho em vista, em metros: chegadas, registros, ramais separados, Y, tubo misturado, ducha), `makeBath(m, id)` (simulação: `comfort(38)`, `set(ctl, press)`, `mark()`, `advance(s)`, `flow`), `bathColor(T)`, `flowRating(lpm)`, `bathFeel(T, par)`.
  - **Y invertido entre os registros** (correção pedida em 21/12: "entre os registros tem que ser um Y invertido e não um tê; é um detalhe mas é importante"): com registros duplos e Y nos registros, os registros ficam a `hMix` (0,90 m) e as duas pernas sobem a 45° até o Y, 18 cm acima e no meio (`g.y`); dele sai o tubo com a mistura. Nunca desenhar a junção como tê (pernas horizontais de topo).
  - **Pessoa:** fria demais, sai de lado tremendo, azulada, com o balão "Tá fria!"; quente demais, sai avermelhada **com os braços para cima** (pedido de 21/12) e o balão "Tá quente demais!"; de 36 a 40 °C, embaixo da ducha com a notinha ♪.
  - **Versões antigas do motor** (amigos 3.32 e as outras marcas) não conhecem `role: "ban"`: o PDF abre com o desenho já gravado; se o motor antigo redesenhar o circuito (mudança de escala pelo Medir), o trajeto sai como tubo de ida vermelho até o arquivo ser mexido de novo na interna. Os dados (`role`, `bath`) não se perdem. Ao atualizar a versão para amigos, isso se resolve sozinho.
  - **Hidráulica simplificada:** ducha com K = q0/√pRef; cada registro com K = 3 × K da ducha × abertura^1,5 (`VALVE_K`); quente e fria em paralelo, com a mesma pressão do apartamento; perda de carga do tubo (Fair-Whipple-Hsiao +30%) no trecho misturado e, na solução Equiper, nos dois ramais. Fração de quente = Kq/(Kq+Kf). Não entram: perdas até os registros, desnível e curva real de um registro (é didático, não dimensiona).
  - **Atraso:** a mistura entra no Y e anda em fatias (as mesmas `makeSlots`/`exchange` da água quente) até a ducha; `mark()` (ao soltar o controle) cria a marca que o cronômetro acompanha; chega em volume misturado ÷ vazão. Com Y nos registros o tubo misturado é o trajeto todo; na solução Equiper são uns 0,5 m (parede: Y 22 cm abaixo da ducha; teto: Y antes dos joelhos).
  - **São duas simulações distintas e uma não pode tirar a outra** (relato de 21/12, com a 3.35 no ar: "A simulação que existia antes sumiu e não pode. São duas simulações distintas: o tempo de chegada da água do aquecimento até o chuveiro e essa segunda, com o tempo depois de ajustes de temperatura"). Na 3.35 o banheiro era a terceira opção de Tubos (Ida / Retorno / Banheiro) e a escolha ficava guardada: os tubos desenhados depois saíam como trajeto de banheiro, sem tubo de ida, e a espera pela água quente e o Apresentar sumiam. Desde a 3.36: (a) Tubos voltou a ter só Ida e Retorno (`AqCfg.role` nunca é "ban"; ao carregar as preferências vira "ida"); (b) o trajeto do banheiro começa pelo botão **Traçar o trajeto de um banheiro** da seção "Simulação 2 · Banheiro" (`aqBanStart`, estado passageiro `Aq.ban`; Esc ou Cancelar saem; ao terminar volta para Editar com o trajeto escolhido); (c) as seções do painel têm nome: "Simulação 1 · Espera pela água quente" e "Simulação 2 · Banheiro", as duas sempre visíveis; (d) em `analyze()`, se a ducha da ponta do trajeto não está em cima de um tubo de ida (a ida foi desenhada só até o registro), o trajeto entra na rede como trecho final da ida (`pipe.ban = true`), para a Simulação 1 continuar existindo; com a ida chegando na ducha ele fica fora. Regra para o futuro: nada da Simulação 2 pode mudar o jeito de desenhar ou os resultados da Simulação 1.
  - **Janela (`73_aguaquente_banho.js`, `AqBan`, fora do build da versão para amigos):** `aqBathOpen(i, id)` a partir de Editar (trajeto escolhido) e da seção **Simulação 2 · Banheiro** (Desenhar e Dados e resultado). Tela inteira sem pedir tela cheia; quadro com as três opções, cronômetro, temperatura, vazão e nota, pressão, água misturada no tubo e "Medidas e temperaturas"; barra com os registros (quente/fria ou abertura/temperatura), pressurização e Recomeçar. Mudou opção/medida → `aqBanChange` refaz a simulação com os registros como estavam; ao fechar (Esc), se algo mudou, grava no circuito (um passo do Desfazer). Para os testes: `window.__aqBan` (só com `?teste`).
- **Dividir um tubo (3.35).** Pedido de 21/12: "quando marco uma tubulação e clico nela para editar eu tenho que poder acrescentar uns pontos para dividir a tubulação e poder mudar o diâmetro de parte da tubulação". Cada tubo do modelo tem uma bitola só, então mudar a bitola de uma parte = dividir. `AQUA.splitPipe(m, id, p)` troca o tubo por dois (até o ponto / dali em diante, iguais ao original; num canto divide no canto; na ponta ou num trajeto de banheiro devolve null). No painel (Editar, tubo escolhido): botão **Dividir o tubo num ponto** liga `Aq.split` (fica ligado até Esc, para vários pontos; mostra "dividir aqui" em cima do tubo, `aqSplitTarget` encaixa em equipamento/canto que esteja sobre o tubo e prefere o tubo escolhido); **dois cliques** num tubo em Editar dividem direto (`Tools.agua.dblclick` → `aqSplitAt`). O trecho de depois do ponto fica escolhido (o caso comum: 28 até o lavatório e 22 dali até a ducha). Um passo do Desfazer por divisão; não há "juntar" (use o Desfazer ou iguale as bitolas).
- **Etiqueta "água quente chegando" (correção na 3.35).** Relato de 21/12: ao passar da Ducha 1 para a Ducha 2 o tempo saiu certo, mas o texto que acompanha a água "saiu do aquecedor, do lugar errado". A etiqueta procurava a primeira água quente a partir da fonte; com aquecedor a gás, enquanto ele acende (`delay`) entra água fria na fonte, e a etiqueta só aparecia depois, colada no aquecedor. Agora ela marca a última fatia quente antes da água fria que ainda está no fim do tubo (a frente que chega primeiro na ducha) e mostra a temperatura dessa água (`P.frontAt`, exposto em `window.__aqPres` com `?teste`). A água fria que o aquecedor manda enquanto acende continua na simulação.
- Testes: `test/aqua.test.mjs` (rede, física, simulação, desenho, numeração, água entre duchas, banheiro, dividir tubo), seção "água quente" em `test/engine.test.mjs`, `testes-tela/t31.mjs`, `testes-tela/t33.mjs` (numeração, Testar, Esfriar), `testes-tela/t35.mjs` (simulação do banheiro), `testes-tela/t36.mjs` (dividir tubo e etiqueta da água quente).

