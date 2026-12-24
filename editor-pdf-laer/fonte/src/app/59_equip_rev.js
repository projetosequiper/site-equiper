/*
 * Carimbos de equipamento (em escala, com identificação "B-01") e nuvem de revisão numerada.
 */

/** Desenha um SVG num PNG (bytes). */
async function svgToPng(svg, w, h) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const cv = document.createElement("canvas");
    cv.width = Math.round(w); cv.height = Math.round(h);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}

// ------------------------------------------------------------------ equipamentos

/**
 * Símbolos de planta. `w` e `h` = caixa do desenho (unidades do SVG); `m` = largura real em metros.
 * `body(C)` devolve o desenho com a cor C.
 */
const EQUIP = [
  { key: "bomba", name: "Bomba", tag: "B", m: 0.45, w: 100, h: 100, layer: "Hidráulica",
    body: (C) => `<circle cx="50" cy="50" r="44" fill="#fff" stroke="${C}" stroke-width="5"/><path d="M30 24 L80 50 L30 76 Z" fill="${C}"/>` },
  { key: "submersa", name: "Bomba submersa", tag: "BS", m: 0.35, w: 100, h: 100, layer: "Hidráulica",
    body: (C) => `<circle cx="50" cy="50" r="44" fill="#fff" stroke="${C}" stroke-width="5"/><path d="M32 22 L76 44 L32 66 Z" fill="${C}"/><path d="M18 78 q8-7 16 0 t16 0 t16 0 t16 0" fill="none" stroke="${C}" stroke-width="4"/>` },
  { key: "pressurizador", name: "Pressurizador", tag: "PZ", m: 0.8, w: 160, h: 100, layer: "Hidráulica",
    body: (C) => `<rect x="4" y="6" width="152" height="88" rx="8" fill="#fff" stroke="${C}" stroke-width="5"/><circle cx="50" cy="50" r="28" fill="none" stroke="${C}" stroke-width="4"/><path d="M38 34 L68 50 L38 66 Z" fill="${C}"/><circle cx="110" cy="50" r="28" fill="none" stroke="${C}" stroke-width="4"/><path d="M98 34 L128 50 L98 66 Z" fill="${C}"/>` },
  { key: "filtro", name: "Filtro", tag: "F", m: 0.6, w: 100, h: 100, layer: "Piscina",
    body: (C) => `<circle cx="50" cy="50" r="44" fill="#fff" stroke="${C}" stroke-width="5"/><circle cx="50" cy="50" r="30" fill="none" stroke="${C}" stroke-width="3" stroke-dasharray="7 5"/><text x="50" y="62" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="34" text-anchor="middle" fill="${C}">F</text>` },
  { key: "boiler", name: "Boiler", tag: "BL", m: 0.6, w: 100, h: 100, layer: "Hidráulica",
    body: (C) => `<circle cx="50" cy="50" r="44" fill="#fff" stroke="${C}" stroke-width="5"/><circle cx="50" cy="50" r="35" fill="none" stroke="${C}" stroke-width="3"/><text x="50" y="61" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="30" text-anchor="middle" fill="${C}">BL</text>` },
  { key: "aquecedor", name: "Aquecedor a gás", tag: "AQ", m: 0.45, w: 100, h: 100, layer: "Gás",
    body: (C) => `<rect x="6" y="6" width="88" height="88" rx="6" fill="#fff" stroke="${C}" stroke-width="5"/><path d="M50 18 C62 34 72 44 66 62 C62 74 54 80 50 80 C40 80 32 72 32 60 C32 48 42 44 44 32 C48 40 52 42 54 48 C56 38 54 28 50 18 Z" fill="${C}"/>` },
  { key: "solar", name: "Coletor solar", tag: "CS", m: 1.0, w: 200, h: 100, layer: "Hidráulica",
    body: (C) => `<rect x="4" y="4" width="192" height="92" fill="#fff" stroke="${C}" stroke-width="5"/>${[1, 2, 3, 4, 5, 6, 7].map((k) => `<line x1="${4 + k * 24}" y1="4" x2="${4 + k * 24}" y2="96" stroke="${C}" stroke-width="2.5"/>`).join("")}<line x1="4" y1="50" x2="196" y2="50" stroke="${C}" stroke-width="2.5"/>` },
  { key: "reservatorio", name: "Reservatório", tag: "RES", m: 1.2, w: 100, h: 100, layer: "Hidráulica",
    body: (C) => `<circle cx="50" cy="50" r="45" fill="#fff" stroke="${C}" stroke-width="4"/><circle cx="50" cy="50" r="38" fill="none" stroke="${C}" stroke-width="2.5"/><path d="M22 56 q7-6 14 0 t14 0 t14 0 t14 0" fill="none" stroke="${C}" stroke-width="3"/>` },
  { key: "quadro", name: "Quadro elétrico", tag: "QD", m: 0.6, w: 120, h: 60, layer: "Elétrica",
    body: (C) => `<rect x="4" y="4" width="112" height="52" fill="#fff" stroke="${C}" stroke-width="5"/><path d="M4 56 L116 4 L116 56 Z" fill="${C}"/>` },
  { key: "comando", name: "Quadro de comando", tag: "QC", m: 0.5, w: 120, h: 70, layer: "Elétrica",
    body: (C) => `<rect x="4" y="4" width="112" height="62" fill="#fff" stroke="${C}" stroke-width="5"/><text x="60" y="47" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="30" text-anchor="middle" fill="${C}">QC</text>` },
  { key: "vapor", name: "Gerador de vapor", tag: "GV", m: 0.5, w: 120, h: 80, layer: "Sauna",
    body: (C) => `<rect x="4" y="4" width="112" height="72" rx="6" fill="#fff" stroke="${C}" stroke-width="5"/><path d="M38 58 c-8-10 8-14 0-26 M60 58 c-8-10 8-14 0-26 M82 58 c-8-10 8-14 0-26" fill="none" stroke="${C}" stroke-width="4"/>` },
  { key: "motor", name: "Motor", tag: "M", m: 0.4, w: 100, h: 100, layer: "Elétrica",
    body: (C) => `<circle cx="50" cy="50" r="44" fill="#fff" stroke="${C}" stroke-width="5"/><text x="50" y="66" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="46" text-anchor="middle" fill="${C}">M</text>` },
  { key: "gerador", name: "Gerador", tag: "GE", m: 2.0, w: 160, h: 100, layer: "Elétrica",
    body: (C) => `<rect x="4" y="4" width="152" height="92" rx="6" fill="#fff" stroke="${C}" stroke-width="5"/><circle cx="80" cy="50" r="30" fill="none" stroke="${C}" stroke-width="4"/><text x="80" y="62" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="32" text-anchor="middle" fill="${C}">G</text>` },
  { key: "trafo", name: "Transformador", tag: "TR", m: 1.2, w: 140, h: 100, layer: "Elétrica",
    body: (C) => `<rect x="4" y="4" width="132" height="92" fill="#fff" stroke="${C}" stroke-width="5"/><circle cx="56" cy="50" r="26" fill="none" stroke="${C}" stroke-width="4"/><circle cx="84" cy="50" r="26" fill="none" stroke="${C}" stroke-width="4"/>` },
  { key: "medidor", name: "Medidor de energia", tag: "MED", m: 0.3, w: 100, h: 100, layer: "Elétrica",
    body: (C) => `<rect x="6" y="6" width="88" height="88" fill="#fff" stroke="${C}" stroke-width="5"/><text x="50" y="64" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="30" text-anchor="middle" fill="${C}">kWh</text>` },
  { key: "evaporadora", name: "Ar-condicionado (evaporadora)", tag: "AC", m: 0.9, w: 180, h: 60, layer: "Climatização",
    body: (C) => `<rect x="4" y="4" width="172" height="52" rx="6" fill="#fff" stroke="${C}" stroke-width="5"/>${[1, 2, 3, 4].map((k) => `<line x1="24" y1="${10 + k * 8}" x2="156" y2="${10 + k * 8}" stroke="${C}" stroke-width="2.5"/>`).join("")}` },
  { key: "condensadora", name: "Ar-condicionado (condensadora)", tag: "CD", m: 0.85, w: 140, h: 100, layer: "Climatização",
    body: (C) => `<rect x="4" y="4" width="132" height="92" fill="#fff" stroke="${C}" stroke-width="5"/><circle cx="84" cy="50" r="32" fill="none" stroke="${C}" stroke-width="4"/><path d="M84 50 L84 22 M84 50 L108 64 M84 50 L60 64" stroke="${C}" stroke-width="5"/>${[1, 2, 3, 4].map((k) => `<line x1="14" y1="${8 + k * 17}" x2="40" y2="${8 + k * 17}" stroke="${C}" stroke-width="3"/>`).join("")}` },
  { key: "registro", name: "Registro", tag: "RG", m: 0.25, w: 100, h: 60, layer: "Hidráulica",
    body: (C) => `<path d="M6 6 L50 30 L6 54 Z M94 6 L50 30 L94 54 Z" fill="#fff" stroke="${C}" stroke-width="5" stroke-linejoin="round"/><line x1="50" y1="30" x2="50" y2="4" stroke="${C}" stroke-width="4"/>` },
];
const EQ = { color: prefs.get("eqColor", [0, 0, 0]), showTag: prefs.get("eqShowTag", true), tag: "", nextFor: null, cat: prefs.get("eqCat", "") };
/** Áreas (elétrica, hidráulica…) na ordem em que aparecem no filtro. */
const EQUIP_CATS = ["Elétrica", "Hidráulica", "Climatização", "Gás", "Piscina", "Sauna"].filter((c) => EQUIP.some((e) => e.layer === c));
const TAG_H = 40;

