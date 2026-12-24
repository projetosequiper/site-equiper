// ====================================================================== idiomas
//
// O programa é escrito em português. Nos outros idiomas, a tradução é feita NA TELA: um tradutor troca os textos que
// aparecem (e os title, placeholder e aria-label) pelos do dicionário do idioma, usando o próprio texto em português
// como chave. Assim nenhuma tela precisou ser reescrita, e o que ainda não tem tradução simplesmente fica em português.
//
//   - Em português o tradutor fica desligado: nada muda em relação ao que o programa sempre fez.
//   - O que é do usuário não é traduzido: tudo o que estiver dentro de um elemento com translate="no" (as folhas do PDF,
//     os nomes das abas, a lista de arquivos recentes) e o que é digitado em campos.
//   - Frases com negrito ou teclas no meio (<b>, <kbd>…) são traduzidas inteiras: a chave é o HTML do bloco.
//   - Frases com partes que variam ("Salvo {0} com senha") têm {0}, {1}… na chave e na tradução.
//   - Trocar de idioma vale na hora, sem recarregar: o tradutor guarda o texto original de cada pedaço.
//   - Palavra com dois sentidos ("Registro": o do rodapé é a lista do que foi feito; o do desenho é a válvula): o
//     elemento leva data-i18n="contexto" e o dicionário tem a chave "contexto|Registro", que vale lá dentro.
//
// Dicionários: src/i18n/<idioma>.json ({ "texto em português": "tradução" }), embutidos pela montagem (build.mjs).
// Para saber o que falta traduzir: node tools/i18n-coleta.mjs (ver LEIA-ME_CONTINUIDADE.md, "Idiomas").

const LANGS = [
  { id: "pt", tag: "pt-BR", name: "Português (Brasil)" },
  { id: "es", tag: "es", name: "Español" },
  { id: "it", tag: "it", name: "Italiano" },
  { id: "fr", tag: "fr", name: "Français" },
  { id: "de", tag: "de", name: "Deutsch" },
  { id: "en", tag: "en-GB", name: "English" },             // o inglês é sempre a última opção (pedido do usuário)
];
/** Bandeiras (desenho simples, 24 × 16). */
const FLAGS = {
  pt: '<rect width="24" height="16" fill="#1f9c4a"/><path d="M12 2.2 21.4 8 12 13.8 2.6 8z" fill="#fedf00"/><circle cx="12" cy="8" r="3.5" fill="#1d3f94"/><path d="M8.7 7.3c2.4-.5 4.8.2 6.7 1.8" fill="none" stroke="#fff" stroke-width=".7"/>',
  es: '<rect width="24" height="16" fill="#c60b1e"/><rect y="4" width="24" height="8" fill="#ffc400"/>',
  it: '<rect width="24" height="16" fill="#fff"/><rect width="8" height="16" fill="#1e9a4b"/><rect x="16" width="8" height="16" fill="#d2232c"/>',
  fr: '<rect width="24" height="16" fill="#fff"/><rect width="8" height="16" fill="#1f3f95"/><rect x="16" width="8" height="16" fill="#e1000f"/>',
  de: '<rect width="24" height="16" fill="#dd0000"/><rect width="24" height="5.34" fill="#111"/><rect y="10.66" width="24" height="5.34" fill="#ffce00"/>',
  en: '<rect width="24" height="16" fill="#1b2f77"/><path d="M0 0l24 16M24 0L0 16" stroke="#fff" stroke-width="3.2"/><path d="M0 0l24 16M24 0L0 16" stroke="#cf142b" stroke-width="1.2"/><path d="M12 0v16M0 8h24" stroke="#fff" stroke-width="5.2"/><path d="M12 0v16M0 8h24" stroke="#cf142b" stroke-width="3"/>',
};
const flagSvg = (id, w) => `<svg class="flag" viewBox="0 0 24 16" width="${w || 24}" height="${Math.round((w || 24) * 2 / 3)}" aria-hidden="true"><clipPath id="fl-${id}"><rect width="24" height="16" rx="2.5"/></clipPath><g clip-path="url(#fl-${id})">${FLAGS[id] || ""}</g><rect x=".4" y=".4" width="23.2" height="15.2" rx="2.2" fill="none" stroke="rgba(0,0,0,.22)" stroke-width=".8"/></svg>`;

const I18N_DATA = /*__I18N__*/{};

const I18n = {
  lang: "pt", map: null, pats: [], memo: new Map(), miss: new Set(),
  src: new WeakMap(),          // nó de texto → texto original (português)
  attr: new WeakMap(),         // elemento → { atributo: valor original }
  html: new WeakMap(),         // elemento (bloco com negrito etc.) → HTML original
  obs: null, on: false,
};
const I18N_ATTRS = ["title", "placeholder", "aria-label", "alt"];
const I18N_INLINE = { B: 1, STRONG: 1, I: 1, EM: 1, KBD: 1, SMALL: 1, BR: 1, U: 1, CODE: 1, SUB: 1, SUP: 1 };
const I18N_SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, NOSCRIPT: 1 };
const i18nNorm = (s) => String(s).replace(/\s+/g, " ").trim();
const i18nHasWord = (s) => /[A-Za-zÀ-ÿ]{2}/.test(s);

