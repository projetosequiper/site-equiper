/*
 * Carimbos, assinaturas e imagens: uma biblioteca guardada neste computador para reusar.
 */

const BUILTIN_STAMPS = [
  { id: "b-aprovado", type: "stamp", text: "APROVADO", color: [0.07, 0.53, 0.26] },
  { id: "b-liberado", type: "stamp", text: "LIBERADO PARA OBRA", color: [0.07, 0.53, 0.26] },
  { id: "b-revisado", type: "stamp", text: "REVISADO", color: [0.1, 0.4, 0.86] },
  { id: "b-copia", type: "stamp", text: "CÓPIA CONTROLADA", color: [0.1, 0.4, 0.86] },
  { id: "b-prelim", type: "stamp", text: "PRELIMINAR", color: [0.93, 0.47, 0.05] },
  { id: "b-asbuilt", type: "stamp", text: "AS BUILT", color: [0, 0, 0] },
  { id: "b-naoaprov", type: "stamp", text: "NÃO APROVADO", color: [0.84, 0.1, 0.12] },
  { id: "b-cancelado", type: "stamp", text: "CANCELADO", color: [0.84, 0.1, 0.12] },
];

/** Texto do carimbo: os prontos saem no idioma do programa; os que o usuário criou, como ele escreveu. */
const stampText = (item) => (String(item.id || "").startsWith("b-") ? tr(item.text) : item.text);

const Lib = {
  items: [], loaded: false, pick: null, urls: new Map(),
  sub: prefs.get("stampSub", true), who: prefs.get("stampName", ""),
  clearWhite: prefs.get("clearWhite", true), mm: prefs.get("stampSize", 10),   // altura do carimbo de texto (sem nome e data), em mm
  draft: { text: "", color: [0.84, 0.1, 0.12] },
  counts: null,          // Map key → { key, kind, label, n, pages } do que já foi colocado neste PDF
  rot: 0,                // giro (graus, horário) das próximas peças colocadas
};
let PlaceRot = 0;        // giro aplicado por objAdd enquanto libPlace coloca uma peça

/** Medida da caixa em volta de uma peça w×h girada `deg` graus. */
function rotBox(w, h, deg) {
  const t = deg * Math.PI / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
  return [w * c + h * s, w * s + h * c];
}
/** Contorno (polígono) de uma peça w×h centrada em (cx, cy), girada `deg` graus. */
function rotPoly(cx, cy, w, h, deg) {
  const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}
const polySvg = (pts, cls) => `<polygon class="${cls}" points="${pts.map((p) => p.join(",")).join(" ")}"/>`;
function libRotSet(v) {
  Lib.rot = Math.round(((((v % 360) + 540) % 360) - 180) * 10) / 10;
  if (Lib.rot === -180) Lib.rot = 180;
  renderPanel();
  if (Tool === Tools.library && Lib.last) Tools.library.hover(Lib.last.e, Lib.last.at);
}
function libRotSection() {
  return el("div", { class: "row rot-row" }, [
    el("span", { class: "unit", text: "Girar ao colocar" }),
    P_.btn("", "rotL", () => libRotSet(Lib.rot - 90), "", { title: "90° para a esquerda (Shift+R)" }),
    el("button", { class: "btn rot-val" + (Lib.rot ? " on" : ""), title: Lib.rot ? "Voltar a 0°" : "Digitar o ângulo", text: fmtRot(Lib.rot), onclick: async () => {
      if (Lib.rot) { libRotSet(0); return; }
      const v = await promptText({ title: "Girar ao colocar", label: "Ângulo em graus, no sentido do relógio", value: "0", placeholder: "Ex.: 45" });
      if (v == null) return;
      const n = parseFloat(String(v).replace(",", "."));
      if (isFinite(n)) libRotSet(n);
    } }),
    P_.btn("", "rotR", () => libRotSet(Lib.rot + 90), "", { title: "90° para a direita (R)" }),
  ]);
}

