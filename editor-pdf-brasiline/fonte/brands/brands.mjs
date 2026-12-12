// Marcas do editor: o mesmo programa sai com o visual de cada empresa (node build.mjs monta todas).
// p: prefixo dos dados guardados no navegador (não mude depois de publicado: as assinaturas e preferências ficam nele).
export const BRANDS = {
  equiper: {
    id: "equiper", out: "dist", p: "eqp", db: "equiper-editor-pdf",
    short: "Equiper", company: "Equiper Engenharia", theme: "#000000",
    header: '<img class="mark" src="brand/mark.png" width="30" height="30" alt=""><span class="wordmark">equiper</span>',
    logo: { src: "brand/logo.jpg", w: 150, h: 138 },
    shell: ["brand/mark.png", "brand/logo.jpg"],
    iconTool: { bat: "Icone_PDF_Equiper.bat", keep: true },
    gift: false, css: "",
  },
  braziline: {
    id: "braziline", out: "dist-braziline", p: "brz", db: "braziline-editor-pdf",
    short: "Braziline", company: "Braziline", theme: "#24266b",
    header: '<img class="wordmark-img" src="brand/logo-white.png" alt="Braziline" height="30">',
    logo: { src: "brand/logo.png", w: 760, h: 340 },
    shell: ["brand/mark.png", "brand/logo.png", "brand/logo-white.png", "brand/equiper.png"],
    iconTool: null,
    gift: true,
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
    gift: true,
    css: `:root{--ink:#1f2125;--ink-2:#2c2f34;--ink-3:#3a3d43;--red:#be2b31;--red-press:#9f2228;--brand:#be2b31;--brand-press:#9f2228;--bar-accent:#be2b31;--bar-text:#b9bcc2}
[data-theme="dark"]{--red:#d9474d;--red-press:#be2b31}
.tb-cell.tb-logo img{height:auto;width:78%;max-width:240px}`,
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
