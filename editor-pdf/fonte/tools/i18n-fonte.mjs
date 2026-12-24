// Idiomas: tira do código-fonte os textos que o programa mostra (avisos, janelas, rótulos montados na hora), no formato
// de chave que o tradutor de tela usa (src/app/01_i18n.js): texto em português, com {0}, {1}… onde entra um valor.
//   - `Salvo ${nome} com senha`  e  "Abrindo " + nome + "…"   →  "Salvo {0} com senha",  "Abrindo {0}…"
//   - ${n === 1 ? "apagado" : "apagados"} dentro da frase       →  uma chave para cada variante
// Uso: node tools/i18n-fonte.mjs [idioma]  → <EQP_TMP>/i18n-fonte.json: { chave: { arquivos: [...], falta: bool } }
// Precisa do acorn (npm i acorn acorn-walk numa pasta qualquer e NODE_PATH apontando para ela).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(process.env.I18N_TOOLS ? process.env.I18N_TOOLS + "/" : import.meta.url);
const acorn = require("acorn"), walk = require("acorn-walk");
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), ".."), APP = path.join(ROOT, "src", "app");
const lang = process.argv[2] || "en", TMP = process.env.EQP_TMP || "/tmp/";
const dict = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "src", "i18n", lang + ".json"), "utf8")); } catch (e) { return {}; } })();
const norm = (s) => String(s).replace(/\s+/g, " ").trim();
// chaves de objeto e chamadas cujo texto não é para o usuário
const SKIP_KEYS = new Set(["class", "id", "style", "d", "viewBox", "type", "role", "for", "name", "kind", "icon", "tool", "mode", "key", "k", "value", "accept", "autocomplete", "inputmode", "src", "href", "fill", "stroke", "font", "cls", "brush", "layer", "tag", "lang", "translate", "method", "path", "ext", "mime", "event", "sel", "selector", "target", "rel", "draggable", "spellcheck", "tabindex", "width", "height", "pattern", "step", "min", "max", "color", "dash", "cap", "join", "align", "anchor", "unit"]);
const SKIP_CALLS = new Set(["querySelector", "querySelectorAll", "closest", "matches", "getElementById", "$", "addEventListener", "removeEventListener", "setAttribute", "getAttribute", "hasAttribute", "removeAttribute", "createElement", "createElementNS", "add", "remove", "toggle", "contains", "on", "emit", "call", "callOn", "get", "set", "has", "startsWith", "endsWith", "includes", "indexOf", "split", "join", "replace", "test", "exec", "match", "RegExp", "ic", "icon", "getContext", "setProperty", "getPropertyValue", "fail", "Error", "TypeError", "log", "warn", "error", "postMessage", "open", "fetch", "encPts", "decPts", "patch", "put", "del", "channel", "localeCompare", "padStart", "padEnd", "toLocaleString", "toLocaleDateString", "Intl", "import", "require", "prefs"]);
const looksText = (s) => {
  const t = norm(s);
  if (t.length < 2 || !/[A-Za-zÀ-ÿ]{2}/.test(t)) return false;
  if (/^[a-z0-9_\-.:#\[\]=" ,>*()+~^$|/\\%{}]+$/.test(t) && !/ [a-zà-ÿ]{2,} /.test(" " + t + " ")) return false;     // seletor, classe, caminho
  if (/^[MLHVCSQTAZmlhvcsqtaz0-9 .,\-eE]+$/.test(t)) return false;                                                  // desenho SVG
  if (/^(https?:|data:|blob:|\/|\.\/|#[0-9a-f]{3,8}$|rgba?\(|var\()/.test(t)) return false;
  if (/^<(svg|path|rect|circle|g|line|polygon|polyline|ellipse|defs|clipPath|text)\b/.test(t)) return false;         // SVG montado na hora
  if (!/[ À-ÿ…:.!?]/.test(t) && !/^[A-ZÀ-Ý][a-zà-ÿ]+$/.test(t)) return false;                                        // uma palavra só: só se parecer rótulo ("Salvar")
  return true;
};
/** Um nó vira uma lista de variantes de texto (cada uma com as partes fixas e {n} nos valores), ou null se não é texto. */
function variants(node, st) {
  if (!node) return null;
  if (node.type === "Literal") return typeof node.value === "string" ? [node.value] : null;
  if (node.type === "TemplateLiteral") {
    let acc = [""];
    node.quasis.forEach((q, i) => {
      acc = acc.map((a) => a + q.value.cooked);
      const e = node.expressions[i];
      if (!e) return;
      const sub = e.type === "ConditionalExpression" ? condVariants(e, st) : null;
      if (sub && acc.length * sub.length <= 8) acc = acc.flatMap((a) => sub.map((s) => a + s));
      else { const n = st.n++; acc = acc.map((a) => a + "{" + n + "}"); }
    });
    return acc;
  }
  if (node.type === "BinaryExpression" && node.operator === "+") {
    const parts = []; (function flat(n) { if (n.type === "BinaryExpression" && n.operator === "+") { flat(n.left); flat(n.right); } else parts.push(n); })(node);
    let acc = [""], text = false;
    for (const p of parts) {
      const q = p.type === "ParenthesizedExpression" ? p.expression : p;
      const sub = (q.type === "Literal" && typeof q.value === "string") || q.type === "TemplateLiteral" ? variants(q, st) : q.type === "ConditionalExpression" ? condVariants(q, st) : null;
      if (sub && acc.length * sub.length <= 8) { acc = acc.flatMap((a) => sub.map((s) => a + s)); text = true; }
      else { const n = st.n++; acc = acc.map((a) => a + "{" + n + "}"); }
    }
    return text ? acc : null;
  }
  if (node.type === "ConditionalExpression") return condVariants(node, st);
  return null;
}
function condVariants(e, st) {
  const a = variants(e.consequent, st), b = variants(e.alternate, st);
  return a && b ? a.concat(b) : null;
}
const found = {};
const files = fs.readdirSync(APP).filter((f) => f.endsWith(".js") && f !== "01_i18n.js").sort().concat(["../engine.js", "../aqua.js", "../plan.js", "../meet.js"]);   // o motor: nomes das etapas do histórico e erros
for (const f of files) {
  const code = fs.readFileSync(path.join(APP, f), "utf8");
  let ast;
  try { ast = acorn.parse(code, { ecmaVersion: "latest", sourceType: "script", allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true }); }
  catch (e) { console.log("  (não li " + f + ": " + e.message + ")"); continue; }
  const done = new Set();
  const take = (node) => {
    if (done.has(node)) return;
    const v = variants(node, { n: 0 });
    if (!v) return;
    walk.full(node, (n) => done.add(n));
    for (const s of v) {
      const k = norm(s);
      if (k.length > 6000 || !looksText(k.replace(/\{\d+\}/g, " "))) continue;
      if (/\{\d{2,}\}/.test(k)) continue;
      (found[k] = found[k] || { arquivos: [], falta: !(k in dict) }).arquivos.includes(f) || found[k].arquivos.push(f);
    }
  };
  walk.ancestor(ast, {
    Literal(node, anc) { if (typeof node.value === "string") consider(node, anc); },
    TemplateLiteral(node, anc) { consider(node, anc); },
  });
  function consider(node, anc) {
    // sobe até o topo da expressão de texto (concatenação ou escolha) a que este pedaço pertence
    let i = anc.length - 1, top = node;
    while (i > 0) {
      const p = anc[i - 1];
      if ((p.type === "BinaryExpression" && p.operator === "+") || p.type === "TemplateLiteral" || (p.type === "ConditionalExpression" && p.test !== anc[i])) { top = p; i--; } else break;
    }
    const par = anc[i - 1];
    if (par) {
      if (par.type === "Property" && par.value === top) { const kn = par.key.name || par.key.value; if (SKIP_KEYS.has(kn)) return; }
      if (par.type === "Property" && par.key === top) return;
      if (par.type === "CallExpression" || par.type === "NewExpression") { const c = par.callee, nm = c.type === "Identifier" ? c.name : c.type === "MemberExpression" ? (c.property.name || c.property.value) : ""; if (SKIP_CALLS.has(nm) && !(nm === "set" || nm === "get" ? false : false)) return; }
      if (par.type === "BinaryExpression" && /^(===?|!==?|in|instanceof|<|>|<=|>=)$/.test(par.operator)) return;        // comparação: não é texto de tela
      if (par.type === "SwitchCase" || par.type === "MemberExpression" || par.type === "ImportDeclaration") return;
      if (par.type === "ArrayExpression") { const g = anc[i - 2]; if (g && g.type === "CallExpression") { const c = g.callee, nm = c.type === "MemberExpression" ? c.property.name : c.name; if (nm === "includes" || nm === "indexOf") return; } }
    }
    take(top);
  }
}
fs.writeFileSync(TMP + "i18n-fonte.json", JSON.stringify(found, null, 1));
const all = Object.keys(found), miss = all.filter((k) => found[k].falta), by = {};
for (const k of miss) by[found[k].arquivos[0]] = (by[found[k].arquivos[0]] || 0) + 1;
console.log(`no código: ${all.length} textos; sem tradução em "${lang}": ${miss.length} (${miss.reduce((a, k) => a + k.length, 0)} letras)`);
console.log(Object.entries(by).map(([f, n]) => f.replace(/\.js$/, "") + ":" + n).join("  "));