/** Conta os carimbos, marcas e equipamentos já colocados no PDF aberto (para os números nos quadradinhos). */
async function libCount() {
  if (!Doc.open) { Lib.counts = null; return; }
  const ep = Doc.changeId;
  let list;
  try { list = await Engine.call("countPlaced"); } catch (e) { return; }
  if (ep !== Doc.changeId) return;
  Lib.counts = new Map(list.map((g) => [g.key, g]));
  if (Tool === Tools.library) renderPanel();
}
let libCountTimer = 0;
function libCountSoon() {
  if (Tool !== Tools.library) { Lib.counts = null; return; }
  clearTimeout(libCountTimer);
  libCountTimer = setTimeout(libCount, 150);
}
bus.on("doc:pages", libCountSoon);
bus.on("doc:struct", libCountSoon);
bus.on("doc:open", libCountSoon);
/** Número no canto do quadradinho: quantos já estão no PDF. */
function libBadge(key) {
  const g = Lib.counts && Lib.counts.get(key);
  if (!g) return null;
  return el("span", { class: "lib-n", title: `${g.n} neste PDF (${g.pages.length === 1 ? "folha " : "folhas "}${g.pages.join(", ")})`, text: String(g.n) });
}
/** Lista "Já colocados neste PDF", parecida com a de Contar. */
function libCountSection() {
  if (!Lib.counts || !Lib.counts.size) return null;
  const order = { mark: 0, equip: 1, stamp: 2 };
  const list = [...Lib.counts.values()].sort((a, b) => order[a.kind] - order[b.kind] || a.label.localeCompare(b.label));
  const name = (g) => g.kind === "equip" ? equipOf(g.label).name : g.label;
  const multi = Doc.count > 1;
  const rows = list.map((g) => el("div", { class: "lib-count-row" }, [
    el("span", { class: "grow", text: name(g) }),
    multi ? el("small", { class: "hint", text: (g.pages.length === 1 ? "folha " : "folhas ") + g.pages.join(", ") }) : null,
    el("b", { text: String(g.n) }),
  ]));
  const copy = () => {
    const txt = ["Item\tQuantidade" + (multi ? "\tFolhas" : "")].concat(list.map((g) => name(g) + "\t" + g.n + (multi ? "\t" + g.pages.join(", ") : ""))).join("\n");
    clipWrite(txt).then((ok) => toast(ok ? "Contagem copiada. Cole no Excel, no e-mail ou no WhatsApp." : "Não foi possível copiar.", ok ? {} : { kind: "warn" }));
  };
  return P_.sec("Já colocados neste PDF", [el("div", { class: "lib-count" }, rows), P_.btn("Copiar contagem", "copy", copy, "full")]);
}

async function libLoad() {
  Lib.items = (await idb.all("stamps")).sort((a, b) => (a.created || 0) - (b.created || 0));
  Lib.loaded = true;
  if (Tool === Tools.library) renderPanel();
}
function libUrl(item) {
  let u = Lib.urls.get(item.id);
  if (!u) { u = URL.createObjectURL(new Blob([item.bytes], { type: "image/png" })); Lib.urls.set(item.id, u); }
  return u;
}
const todayBR = () => new Date().toLocaleDateString("pt-BR");
function stampSub() { return Lib.sub ? [Lib.who.trim(), todayBR()].filter(Boolean).join(" · ") : ""; }

/** Proporção (largura/altura) do carimbo, igual à que o motor vai desenhar. */
const measureCtx = document.createElement("canvas").getContext("2d");
function stampAspect(text, sub) {
  measureCtx.font = "bold 18px Arial, Helvetica, sans-serif";
  const tw = measureCtx.measureText(text || "").width;
  measureCtx.font = "8px Arial, Helvetica, sans-serif";
  const sw = sub ? measureCtx.measureText(sub).width : 0;
  return (Math.max(tw, sw) + 28) / (sub ? 50 : 38);
}

/** Tamanho padrão (pt) do item escolhido na página. */
function libSize(item, pg, i) {
  if (item.type === "equip") return equipSize(item, pg, i);
  if (item.type === "mark") return markSize();
  if (item.type === "image") {
    let w = Math.min(150, pg.w * 0.3), h = w * item.h / item.w;
    if (h > pg.h * 0.25) { h = pg.h * 0.25; w = h * item.w / item.h; }
    return [w, h];
  }
  const h0 = Lib.mm * 72 / 25.4, sub = stampSub(), h = sub ? h0 * 36 / 28 : h0;
  return [h * stampAspect(stampText(item), sub), h];
}

