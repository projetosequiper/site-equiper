// Marcas do editor: o mesmo programa sai com o visual de cada empresa (node build.mjs monta todas).
// p: prefixo dos dados guardados no navegador (não mude depois de publicado: as assinaturas e preferências ficam nele).
export const BRANDS = {
  // Editor da Equiper, de uso interno, com tudo (inclusive a Água quente). Publicado em editor-pdf-interno/ desde a 3.32.
  // w: prefixo das janelas (caixa de entrada, canais); diferente do da versão para amigos, para as duas não trocarem PDFs entre si
  // num computador que tenha as duas instaladas. Os dados (p, db) são os mesmos: assinaturas e preferências continuam.
  equiper: {
    id: "equiper", out: "dist", p: "eqp", w: "eqpi", db: "equiper-editor-pdf",
    // Reunião (convidados desenham na folha): só nesta versão. `db` = endereço do Realtime Database do projeto Firebase das
    // reuniões (vazio = ainda não configurado: o botão avisa e não abre sessão). `promo` = para onde a página do convidado convida.
    meet: { db: "https://equiper-studio-reuniao-default-rtdb.firebaseio.com", promo: "https://www.equiper.com.br/editor-pdf/", promoName: "Equiper Studio" },
    short: "Equiper", company: "Equiper Engenharia", theme: "#000000", name: "Equiper Studio Pro", product: "Equiper Studio Pro",
    header: '<img class="mark" src="brand/mark.png" width="30" height="30" alt=""><span class="wordmark">equiper <span class="wm-sub">studio pro</span></span>',
    logo: { src: "brand/logo.jpg", w: 150, h: 138 }, appIcon: "brand/app.png",
    shell: ["brand/mark.png", "brand/logo.jpg", "brand/app.png"],
    iconTool: { bat: "Icone_PDF_Equiper.bat", keep: true },
    gift: false, css: "", equiperAssets: true,
  },
  // Editor da Equiper cedido a amigos e parceiros (no endereço que já tinha sido passado: editor-pdf/).
  // Sem a Água quente e sem "uso interno". Mesmos dados (p, db) do endereço antigo: quem já usava não perde nada.
  amigos: {
    id: "amigos", out: "dist-amigos", p: "eqp", w: "eqp", db: "equiper-editor-pdf",
    short: "Equiper", company: "Equiper Engenharia", theme: "#000000", name: "Equiper Studio", product: "Equiper Studio",
    header: '<img class="mark" src="brand/mark.png" width="30" height="30" alt=""><span class="wordmark">equiper <span class="wm-sub">studio</span></span>',
    logo: { src: "brand/logo.jpg", w: 150, h: 138 }, appIcon: "brand/app.png",
    shell: ["brand/mark.png", "brand/logo.jpg", "brand/app.png"],
    iconTool: { bat: "Icone_PDF_Equiper.bat", keep: true },
    gift: false, guest: true, agua: false, css: "", equiperAssets: true,
  },
  braziline: {
    id: "braziline", out: "dist-braziline", p: "brz", db: "braziline-editor-pdf",
    short: "Braziline", company: "Braziline", theme: "#24266b",
    header: '<img class="wordmark-img" src="brand/logo-white.png" alt="Braziline" height="30">',
    logo: { src: "brand/logo.png", w: 760, h: 340 },
    shell: ["brand/mark.png", "brand/logo.png", "brand/logo-white.png", "brand/equiper.png"],
    iconTool: null,
    gift: true, agua: false,   // a Água quente (e a simulação do banheiro) é só da versão interna da Equiper
    css: `:root{--ink:#24266b;--ink-2:#2f3280;--ink-3:#3a3d92;--red:#3e4095;--red-press:#2f3178;--brand:#3e4095;--brand-press:#2f3178;--bar-accent:#a9b6ff}
[data-theme="dark"]{--red:#8a8ff0;--red-press:#7479e2}`,
  },
  laer: {
    id: "laer", out: "dist-laer", p: "laer", db: "laer-editor-pdf",
    short: "Laer", company: "Laer Engenharia", theme: "#1f2125",
    header: '<img class="wordmark-img" src="brand/logo-white.png" alt="Laer" height="26">',
    logo: { src: "brand/logo.png", w: 464, h: 102 },
    shell: ["brand/mark.png", "brand/logo.png", "brand/logo-white.png", "brand/equiper.png"],
    iconTool: null,
    gift: true, agua: false,   // a Água quente (e a simulação do banheiro) é só da versão interna da Equiper
    css: `:root{--ink:#1f2125;--ink-2:#2c2f34;--ink-3:#3a3d43;--red:#be2b31;--red-press:#9f2228;--brand:#be2b31;--brand-press:#9f2228;--bar-accent:#be2b31;--bar-text:#b9bcc2}
[data-theme="dark"]{--red:#d9474d;--red-press:#be2b31}
.tb-cell.tb-logo img{height:auto;width:78%;max-width:240px}`,
  },
  zd: {
    id: "zd", out: "dist-zd", p: "zd", db: "zd-editor-pdf",
    short: "ZD Arquitetura", company: "ZD Arquitetura", theme: "#0d3b3e",
    header: '<img class="wordmark-img" src="brand/logo-white.png" alt="ZD Arquitetura" height="28">',
    logo: { src: "brand/logo.png", w: 549, h: 120 },
    shell: ["brand/mark.png", "brand/logo.png", "brand/logo-white.png", "brand/equiper.png"],
    iconTool: null,
    gift: true, agua: false,   // a Água quente (e a simulação do banheiro) é só da versão interna da Equiper
    css: `:root{--ink:#0d3b3e;--ink-2:#144a4e;--ink-3:#1b5a5f;--red:#0f7a7f;--red-press:#0b6166;--brand:#0f7a7f;--brand-press:#0b6166;--bar-accent:#5fd3c8;--bar-text:#b8d6d4}
[data-theme="dark"]{--red:#2aa3a8;--red-press:#0f7a7f}
.tb-cell.tb-logo img{height:auto;width:80%;max-width:250px}`,
  },
};
// regras comuns às marcas com barra colorida (as que têm --ink-2/--ink-3)
export const BRAND_BAR_CSS = `.brand:hover,.tb:hover:not(:disabled),.tab:hover{background:var(--ink-2)}
.tb:active:not(:disabled),.tab.on,.tab-x:hover{background:var(--ink-3)}
.tab{color:var(--bar-text,#c9cdf0)}.tab:hover,.tab.on{color:#fff}
.tab.on::after,.brand::after,.boot-bar i{background:var(--bar-accent)}
.app-name{color:var(--bar-text,#c9cdf0);border-left-color:rgba(255,255,255,.25)}
.save-main:disabled,.save-more:disabled{background:var(--ink-3);color:rgba(255,255,255,.5)}
.wordmark-img{display:block;height:30px;width:auto}
#boot{background:var(--ink)}#boot .boot-bar{background:rgba(255,255,255,.15)}`;