function equipSvg(def, tag, color) {
  const C = rgbHex(color || [0, 0, 0]), pad = 4, th = tag ? TAG_H : 0;
  const W = def.w + pad * 2, H = def.h + pad * 2 + th;
  const t = tag ? `<text x="${W / 2}" y="${def.h + pad * 2 + TAG_H * 0.78}" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${TAG_H * 0.86}" text-anchor="middle" fill="${C}" stroke="#fff" stroke-width="5" paint-order="stroke">${xmlEsc(tag)}</text>` : "";
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g transform="translate(${pad},${pad})">${def.body(C)}</g>${t}</svg>`, W, H };
}
const equipOf = (key) => EQUIP.find((e) => e.key === key);

/** Próxima identificação livre para o símbolo (B-01, B-02…), olhando o que já está nas folhas carregadas. */
function equipNextTag(def) {
  const used = new Set();
  for (const st of PV) if (st && st.objList) for (const o of st.objList) if (o.kind === "image" && o.props && o.props.name) used.add(o.props.name);
  for (let n = 1; n < 1000; n++) { const t = def.tag + "-" + String(n).padStart(2, "0"); if (!used.has(t)) return t; }
  return def.tag;
}

/** Tamanho na folha (pt): largura real ÷ escala; sem escala, um tamanho legível. Inclui a identificação. */
function equipSizeFor(def, mpp, tag) {
  const w = Math.max(mpp ? def.m / mpp : 34 * def.w / 100, 12 * def.w / 100);
  const u = w / def.w, { W, H } = equipSvg(def, tag ? "X" : "", [0, 0, 0]);
  return [W * u, H * u];
}
function equipSize(item, pg, i) {
  return equipSizeFor(equipOf(item.key), typeof areaMpp === "function" ? areaMpp(i != null ? i : View.page) : null, EQ.showTag);
}

async function equipPlace(i, rect, item) {
  const def = equipOf(item.key);
  const tag = EQ.showTag ? (EQ.tag.trim() || equipNextTag(def)) : "";
  const { svg, W, H } = equipSvg(def, tag, EQ.color);
  const scale = Math.min(8, Math.max(2, 900 / W));
  let png;
  try { png = await svgToPng(svg, W * scale, H * scale); } catch (e) { toast("Não foi possível desenhar o símbolo.", { kind: "warn" }); return 0; }
  const w = rect[2] - rect[0], h = w * H / W;
  const [w0] = equipSize(item, null, i), mpp = areaMpp(i);
  // guarda a escala usada, para a calibração poder reajustar depois (se não foi redimensionado à mão)
  const meta = { eq: def.key, tag: !!tag, mpp: Math.abs(w - w0) / w0 < 0.04 ? (mpp || 0) : -1 };
  const id = await objAdd(i, { kind: "image", data: png, x: rect[0], y: rect[1], w, h, name: tag || def.name, layer: def.layer, meta }, def.name + (tag ? " " + tag : ""));
  EQ.tag = "";
  return id;
}

function equipTile(item) {
  const def = equipOf(item.key), on = Lib.pick && Lib.pick.id === item.id;
  const { svg } = equipSvg(def, "", EQ.color);
  const t = el("div", { class: "lib-item eq" + (on ? " on" : ""), role: "button", tabindex: "0", title: def.name + (def.m ? ` (${fmt2(def.m)} m)` : "") }, [
    el("img", { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg), alt: def.name }), el("small", { text: def.name }), libBadge("e:" + def.key),
  ]);
  t.addEventListener("click", () => { Lib.pick = on ? null : item; EQ.tag = ""; renderPanel(); });
  t.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t.click(); } });
  return t;
}

function equipPanelSection() {
  const pick = Lib.pick && Lib.pick.type === "equip" ? equipOf(Lib.pick.key) : null;
  const mpp = typeof areaMpp === "function" ? areaMpp(View.page) : null;
  const tag = el("input", { class: "field", type: "text", maxlength: "16", "aria-label": "Identificação", placeholder: pick ? equipNextTag(pick) : "B-01" });
  tag.value = EQ.tag;
  tag.addEventListener("input", () => { EQ.tag = tag.value; });
  return P_.sec("Equipamentos (em escala)", [
    P_.seg([{ v: "", label: "Todos" }, ...EQUIP_CATS.map((c) => ({ v: c, label: c }))], EQ.cat, (v) => { EQ.cat = v; prefs.set("eqCat", v); renderPanel(); }),
    el("div", { class: "lib eqs" }, EQUIP.filter((d) => !EQ.cat || d.layer === EQ.cat).map((d) => equipTile({ id: "eq-" + d.key, type: "equip", key: d.key }))),
    P_.hint(mpp ? `Tamanho real na escala da folha (${areaScaleLabel(View.page)}). Arraste ao colocar para mudar o tamanho.` : "Sem escala na folha: o símbolo entra num tamanho padrão. Escolha a escala na ferramenta Medir para ficar em escala."),
    P_.check("Escrever a identificação embaixo", EQ.showTag, (v) => { EQ.showTag = v; prefs.set("eqShowTag", v); renderPanel(); }),
    EQ.showTag ? el("div", { class: "row" }, [el("span", { class: "unit", text: "Identificação" }), tag]) : null,
    EQ.showTag ? P_.hint("Em branco, o editor numera sozinho (B-01, B-02…).") : null,
    P_.swatches(PALETTE, EQ.color, (c) => { EQ.color = c; prefs.set("eqColor", c); renderPanel(); }),
  ]);
}

// ------------------------------------------------------------------ marcas rápidas (✓ → ✕ ★ ♥ ?)

/** Marcas de conferência: cada uma com a sua cor natural; uma cor escolhida no painel vale para todas. */
const MARKS = [
  { key: "ok", name: "Certo", c: [0.07, 0.53, 0.26], body: (C) => `<path d="M14 54 L40 80 L88 22" fill="none" stroke="${C}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>` },
  { key: "seta", name: "Seta", c: [0.1, 0.4, 0.86], body: (C) => `<path d="M10 40 H56 V20 L92 50 L56 80 V60 H10 Z" fill="none" stroke="${C}" stroke-width="8" stroke-linejoin="round"/>` },
  { key: "x", name: "Errado", c: [0.84, 0.1, 0.12], body: (C) => `<path d="M20 20 L80 80 M80 20 L20 80" stroke="${C}" stroke-width="14" stroke-linecap="round"/>` },
  { key: "estrela", name: "Estrela", c: [0.93, 0.6, 0.05], body: (C) => `<path d="M50 6 L62 38 L96 39 L69 60 L79 93 L50 74 L21 93 L31 60 L4 39 L38 38 Z" fill="${C}" stroke="${C}" stroke-width="4" stroke-linejoin="round"/>` },
  { key: "coracao", name: "Coração", c: [0.84, 0.1, 0.12], body: (C) => `<path d="M50 88 C20 66 6 50 6 32 C6 18 17 8 30 8 C40 8 47 14 50 22 C53 14 60 8 70 8 C83 8 94 18 94 32 C94 50 80 66 50 88 Z" fill="${C}"/>` },
  { key: "duvida", name: "Dúvida", c: [0.93, 0.47, 0.05], body: (C) => `<path d="M30 32 C30 18 40 10 52 10 C66 10 74 20 74 30 C74 44 56 46 54 62 L54 68" fill="none" stroke="${C}" stroke-width="12" stroke-linecap="round"/><circle cx="54" cy="86" r="7.5" fill="${C}"/>` },
];
const MK = { color: prefs.get("mkColor", null), mm: prefs.get("mkSize", 10) };
const markOf = (key) => MARKS.find((m) => m.key === key);
function markSvg(def) {
  const C = rgbHex(MK.color || def.c);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${def.body(C)}</svg>`;
}
/** Tamanho na folha: o escolhido no painel (mm de altura; padrão 10 mm, igual aos carimbos de texto). */
function markSize() { const s = MK.mm * 72 / 25.4; return [s, s]; }
async function markPlace(i, rect, item) {
  const def = markOf(item.key);
  let png;
  try { png = await svgToPng(markSvg(def), 400, 400); } catch (e) { toast("Não foi possível desenhar a marca.", { kind: "warn" }); return 0; }
  return objAdd(i, { kind: "image", data: png, x: rect[0], y: rect[1], w: rect[2] - rect[0], h: rect[3] - rect[1], name: def.name, layer: "Marcas" }, "marca " + def.name.toLowerCase());
}
function markPanelSection() {
  const tiles = MARKS.map((def) => {
    const item = { id: "mk-" + def.key, type: "mark", key: def.key }, on = Lib.pick && Lib.pick.id === item.id;
    const t = el("div", { class: "lib-item mk" + (on ? " on" : ""), role: "button", tabindex: "0", title: def.name, "aria-label": def.name }, [
      el("img", { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markSvg(def)), alt: "" }), libBadge("m:" + def.name),
    ]);
    t.addEventListener("click", () => { Lib.pick = on ? null : item; renderPanel(); });
    t.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t.click(); } });
    return t;
  });
  return P_.sec("Marcas", [
    el("div", { class: "lib mks" }, tiles),
    el("div", { class: "row" }, [
      P_.swatches(PALETTE, MK.color, (c) => { MK.color = sameColor(c, MK.color) ? null : c; prefs.set("mkColor", MK.color); renderPanel(); }),
    ]),
    P_.sizeMm(MK.mm, { min: 3, max: 200, onChange: (v) => { MK.mm = v; prefs.set("mkSize", v); renderPanel(); } }),
    P_.hint(MK.color ? "Todas na cor escolhida. Clique na mesma cor de novo para voltar às cores de cada marca." : "Cada marca na sua cor. Escolha uma cor para usar em todas."),
  ]);
}

// ------------------------------------------------------------------ nuvem de revisão numerada

const Rev = { byDoc: new Map(), on: prefs.get("revOn", false), placing: false };
function revState() {
  let s = Rev.byDoc.get(Tabs.active);
  if (!s) { s = { n: 1, desc: "", list: [] }; Rev.byDoc.set(Tabs.active, s); }
  return s;
}

/** Triângulo com o número da revisão, colado no canto da nuvem. */
async function revTag(i, rect, color) {
  const s = revState(), n = s.n;
  const C = rgbHex(color);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="108" viewBox="0 0 120 108"><path d="M60 6 L114 102 L6 102 Z" fill="#fff" stroke="${C}" stroke-width="8" stroke-linejoin="round"/><text x="60" y="88" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${String(n).length > 1 ? 40 : 50}" text-anchor="middle" fill="${C}">${n}</text></svg>`;
  const png = await svgToPng(svg, 360, 324);
  const pg = Doc.pages[i], w = clamp(Math.min(pg.w, pg.h) / 45, 12, 30), h = w * 0.9;
  const x = clamp(rect[2] - w * 0.5, 0, pg.w - w), y = clamp(rect[1] - h * 0.6, 0, pg.h - h);
  await Engine.call("addObject", i, { kind: "image", data: png, x, y, w, h, name: "Revisão " + n, layer: "Revisões" });
  if (!s.list.some((r) => r.n === n)) s.list.push({ n, desc: s.desc.trim(), date: new Date().toLocaleDateString("pt-BR"), pages: [i + 1] });
  else { const r = s.list.find((x) => x.n === n); if (!r.pages.includes(i + 1)) r.pages.push(i + 1); if (s.desc.trim()) r.desc = s.desc.trim(); }
}