/** Prepara o dicionário de um idioma: chaves exatas e chaves com {0}, {1}… (viram expressões). */
function i18nLoad(id) {
  I18n.lang = id; I18n.memo = new Map(); I18n.pats = []; I18n.map = null;
  if (id === "pt") return;
  const data = I18N_DATA[id] || {};            // idioma ainda sem dicionário: a tela fica em português
  I18n.map = new Map();
  for (const k of Object.keys(data)) {
    const v = data[k];
    if (typeof v !== "string" || !v) continue;
    if (/\{\d\}/.test(k)) {
      const order = [];
      const re = new RegExp("^" + i18nNorm(k).split(/(\{\d\})/).map((part) => { const m = /^\{(\d)\}$/.exec(part); if (m) { order.push(+m[1]); return "(.+?)"; } return reEsc(part); }).join("") + "$");
      I18n.pats.push({ re, out: v, order });
    } else I18n.map.set(i18nNorm(k), v);
  }
}
/** Traduz um texto (ou devolve o próprio, se não houver tradução). Guarda os espaços das pontas. `ctx`: contexto (data-i18n). */
function tr(s, ctx) {
  if (!I18n.map || s == null) return s;
  s = String(s);
  const key = i18nNorm(s);
  if (!key || !i18nHasWord(key)) return s;
  if (I18n.all) I18n.all.add(key);            // coleta (tools/i18n-coleta.mjs): tudo o que a tela pediu para traduzir
  if (ctx) { const own = I18n.map.get(ctx + "|" + key); if (own !== undefined) return /^\s*/.exec(s)[0] + own + /\s*$/.exec(s)[0]; }
  let out = I18n.memo.get(key);
  if (out === undefined) {
    out = I18n.map.get(key);
    if (out === undefined) {
      for (const p of I18n.pats) {
        const m = p.re.exec(key);
        if (!m) continue;
        out = p.out.replace(/\{(\d)\}/g, (all, n) => { const i = p.order.indexOf(+n); return i < 0 ? all : m[i + 1]; });
        break;
      }
    }
    if (out === undefined) { out = null; if (I18n.miss.size < 5000) I18n.miss.add(key); }
    if (I18n.memo.size < 20000) I18n.memo.set(key, out);
  }
  if (out == null) return s;
  const a = /^\s*/.exec(s)[0], b = /\s*$/.exec(s)[0];
  return a + out + b;
}
/** Texto com partes que variam, direto no código: T("Salvo {0} com senha", nome). Em português só preenche as partes. */
function T(s, ...args) {
  const fill = (t) => t.replace(/\{(\d)\}/g, (all, n) => (args[+n] == null ? all : String(args[+n])));
  if (!I18n.map) return fill(s);
  const hit = I18n.map.get(i18nNorm(s));
  return fill(hit || s);
}

/**
 * O bloco é uma frase com marcação simples no meio (negrito, tecla…)? Então é traduzido inteiro, pelo HTML — traduzir os
 * pedaços um a um embaralharia a ordem das palavras. Precisa ter texto solto direto no bloco: rótulo e valor lado a lado
 * (<small>Versão</small><b>3.48</b>) não é frase, e cada pedaço é traduzido sozinho.
 */