/** Lê uma imagem, reduz se for enorme e, se pedido, deixa o fundo branco transparente. */
async function libImport(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { toast("Não foi possível ler esta imagem. Use PNG ou JPG.", { kind: "warn" }); return; }
  const max = 1800, sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * sc)), h = Math.max(1, Math.round(bmp.height * sc));
  const cv = el("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d");
  ctx.drawImage(bmp, 0, 0, w, h);
  if (Lib.clearWhite) {
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let k = 0; k < d.length; k += 4) {
      const lum = 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
      if (lum >= 238) d[k + 3] = 0;
      else if (lum > 170) d[k + 3] = Math.round(d[k + 3] * (238 - lum) / 68);
    }
    ctx.putImageData(img, 0, 0);
  }
  const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const item = { id: uid(), type: "image", name: file.name.replace(/\.[^.]+$/, ""), w, h, bytes, created: Date.now() };
  if (!(await idb.put("stamps", item))) toast("A imagem foi carregada, mas não pôde ser guardada neste computador.", { kind: "warn" });
  Lib.items.push(item);
  Lib.pick = item;
  renderPanel();
  toast("Imagem guardada. Clique na folha para colocar.");
}

async function libDelete(item) {
  if (!(await confirmDialog("Remover da biblioteca?", `“${item.name || item.text}” deixa de aparecer na lista. O que já foi colocado nos PDFs não muda.`, "Remover", true))) return;
  await idb.del("stamps", item.id);
  Lib.items = Lib.items.filter((x) => x.id !== item.id);
  if (Lib.urls.has(item.id)) { URL.revokeObjectURL(Lib.urls.get(item.id)); Lib.urls.delete(item.id); }
  if (Lib.pick === item) Lib.pick = null;
  renderPanel();
}

async function libSaveStamp() {
  const text = Lib.draft.text.trim().toUpperCase();
  if (!text) { toast("Escreva o texto do carimbo."); return; }
  const item = { id: uid(), type: "stamp", text, color: Lib.draft.color, created: Date.now() };
  await idb.put("stamps", item);
  Lib.items.push(item);
  Lib.pick = item;
  Lib.draft.text = "";
  renderPanel();
}

async function libPlace(i, rect) {
  const item = Lib.pick;
  if (!item) return;
  let id;
  PlaceRot = Lib.rot || 0;
  try {
  if (item.type === "equip") {
    id = await equipPlace(i, rect, item);
  } else if (item.type === "mark") {
    id = await markPlace(i, rect, item);
  } else if (item.type === "image") {
    id = await objAdd(i, { kind: "image", data: item.bytes.slice(), x: rect[0], y: rect[1], w: rect[2] - rect[0], h: rect[3] - rect[1], name: item.name }, item.name ? "imagem “" + item.name + "”" : "imagem");
  } else {
    id = await objAdd(i, { kind: "stamp", text: stampText(item), sub: stampSub(), color: item.color, x: rect[0], y: rect[1], h: rect[3] - rect[1] }, "carimbo " + stampText(item));
  }
  } finally { PlaceRot = 0; }
  if (id && item.type !== "image") { renderPanel(); return; }   // continua escolhido: dá para carimbar vários seguidos (e desfazer não para o carimbo)
  if (id) { setTool("select"); select(i, id); }
}

function libTile(item, custom) {
  const on = Lib.pick && Lib.pick.id === item.id;
  const kids = [];
  if (item.type === "image") kids.push(el("img", { src: libUrl(item), alt: item.name || "imagem" }));
  else {
    const prev = el("div", { class: "stamp-prev" }, [item.text, Lib.sub && stampSub() ? el("small", { text: stampSub() }) : null]);
    prev.style.setProperty("--c", rgbCss(item.color));
    kids.push(prev);
    kids.push(libBadge("s:" + stampText(item)));
  }
  const t = el("div", { class: "lib-item" + (item.type === "image" ? " img" : "") + (on ? " on" : ""), role: "button", tabindex: "0", title: item.type === "image" ? (item.name || "Imagem") : item.text }, kids);
  t.addEventListener("click", () => { Lib.pick = on ? null : item; renderPanel(); });
  t.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t.click(); } });
  if (custom) {
    const del = el("button", { class: "lib-del", title: "Remover da biblioteca" }, [ic("x", 14)]);
    del.addEventListener("click", (e) => { e.stopPropagation(); libDelete(item); });
    t.append(del);
  }
  return t;
}