async function revPlaceTable(i, x, y) {
  Rev.placing = false;
  const s = revState();
  if (!s.list.length) { toast("Nenhuma revisão marcada ainda."); return; }
  const pg = Doc.pages[i], size = Math.round(clamp(Math.min(pg.w, pg.h) / 80, 6, 12) * 2) / 2;
  const rows = [T("TABELA DE REVISÕES"), T("REV.   DATA          DESCRIÇÃO")].concat(s.list.slice().sort((a, b) => a.n - b.n).map((r) => `${String(r.n).padEnd(6)} ${r.date}    ${r.desc || "—"}`));
  const id = await objAdd(i, { kind: "text", text: rows.join("\n"), px: x, py: y, font: "mono", size, color: [0, 0, 0], layer: "Revisões" }, "tabela de revisões");
  if (id) toast("Tabela de revisões inserida. Duplo clique (com Selecionar) para editar.");
}

Tools.cloud = {
  id: "cloud", label: "Nuvem de revisão", short: "Nuvem", icon: "cloud", key: "C", cursor: "cross",
  undoBar: { many: "nuvens", one: "nuvem", match: (o) => o.kind === "cloud" },
  panel() {
    const s = revState();
    const desc = el("input", { class: "field", type: "text", maxlength: "80", placeholder: "O que mudou (vai para a tabela)", "aria-label": "Descrição da revisão" });
    desc.value = s.desc;
    desc.addEventListener("input", () => { s.desc = desc.value; });
    return strokePanel("cloud", "Arraste em volta do que foi revisado. Um clique solto põe uma nuvem de tamanho padrão.").concat([
      P_.sec("Revisão", [
        P_.check("Numerar a nuvem (triângulo com o nº da revisão)", Rev.on, (v) => { Rev.on = v; prefs.set("revOn", v); renderPanel(); }),
        Rev.on ? P_.num(s.n, { min: 0, max: 99, step: 1, unit: "nº da revisão", label: "Número da revisão", onChange: (v) => { s.n = v; renderPanel(); } }) : null,
        Rev.on ? desc : null,
        s.list.length ? el("div", { class: "mklist" }, s.list.slice().sort((a, b) => a.n - b.n).map((r) => el("div", { class: "mk" }, [
          el("span", { class: "mk-p", text: "R" + r.n }), el("span", { class: "mk-t", text: r.desc || "(sem descrição)" }), el("span", { class: "mk-v", text: r.date }),
          el("button", { class: "mk-x", title: "Tirar da tabela", onclick: () => { s.list.splice(s.list.indexOf(r), 1); renderPanel(); } }, [ic("x", 16)]),
        ]))) : null,
        el("div", { class: "row" }, [P_.btn("Inserir tabela de revisões", "text", () => { Rev.placing = true; toast("Clique na folha onde a tabela deve ficar."); setCursor("copy"); }, "grow", { disabled: !s.list.length })]),
      ]),
    ]);
  },
  hover(e, at) { setCursor(at && at.inside ? (Rev.placing ? "copy" : "cross") : ""); },
  down(e, at) {
    if (!at.inside) return null;
    const i = at.page;
    if (Rev.placing) return { up: (ev, moved) => { if (!moved) revPlaceTable(i, at.x, at.y); } };
    return areaDrag(i, at, "m-draw", async (r, start) => {
      const st = Style.cloud;
      if (!r) {
        const pg = Doc.pages[i], w = 110, h = 64;
        r = [clamp(start[0] - w / 2, 0, pg.w - w), clamp(start[1] - h / 2, 0, pg.h - h), 0, 0];
        r[2] = r[0] + w; r[3] = r[1] + h;
      }
      if (!Rev.on) { objAdd(i, { kind: "cloud", rect: r, color: st.color, width: st.width }, "nuvem de revisão"); return; }
      const ok = await run(async () => {
        await Engine.call("addObject", i, { kind: "cloud", rect: r, color: st.color, width: st.width, layer: "Revisões" });
        await revTag(i, r, st.color);
        return true;
      });
      if (!ok) return;
      await pagesChanged([i]);
      logAction(`Nuvem da revisão ${revState().n} na folha ${i + 1}`);
      renderPanel();
    });
  },
  escape() { if (Rev.placing) { Rev.placing = false; return true; } return false; },
};

bus.on("doc:close", () => { for (const id of [...Rev.byDoc.keys()]) if (!Tabs.list.some((t) => t.id === id)) Rev.byDoc.delete(id); });