function i18nRich(e) {
  if (!e.firstElementChild) return false;
  let text = false;
  for (let c = e.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && i18nHasWord(c.data)) { text = true; break; }
  if (!text) return false;
  const walk = (n) => {
    for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) { if (!I18N_INLINE[c.tagName] || c.attributes.length) return false; if (!walk(c)) return false; }
    return true;
  };
  return walk(e);
}
const i18nCtx = (e) => { const c = e && e.closest ? e.closest("[data-i18n]") : null; return c ? c.getAttribute("data-i18n") : ""; };
function i18nAttrs(e, ctx) {
  let keep = I18n.attr.get(e);
  for (const a of I18N_ATTRS) {
    const cur = e.getAttribute(a);
    if (cur == null) continue;
    const src = keep && keep[a] != null ? keep[a] : cur, out = tr(src, ctx);
    if (out !== cur) e.setAttribute(a, out);
    if (out !== src || keep) { if (!keep) I18n.attr.set(e, keep = {}); keep[a] = src; }
  }
}
function i18nText(n, ctx) {
  const had = I18n.src.get(n), src = had !== undefined ? had : n.data;
  if (!i18nHasWord(src)) return;
  const out = tr(src, ctx);
  if (out !== n.data) n.data = out;
  if (had === undefined && out !== src) I18n.src.set(n, src);
}
/** Traduz (ou devolve ao português) tudo o que há debaixo de `root`, respeitando o que não é para traduzir. */
function i18nApply(root) {
  if (!root) return;
  if (root.nodeType === 3) { const p = root.parentElement; if (p && !p.closest('[translate="no"]') && !I18N_SKIP[p.tagName] && !p.isContentEditable) i18nText(root, i18nCtx(p)); return; }
  if (root.nodeType !== 1) return;
  if (root.closest('[translate="no"]')) return;
  const visit = (e, ctx) => {
    if (I18N_SKIP[e.tagName] || e.getAttribute("translate") === "no" || e.isContentEditable) return;
    if (e.namespaceURI === "http://www.w3.org/2000/svg" && e.tagName !== "text" && e.tagName !== "tspan" && e.tagName !== "title" && !e.firstElementChild) return;
    if (e.hasAttribute("data-i18n")) ctx = e.getAttribute("data-i18n");
    i18nAttrs(e, ctx);
    const had = I18n.html.get(e);
    if (had !== undefined || i18nRich(e)) {
      const src = had !== undefined ? had : e.innerHTML, out = tr(src, ctx);
      if (out !== src || had !== undefined) {
        if (e.innerHTML !== out) e.innerHTML = out;
        if (had === undefined) I18n.html.set(e, src);
      }
      return;                                               // frase inteira ou nada: sem tradução, fica toda em português
    }
    for (let c = e.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) i18nText(c, ctx);
      else if (c.nodeType === 1) visit(c, ctx);
    }
  };
  visit(root, i18nCtx(root.parentElement));
}
/** Liga o tradutor da tela (só fora do português). O que o próprio tradutor muda é descartado para não se repetir. */
function i18nWatch() {
  if (I18n.obs) return;
  I18n.obs = new MutationObserver((recs) => {
    if (!I18n.map) return;
    for (const r of recs) {
      if (r.type === "characterData") { I18n.src.delete(r.target); i18nApply(r.target); }
      else if (r.type === "attributes") { const k = I18n.attr.get(r.target); if (k) delete k[r.attributeName]; if (r.target.nodeType === 1 && !r.target.closest('[translate="no"]')) i18nAttrs(r.target, i18nCtx(r.target)); }
      else {
        // o programa refez o conteúdo deste elemento: o que estava guardado dele não vale mais
        if (I18n.html.has(r.target)) I18n.html.delete(r.target);
        let rich = null;
        for (let p = r.target; p && p.nodeType === 1; p = p.parentElement) if (I18n.html.has(p)) { rich = p; break; }
        if (rich) continue;                                   // mexeram dentro de um bloco já traduzido inteiro: fica como está
        if (r.addedNodes.length && r.target.nodeType === 1 && i18nRich(r.target) && !r.target.closest('[translate="no"]')) { i18nApply(r.target); continue; }
        for (const n of r.addedNodes) i18nApply(n);
      }
    }
    I18n.obs.takeRecords();
  });
  I18n.obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
}
/** Troca o idioma do programa (vale na hora e fica guardado neste computador). */
function setLang(id) {
  if (!LANGS.some((l) => l.id === id)) id = "pt";
  const was = I18n.lang;
  i18nLoad(id);
  try { localStorage.setItem(BRAND.p + ".lang", id); } catch (e) { /* sem armazenamento: vale só agora */ }
  document.documentElement.lang = LANGS.find((l) => l.id === id).tag;
  if (id !== "pt") i18nWatch();
  if (id !== was || id !== "pt") {
    const obs = I18n.obs;
    i18nApply(document.body);
    if (obs) obs.takeRecords();
  }
  langButton();
  bus.emit("lang", id);
}
function langButton() {
  const b = $("langBtn");
  if (!b) return;
  const cur = LANGS.find((l) => l.id === I18n.lang) || LANGS[0];
  b.innerHTML = flagSvg(cur.id, 24);
  b.setAttribute("aria-label", T("Idioma: {0}", cur.name));
  b.title = T("Idioma do programa: {0}", cur.name);
}
/** Lista das bandeiras, debaixo do botão. */
function langMenu() {
  const b = $("langBtn");
  const m = showMenu(b, LANGS.map((l) => ({ label: l.name, svg: flagSvg(l.id, 24), current: l.id === I18n.lang, lang: l.tag, onClick: () => setLang(l.id) })), true);
  m.classList.add("lang-menu");
  m.setAttribute("translate", "no");
  m.setAttribute("aria-label", "Idioma");
}
/** Idioma guardado neste computador (na primeira vez, português). Chamado no começo, antes de a tela aparecer. */
function i18nInit() {
  let id = "pt";
  try { id = localStorage.getItem(BRAND.p + ".lang") || "pt"; } catch (e) { /* idem */ }
  const q = new URLSearchParams(location.search).get("lang");
  if (q && LANGS.some((l) => l.id === q)) id = q;             // ?lang=en: para testar e para mandar o link já no idioma
  if (!LANGS.some((l) => l.id === id)) id = "pt";
  i18nLoad(id);
  document.documentElement.lang = LANGS.find((l) => l.id === id).tag;
  const b = $("langBtn");
  if (b) b.addEventListener("click", langMenu);
  langButton();
  if (/[?&]i18n=coleta\b/.test(location.search)) I18n.all = new Set();
  if (id !== "pt") { i18nWatch(); i18nApply(document.body); I18n.obs.takeRecords(); }
}