Tools.library = {
  id: "library", label: "Carimbos, equipamentos e assinaturas", short: "Carimbos", icon: "stamp", key: "K", cursor: "copy",
  // Limpar tudo: carimbos, marcas e equipamentos; assinaturas e imagens ficam (apague com Selecionar)
  undoBar: { many: "carimbos, marcas e equipamentos", one: "carimbo, marca ou equipamento",
    match: (o) => o.kind === "stamp" || (o.kind === "image" && (layerOf(o) === "Marcas" || EQUIP_CATS.includes(layerOf(o)))),
    after: () => { if (typeof libCount === "function") libCount(); } },
  enter() {
    if (!Lib.loaded) libLoad(); libCount();
    // os equipamentos em escala usam a calibração feita em qualquer ferramenta (guardada no croqui ou na água quente)
    if (Doc.open && typeof docScaleAdoptPage === "function") docScaleAdoptPage(View.page).then((got) => { if (got && Tool && Tool.id === "library") renderPanel(); });
  },
  leave() { ovClear("tool"); },
  panel() {
    const images = Lib.items.filter((x) => x.type === "image"), stamps = Lib.items.filter((x) => x.type === "stamp");
    const add = el("button", { class: "lib-item", title: "Adicionar uma imagem (PNG ou JPG)", onclick: () => $("imageInput").click() }, [el("span", { class: "hint", style: { display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" } }, [ic("upload", 20), "Adicionar"])]);
    const name = el("input", { class: "field", type: "text", placeholder: "Seu nome (opcional)", "aria-label": "Nome no carimbo" });
    name.value = Lib.who;
    name.addEventListener("change", () => { Lib.who = name.value; prefs.set("stampName", Lib.who); renderPanel(); });
    const draft = el("input", { class: "field", type: "text", placeholder: "Ex.: CONFERIDO", maxlength: "40", "aria-label": "Texto do novo carimbo" });
    draft.value = Lib.draft.text;
    draft.addEventListener("input", () => { Lib.draft.text = draft.value; });
    draft.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); libSaveStamp(); } });
    return [
      P_.sec(null, [P_.hint(Lib.pick
        ? (Lib.pick.type === "image" ? "Agora clique na folha para colocar. Arraste para escolher o tamanho."
          : "Clique na folha quantas vezes quiser: continua escolhido. Arraste para escolher o tamanho. Esc para parar; para mover um já colocado, use Selecionar.")
        : "Escolha um item e clique na folha. Depois dá para mover e mudar o tamanho.")]),
      P_.sec(null, [libRotSection(), Lib.rot ? P_.hint("O giro vale para as próximas peças colocadas. <kbd>R</kbd> e <kbd>Shift</kbd>+<kbd>R</kbd> giram 90° enquanto escolhe o lugar.") : null]),
      markPanelSection(),
      equipPanelSection(),
      P_.sec("Assinaturas e imagens", [
        el("div", { class: "lib" }, [...images.map((x) => libTile(x, true)), add]),
        P_.check("Tirar o fundo branco ao adicionar", Lib.clearWhite, (v) => { Lib.clearWhite = v; prefs.set("clearWhite", v); }, "Bom para assinatura escaneada ou fotografada em papel branco."),
      ]),
      P_.sec("Carimbos", [
        el("div", { class: "lib" }, [...BUILTIN_STAMPS.map((x) => libTile(x, false)), ...stamps.map((x) => libTile(x, true))]),
        P_.sizeMm(Lib.mm, { min: 3, max: 200, onChange: (v) => { Lib.mm = v; prefs.set("stampSize", v); renderPanel(); } }),
        P_.check("Incluir nome e data", Lib.sub, (v) => { Lib.sub = v; prefs.set("stampSub", v); renderPanel(); }),
        Lib.sub ? name : null,
      ]),
      libCountSection(),
      P_.sec("Novo carimbo", [
        draft,
        P_.swatches(PALETTE, Lib.draft.color, (c) => { Lib.draft.color = c; renderPanel(); setTimeout(() => { const f = $$("#panel input[maxlength]")[0]; if (f) f.focus(); }, 0); }),
        P_.btn("Guardar carimbo", "plus", libSaveStamp, "full"),
      ]),
    ];
  },
  hover(e, at) {
    ovClear("tool");
    Lib.last = e && at ? { e, at } : null;
    if (!e || !at || !at.inside || !Lib.pick) { setCursor(Lib.pick ? "copy" : ""); return; }
    const pg = Doc.pages[at.page], [w, h] = libSize(Lib.pick, pg, at.page);
    if (Lib.rot) {
      // contorno girado e um risco do centro até o lado de cima da peça (mostra para onde ela aponta)
      const poly = rotPoly(at.x, at.y, w, h, Lib.rot), tx = (poly[0][0] + poly[1][0]) / 2, ty = (poly[0][1] + poly[1][1]) / 2;
      ovSet(at.page, "tool", polySvg(poly, "m-draw fill") + `<line class="m-draw" x1="${at.x}" y1="${at.y}" x2="${tx}" y2="${ty}"/>`);
    } else {
      const x = clamp(at.x - w / 2, 0, Math.max(0, pg.w - w)), y = clamp(at.y - h / 2, 0, Math.max(0, pg.h - h));
      ovSet(at.page, "tool", svgRect([x, y, x + w, y + h], "m-draw fill"));
    }
    setCursor("copy");
  },
  keydown(e) {
    if (Lib.pick && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "r") { libRotSet(Lib.rot + (e.shiftKey ? -90 : 90)); return true; }
    return false;
  },
  down(e, at) {
    if (!at.inside) return null;
    if (!Lib.pick) { toast("Escolha um carimbo ou uma imagem no painel."); return null; }
    const i = at.page, pg = Doc.pages[i], item = Lib.pick, [w0, h0] = libSize(item, pg, i), rot = Lib.rot || 0;
    const [bw0, bh0] = rotBox(w0, h0, rot), ratio = bw0 / bh0;    // a caixa arrastada é a da peça já girada
    const x0 = at.x, y0 = at.y;
    let r = null;
    return {
      move(ev) {
        const p = ptOn(i, ev);
        let w = Math.abs(p[0] - x0), h = Math.abs(p[1] - y0);
        if (w / ratio > h) h = w / ratio; else w = h * ratio;
        const x = p[0] < x0 ? x0 - w : x0, y = p[1] < y0 ? y0 - h : y0;
        const k = w / bw0, cx = x + w / 2, cy = y + h / 2;
        r = [cx - w0 * k / 2, cy - h0 * k / 2, cx + w0 * k / 2, cy + h0 * k / 2];     // sem giro, no mesmo centro
        ovSet(i, "tool", rot ? polySvg(rotPoly(cx, cy, w0 * k, h0 * k, rot), "m-draw fill") : svgRect(r, "m-draw fill"));
      },
      up(ev, moved) {
        ovSet(i, "tool", "");
        if (!moved || !r || r[2] - r[0] < 6) {
          if (rot) r = [x0 - w0 / 2, y0 - h0 / 2, x0 + w0 / 2, y0 + h0 / 2];
          else {
            const x = clamp(x0 - w0 / 2, 0, Math.max(0, pg.w - w0)), y = clamp(y0 - h0 / 2, 0, Math.max(0, pg.h - h0));
            r = [x, y, x + w0, y + h0];
          }
        }
        libPlace(i, r);
      },
      cancel() { ovSet(i, "tool", ""); },
    };
  },
  escape() { if (Lib.pick) { Lib.pick = null; ovClear("tool"); renderPanel(); return true; } return false; },
};

$("imageInput").addEventListener("change", async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (f) await libImport(f);
});
