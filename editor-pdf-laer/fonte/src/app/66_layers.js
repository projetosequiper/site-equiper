/*
 * Camadas das marcações: cada objeto do editor fica numa camada (Geral, Hidráulica, Elétrica…).
 * Dá para esconder uma camada na tela e, ao salvar, deixar de fora o que está escondido
 * (por exemplo, mandar ao cliente só a parte de hidráulica).
 */

const DEFAULT_LAYERS = ["Geral", "Hidráulica", "Esgoto e pluvial", "Gás", "Elétrica", "Piscina", "Sauna", "Revisões"];
const Layers = { hidden: new Set(), cur: prefs.get("layerCur", "Geral") };

const layerOf = (d) => (d && d.ours ? ((d.props && d.props.layer) || "Geral") : null);
function layerHidden(d) { const l = layerOf(d); return !!l && Layers.hidden.has(l); }
function layerNames(extra) {
  const set = new Set(DEFAULT_LAYERS.concat(prefs.get("layersCustom", [])));
  for (const st of PV) if (st && st.objList) for (const o of st.objList) { const l = layerOf(o); if (l) set.add(l); }
  for (const l of extra || []) set.add(l);
  return [...set];
}

/** Mostra/esconde na tela os objetos conforme as camadas. */
function layersApply() {
  for (const st of PV) {
    if (!st || !st.near) continue;
    for (const o of st.objs.values()) o.canvas.hidden = layerHidden(o.d);
  }
  if (Sel) { const o = selObj(); if (o && layerHidden(o)) select(null); }
  layersChip();
}
bus.on("objects:loaded", (i) => { const st = PV[i]; if (st && Layers.hidden.size) for (const o of st.objs.values()) o.canvas.hidden = layerHidden(o.d); });

function layersChip() {
  const b = $("lgLayers");
  if (!b) return;
  b.hidden = !Doc.open;
  $("lgLayersN").textContent = Layers.hidden.size ? `${Layers.cur} · ${Layers.hidden.size} oculta${Layers.hidden.size > 1 ? "s" : ""}` : Layers.cur;
  b.classList.toggle("warn", Layers.hidden.size > 0);
}

/** Conta os objetos do editor por camada, em todas as folhas. */
async function layersCount() {
  const count = new Map();
  for (let i = 0; i < Doc.count; i++) {
    let list = PV[i] && PV[i].near && Doc.rev[i] === PV[i].baseRev ? PV[i].objList : null;
    if (!list) { try { list = await Engine.call("objects", i); } catch (e) { list = []; } }
    for (const o of list) { const l = layerOf(o); if (l) count.set(l, (count.get(l) || 0) + 1); }
  }
  return count;
}

async function layersDialog() {
  const count = await run(layersCount);
  if (!count) return;
  const body = el("div", { class: "help layers" });
  const build = () => {
    body.textContent = "";
    const names = layerNames([...count.keys()]);
    body.append(
      el("p", { class: "hint", text: "Desmarque o olho para esconder uma camada. Ao salvar com camadas escondidas, o editor pergunta se elas ficam de fora do arquivo." }),
      el("div", { class: "layer-list" }, names.map((n) => {
        const eye = el("input", { type: "checkbox", title: "Mostrar" });
        eye.checked = !Layers.hidden.has(n);
        eye.addEventListener("change", () => { if (eye.checked) Layers.hidden.delete(n); else Layers.hidden.add(n); layersApply(); });
        const cur = el("input", { type: "radio", name: "layerCur", title: "Novas marcações entram nesta camada" });
        cur.checked = Layers.cur === n;
        cur.addEventListener("change", () => { Layers.cur = n; prefs.set("layerCur", n); layersChip(); });
        return el("div", { class: "layer-row" }, [
          el("label", { class: "lay-eye" }, [eye, el("span", { text: n })]),
          el("span", { class: "lay-n", text: count.get(n) ? String(count.get(n)) : "" }),
          el("label", { class: "lay-cur" }, [cur, el("span", { text: "atual" })]),
        ]);
      })),
      el("div", { class: "row" }, [
        P_.btn("Nova camada", "plus", async () => {
          const t = await promptText({ title: "Nova camada", label: "Nome", value: "", okLabel: "Criar", text: "Ex.: Ar-condicionado, Cliente" });
          if (!t || !t.trim()) return;
          const list = prefs.get("layersCustom", []);
          if (!list.includes(t.trim())) { list.push(t.trim()); prefs.set("layersCustom", list); }
          Layers.cur = t.trim(); prefs.set("layerCur", Layers.cur); layersChip(); build();
        }),
        P_.btn("Mostrar todas", "check", () => { Layers.hidden.clear(); layersApply(); build(); }),
      ]),
      el("p", { class: "hint", html: "A camada <b>atual</b> recebe as próximas marcações (textos, desenhos, setas…). Trajetos de rede, equipamentos e revisões vão sozinhos para a camada do sistema. Para trocar a camada de uma marcação, clique nela com o botão direito." }),
    );
  };
  build();
  await dialog({ title: "Camadas", body, actions: [{ label: "Fechar", value: null, kind: "primary" }] });
}

async function layerMove(i, o) {
  const names = layerNames();
  const body = el("div", { class: "help" }, [el("p", { text: "Mover esta marcação para a camada:" })]);
  const v = await dialog({
    title: "Camada", body,
    actions: [{ label: "Cancelar", value: null }],
    onMount: (b, done) => {
      b.append(el("div", { class: "lay-pick" }, names.map((n) => el("button", { class: "btn" + (layerOf(o) === n ? " primary" : ""), text: n, onclick: () => done(n) }))));
    },
  });
  if (!v || v === layerOf(o)) return;
  const r = await run(() => Engine.call("updateObject", i, o.id, { layer: v === "Geral" ? "" : v }));
  if (!r) return;
  await pagesChanged([i]);
  logAction(`Marcação movida para a camada ${v}`);
  if (Layers.hidden.has(v)) toast(`A camada ${v} está escondida: a marcação sumiu da tela.`);
}

/** Antes de salvar: se há camadas escondidas com marcações, pergunta se ficam de fora. Devolve a lista ou null (cancelado). */
async function layersForSave() {
  if (!Layers.hidden.size) return [];
  const count = await layersCount();
  const hid = [...Layers.hidden].filter((l) => count.get(l));
  if (!hid.length) return [];
  const n = hid.reduce((a, l) => a + count.get(l), 0);
  const v = await dialog({
    title: "Camadas escondidas",
    body: el("div", { class: "help" }, [
      el("p", { html: `Estão escondidas: <b>${hid.map(escapeHtml).join(", ")}</b> (${n} ${n === 1 ? "marcação" : "marcações"}).` }),
      el("p", { text: "Salvar o arquivo sem elas (bom para mandar só uma parte ao cliente) ou com tudo?" }),
    ]),
    actions: [{ label: "Cancelar", value: null }, { label: "Salvar com tudo", value: "all" }, { label: "Salvar sem as escondidas", value: "drop", kind: "primary" }],
  });
  if (!v) return null;
  return v === "drop" ? hid : [];
}

bus.on("doc:open", layersChip);
bus.on("doc:close", layersChip);
