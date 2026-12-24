/*
 * Arquivos: abrir (seletor, arrastar e soltar, "Abrir com"), recentes e salvar
 * (salvar como, salvar de novo no mesmo arquivo, salvar por cima do original).
 */

const FS = { open: typeof window.showOpenFilePicker === "function", save: typeof window.showSaveFilePicker === "function" };
const PDF_TYPES = [{ description: "Documento PDF", accept: { "application/pdf": [".pdf"] } }];
const OPEN_TYPES = [{ description: "PDF ou .zip com PDFs", accept: { "application/pdf": [".pdf"], "application/zip": [".zip"] } }];
const ZIP_TYPES = [{ description: "Arquivo compactado (.zip)", accept: { "application/zip": [".zip"] } }];
const isZipName = (f) => /\.zip$/i.test(f.name) || /^application\/(zip|x-zip-compressed)$/.test(f.type || "");
const SaveOpt = { keepEditable: prefs.get("keepEditable", false), cleanMeta: prefs.get("cleanMeta", false) };

function looksLikePdf(bytes) {
  const n = Math.min(bytes.length, 1024);
  for (let k = 0; k < n - 4; k++) if (bytes[k] === 0x25 && bytes[k + 1] === 0x50 && bytes[k + 2] === 0x44 && bytes[k + 3] === 0x46) return true; // %PDF
  return false;
}

/** Escolher um ou vários PDFs; cada um abre na sua aba. */
async function pickAndOpen() {
  if (FS.open) {
    let hs;
    try { hs = await window.showOpenFilePicker({ types: OPEN_TYPES, id: "eqp-abrir", multiple: true }); }
    catch (e) { if (e && e.name === "AbortError") return false; hs = null; }
    if (hs && hs.length) return (await Promise.all(hs.map((h) => openHandle(h)))).some(Boolean);
  }
  return new Promise((resolve) => {
    const input = $("fileInput");
    const onChange = async () => {
      input.removeEventListener("change", onChange);
      const files = [...(input.files || [])];
      input.value = "";
      resolve((await Promise.all(files.map((f) => openFile(f, null)))).some(Boolean));
    };
    input.addEventListener("change", onChange);
    input.click();
  });
}

function openHandle(h, opt) {
  return enqueueOpen(h.name || "arquivo", async () => {
    let f;
    try {
      if (h.queryPermission && (await h.queryPermission({ mode: "read" })) !== "granted" && (await h.requestPermission({ mode: "read" })) !== "granted") {
        toast(`Sem permissão para ler “${h.name}”.`, { kind: "warn" }); return false;
      }
      f = await h.getFile();
    } catch (e) {
      toast(e && e.name === "NotFoundError" ? `“${h.name}” não foi encontrado. Ele pode ter sido movido ou apagado.` : `Não foi possível ler “${h.name}” agora. Clique de novo nele para o navegador pedir a permissão.`, { kind: "warn" });
      return false;
    }
    return openFileNow(f, h, opt);
  });
}

/**
 * Fila de aberturas: um arquivo de cada vez, na ordem em que foram pedidos, venha de onde vier (Abrir,
 * arrastar, "Abrir com" do Windows, recentes). Sem a fila, vários pedidos chegando juntos se atropelavam
 * e alguns arquivos não abriam.
 */
const OpenQ = { chain: Promise.resolve(), pending: 0, total: 0, failed: [] };
function openFile(file, handle, opt) { return enqueueOpen(file.name, () => openFileNow(file, handle, opt)); }
function enqueueOpen(name, fn) {
  OpenQ.pending++; OpenQ.total++;
  const job = OpenQ.chain.then(() => bootReady).then(async () => {
    try {
      if (OpenQ.total > 1) setStatus(`Abrindo ${OpenQ.total - OpenQ.pending + 1} de ${OpenQ.total}: ${name}`);
      const ok = await fn();
      if (!ok) OpenQ.failed.push(name);
      return ok;
    } catch (e) {
      console.error(e);
      OpenQ.failed.push(name);
      return false;
    } finally {
      OpenQ.pending--;
      if (!OpenQ.pending) {
        if (OpenQ.total > 1 && OpenQ.failed.length) toast(`Abertos ${OpenQ.total - OpenQ.failed.length} de ${OpenQ.total}. Não abriram: ${OpenQ.failed.join(", ")}.`, { kind: "warn", ms: 10000 });
        else if (OpenQ.total > 1) setStatus(`${OpenQ.total} arquivos abertos.`);
        OpenQ.total = 0; OpenQ.failed = [];
      }
    }
  });
  OpenQ.chain = job.catch(() => {});
  return job;
}
async function openFileNow(file, handle, opt) {
  let bytes;
  try { bytes = new Uint8Array(await file.arrayBuffer()); }
  catch (e) { toast(`Não foi possível ler “${file.name}”. Ele pode estar aberto em outro programa ou ter sido movido.`, { kind: "warn", ms: 8000 }); return false; }
  if (looksLikeZip(bytes)) return openZipNow(file, bytes, handle);
  if (!looksLikePdf(bytes)) { toast(`“${file.name}” não é um PDF nem um .zip com PDFs.`, { kind: "warn" }); return false; }
  const ok = await openPdfBytes(bytes, file.name, handle, opt);
  if (ok) { saveLabel(); recentAdd(file, handle); }
  return ok;
}

/** Abre os PDFs de dentro de um .zip, cada um numa aba. */
async function openZipNow(file, bytes, handle) {
  let r;
  busy("Descompactando " + file.name + "…", null);
  try { r = await zipReadPdfs(bytes); }
  catch (e) { if (!e.user) console.error(e); toast(e.user ? e.message : `Não foi possível abrir “${file.name}”: ` + e.message, { kind: "warn", ms: 9000 }); return false; }
  finally { busyDone(); }
  if (!r.files.length) { toast(`“${file.name}” não tem nenhum PDF dentro.`, { kind: "warn", ms: 7000 }); return false; }
  const burst = "zip" + Date.now();
  let n = 0;
  for (const f of r.files) if (await openPdfBytes(f.data, f.name, null, { burst, zip: file.name })) n++;
  saveLabel();
  if (n) { logAction(`Aberto ${file.name}: ${n} ${n === 1 ? "PDF" : "PDFs"}`); recentAdd(file, handle, { zip: n }); }
  const left = r.files.length - n;
  if (r.other || left) toast(`${n} ${n === 1 ? "PDF aberto" : "PDFs abertos"} de “${file.name}”.` + (left ? ` ${left} não ${left === 1 ? "abriu" : "abriram"}.` : "") + (r.other ? ` ${r.other} ${r.other === 1 ? "arquivo que não é PDF ficou" : "arquivos que não são PDF ficaram"} de fora.` : ""), { ms: 8000 });
  return n > 0;
}

// ------------------------------------------------------------------ recentes

const Recents = { list: [], curId: null };

async function recentsLoad() {
  Recents.list = (await idb.all("recents")).sort((a, b) => b.when - a.when);
  recentsRender();
}
/**
 * A lista é a mesma para todas as janelas do editor. Quando uma janela abre um arquivo, avisa as outras;
 * e cada janela relê a lista ao voltar a ficar em foco (ex.: a tela inicial que ficou aberta enquanto
 * PDFs eram abertos pelo Windows em outra janela).
 */
const RecentsBC = (() => { try { return new BroadcastChannel(BRAND.p + "-recentes"); } catch (e) { return null; } })();
if (RecentsBC) RecentsBC.onmessage = () => recentsLoad();
function recentsTell() { if (RecentsBC) { try { RecentsBC.postMessage(1); } catch (e) { /* segue */ } } }
window.addEventListener("focus", () => recentsLoad());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") recentsLoad(); });
async function recentAdd(file, handle, extra) {
  Recents.curId = null;
  if (!handle || !Cfg.get("recents")) return;
  // relê do banco: outra janela pode ter mudado a lista
  try { Recents.list = (await idb.all("recents")).sort((a, b) => b.when - a.when); } catch (e) { /* segue com a da memória */ }
  let found = null;
  for (const r of Recents.list) { try { if (r.handle && (await r.handle.isSameEntry(handle))) { found = r; break; } } catch (e) { /* segue */ } }
  const rec = found || { id: uid(), thumb: null };
  Object.assign(rec, { name: file.name, size: file.size, when: Date.now(), handle, pages: extra && extra.zip ? 0 : Doc.count, zip: (extra && extra.zip) || 0, format: Doc.pages[0] ? sheetFormat(Doc.pages[0].w, Doc.pages[0].h) : "" });
  Recents.curId = rec.id;
  Recents.list = [rec, ...Recents.list.filter((r) => r !== rec)];
  for (const old of Recents.list.slice(8)) idb.del("recents", old.id);
  Recents.list = Recents.list.slice(0, 8);
  await idb.put("recents", rec);
  recentsTell();
  recentsRender();
  if (Keep.state !== true) storageKeep();   // há o que guardar: pede de novo ao navegador para não apagar por conta própria
}
bus.on("thumb:first", (canvas) => {
  const rec = Recents.list.find((r) => r.id === Recents.curId);
  if (!rec || rec.thumbDone) return;
  try {
    const c = el("canvas"), w = 68, h = Math.round(canvas.height / canvas.width * w);
    c.width = w; c.height = Math.max(1, h);
    c.getContext("2d").drawImage(canvas, 0, 0, w, c.height);
    rec.thumb = c.toDataURL("image/jpeg", 0.8);
    rec.thumbDone = true;
    idb.put("recents", rec).then(recentsTell);
    recentsRender();
  } catch (e) { /* sem miniatura */ }
});

function fmtWhen(t) {
  const d = new Date(t), now = new Date();
  const same = d.toDateString() === now.toDateString();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (same) return "hoje, " + hm;
  if (d.toDateString() === y.toDateString()) return "ontem, " + hm;
  return d.toLocaleDateString("pt-BR");
}

function recentsRender() {
  const box = $("recents"), list = $("recentList");
  box.hidden = !Cfg.get("recents");
  list.textContent = "";
  $("recentsClear").hidden = !Recents.list.length;
  if (!Recents.list.length) list.append(el("p", { class: "recents-empty", text: "Os PDFs que você abrir aparecem aqui, para reabrir com um clique." }));
  for (const r of Recents.list) {
    const b = el("button", { class: "recent", title: "Abrir " + r.name }, [
      el("span", { class: "rt" }, [r.thumb ? el("img", { src: r.thumb, alt: "" }) : ic("pages", 18)]),
      el("span", { class: "rn" }, [el("b", { text: r.name, translate: "no" }), el("small", { text: [fmtWhen(r.when), r.zip ? ".zip com " + r.zip + (r.zip === 1 ? " PDF" : " PDFs") : r.pages ? r.pages + (r.pages === 1 ? " folha" : " folhas") : "", fmtBytes(r.size || 0)].filter(Boolean).join(" · ") })]),
    ]);
    b.addEventListener("click", async () => {
      const ok = await openHandle(r.handle);
      // só sai da lista o arquivo que não existe mais (movido ou apagado); permissão negada ou não respondida não é motivo
      if (!ok && (await recentGone(r))) {
        Recents.list = Recents.list.filter((x) => x !== r);
        idb.del("recents", r.id);
        recentsRender();
      }
    });
    list.append(b);
  }
}
async function recentGone(r) { try { await r.handle.getFile(); return false; } catch (e) { return !!e && e.name === "NotFoundError"; } }
$("recentsClear").addEventListener("click", async () => { await idb.clear("recents"); Recents.list = []; recentsRender(); });

// ------------------------------------------------------------------ salvar

const baseName = () => Doc.name.replace(/\.pdf$/i, "");
/** Nome sugerido no Salvar como: o nome do arquivo + o texto de Configurações (padrão "_editado"). */
function editedName() { const b = baseName(), suf = cfgSuffix(); return (!suf || new RegExp(reEsc(suf) + "$", "i").test(b) ? b : b + suf) + ".pdf"; }

async function buildOutput(extra) {
  commitEditor();
  const drop = await layersForSave();
  if (drop === null) return null;
  busy("Preparando o PDF…", null);
  try {
    return await Engine.call("exportDoc", Object.assign({ flatten: !SaveOpt.keepEditable, cleanMeta: SaveOpt.cleanMeta, dropLayers: drop }, extra || {}));
  } finally { busyDone(); }
}

async function writeHandle(h, bytes) {
  try {
    if (h.queryPermission && (await h.queryPermission({ mode: "readwrite" })) !== "granted" && (await h.requestPermission({ mode: "readwrite" })) !== "granted") {
      toast("Sem permissão para gravar o arquivo.", { kind: "warn" }); return false;
    }
    const w = await h.createWritable();
    await w.write(bytes);
    await w.close();
    return true;
  } catch (e) {
    console.error(e);
    toast(e && e.name === "NoModificationAllowedError" ? "O arquivo está aberto em outro programa ou é só de leitura. Feche-o e tente de novo." : "Não foi possível gravar o arquivo: " + (e && e.message), { kind: "warn", ms: 8000 });
    return false;
  }
}

/** Salva bytes num arquivo escolhido pela pessoa (ou baixa, se o navegador não deixar escolher). */
async function saveBytesAs(bytes, name, types) {
  const zip = types === ZIP_TYPES;
  if (FS.save) {
    let h = null;
    try { h = await window.showSaveFilePicker({ suggestedName: name, types: types || PDF_TYPES, id: zip ? "eqp-salvar-zip" : types && types !== PDF_TYPES ? "eqp-salvar-outro" : "eqp-salvar" }); }
    catch (e) { if (e && e.name === "AbortError") return null; h = null; }
    if (h) return (await writeHandle(h, bytes)) ? h : null;
  }
  downloadBytes(bytes, name, Object.keys((types || PDF_TYPES)[0].accept)[0]);
  return { name, download: true };
}

/**
 * Salvar em .zip: só o arquivo da aba atual ou todas as abas (pergunta quando há mais de uma).
 * Nomes dentro do zip conforme Configurações (padrão: o PDF alterado leva o sufixo "_editado"; o que não foi, mantém o nome).
 */
async function saveZip() {
  if (!Doc.open) return false;
  commitEditor();
  tabStash();
  let tabs = [tabCur()];
  if (Tabs.list.length > 1) {
    const n = Tabs.list.length;
    const v = await dialog({
      title: "Salvar em .zip",
      body: el("div", { class: "help" }, [
        el("p", { text: "O que vai dentro do .zip?" }),
        el("ul", null, [
          el("li", { html: `<b>Só este arquivo:</b> ${escapeHtml(Doc.name)}` }),
          el("li", { html: `<b>Todas as abas:</b> os ${n} PDFs abertos nesta janela.` }),
        ]),
      ]),
      actions: [{ label: "Cancelar", value: null }, { label: "Só este arquivo", value: "one" }, { label: `Todas as ${n} abas`, value: "all", kind: "primary" }],
    });
    if (!v) return false;
    if (v === "all") tabs = Tabs.list.slice();
  }
  const drop = await layersForSave();
  if (drop === null) return false;
  const files = [], used = new Set();
  let baked = 0, zip = null;
  try {
    for (let k = 0; k < tabs.length; k++) {
      const t = tabs[k], st = t.id === Tabs.active ? Doc : t.state;
      busy(tabs.length > 1 ? `Preparando o .zip… ${k + 1} de ${tabs.length}` : "Preparando o .zip…", tabs.length > 1 ? k / tabs.length : null);
      const out = await Engine.callOn(t.id, "exportDoc", { flatten: !SaveOpt.keepEditable, cleanMeta: SaveOpt.cleanMeta, dropLayers: drop });
      baked += out.baked || 0;
      let base = st.name.replace(/\.pdf$/i, "");
      const suf = cfgSuffix(), zn = Cfg.get("zipNames");
      if (suf && (zn === "all" || (zn === "changed" && st.changeId > 0)) && !new RegExp(reEsc(suf) + "$", "i").test(base)) base += suf;
      let name = base + ".pdf";
      for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base} (${i}).pdf`;
      used.add(name.toLowerCase());
      files.push({ name, data: out.bytes });
    }
    busy("Compactando…", null);
    zip = await zipWrite(files);
  } catch (e) {
    console.error(e);
    toast(e.user ? e.message : "Não foi possível montar o .zip: " + e.message, { kind: "warn", ms: 8000 });
    return false;
  } finally { busyDone(); }
  // nome sugerido: o do zip de origem, o do arquivo, ou um nome com a data
  const zips = new Set(tabs.map((t) => (t.id === Tabs.active ? Doc : t.state).zipName || ""));
  let sug;
  const zsuf = cfgSuffix();
  if (zips.size === 1 && [...zips][0]) { const zb = [...zips][0].replace(/\.zip$/i, ""); sug = (zsuf && !new RegExp(reEsc(zsuf) + "$", "i").test(zb) ? zb + zsuf : zb) + ".zip"; }
  else if (tabs.length === 1) sug = files[0].name.replace(/\.pdf$/i, "") + ".zip";
  else sug = "PDFs_" + BRAND.short + "_" + new Date().toLocaleDateString("sv-SE") + ".zip";
  const h = await saveBytesAs(zip, sug, ZIP_TYPES);
  if (!h) return false;
  for (const t of tabs) { if (t.id === Tabs.active) Doc.savedChangeId = Doc.changeId; else t.state.savedChangeId = t.state.changeId; }
  updateChrome(); saveLabel();
  logAction(`Salvo ${h.name} com ${files.length} ${files.length === 1 ? "PDF" : "PDFs"}`);
  toast(`Salvo: ${h.name} (${files.length} ${files.length === 1 ? "PDF" : "PDFs"}, ${fmtBytes(zip.length)})`);
  return true;
}

function markSaved(name, out) {
  Doc.savedChangeId = Doc.changeId;
  updateChrome(); saveLabel();
  let extra = out.baked && !SaveOpt.keepEditable ? ` (${out.baked} ${out.baked === 1 ? "objeto incorporado" : "objetos incorporados"} à folha)` : "";
  if (out.dropped) extra += ` — sem ${out.dropped} ${out.dropped === 1 ? "marcação escondida" : "marcações escondidas"}`;
  logAction(`Salvo ${name}${extra}`);
  toast(`Salvo: ${name}`);
}

async function saveAs() {
  if (!Doc.open) return false;
  const out = await run(buildOutput);
  if (!out) return false;
  const h = await saveBytesAs(out.bytes, editedName());
  if (!h) return false;
  if (!h.download) { Doc.saveHandle = h; Doc.saveName = h.name; }
  markSaved(h.name, out);
  return true;
}

/** Ctrl+S: grava de novo no arquivo escolhido antes; na primeira vez, pergunta onde. */
async function save() {
  if (!Doc.open) return false;
  if (!Doc.saveHandle) return saveAs();
  const out = await run(buildOutput);
  if (!out) return false;
  if (!(await writeHandle(Doc.saveHandle, out.bytes))) return false;
  markSaved(Doc.saveName, out);
  return true;
}

// ------------------------------------------------------------------ reduzir o tamanho do PDF

/** Tentativas, da mais leve para a mais forte; para na primeira que cabe. */
const SHRINK_STEPS = [
  { dpi: 300, q: 85, label: "300 dpi", note: "qualidade de impressão" },
  { dpi: 220, q: 80, label: "220 dpi", note: "qualidade muito boa" },
  { dpi: 150, q: 75, requant: true, label: "150 dpi", note: "boa para ler na tela e imprimir" },
  { dpi: 120, q: 68, requant: true, label: "120 dpi", note: "boa para ler na tela" },
  { dpi: 96, q: 60, requant: true, label: "96 dpi", note: "fotos visivelmente mais simples" },
  { dpi: 72, q: 50, requant: true, label: "72 dpi", note: "fotos bem mais simples" },
];
/** Limite em bytes para "até N MB": folga de 3% para servir tanto a quem conta 1 MB = 1.000.000 quanto 1.048.576 bytes. */
const shrinkLimit = (mb) => Math.floor(mb * 1e6 * 0.97);
const reducedName = () => baseName().replace(/_reduzido$/i, "") + "_reduzido.pdf";

/**
 * Salvar › Reduzir o tamanho do PDF: recompacta sem perda e, se não couber no limite, diminui as fotos e imagens aos poucos
 * (só até caber). Sai um arquivo novo, que continua sendo um PDF normal. Textos e desenhos em linha não mudam.
 */
async function saveReduced() {
  if (!Doc.open) return false;
  commitEditor();
  let info = { signed: false };
  try { info = await Engine.call("shrinkInfo"); } catch (e) { /* segue sem o aviso */ }
  const mbIn = el("input", { class: "field", type: "number", min: "0.2", max: "500", step: "0.5", value: String(prefs.get("shrinkMb", 10)).replace(",", "."), "aria-label": "Tamanho máximo em MB", style: "width:86px" });
  const go = await dialog({
    title: "Reduzir o tamanho do PDF",
    body: el("div", { class: "help shrink-dlg" }, [
      el("p", { text: "O arquivo continua sendo um PDF normal e sai num arquivo novo; o que está aberto não muda." }),
      el("label", { class: "shrink-max" }, [el("span", { text: "Tamanho máximo" }), mbIn, el("span", { text: "MB" })]),
      el("p", { class: "shrink-hint", text: "10 MB é o limite para assinar no Gov.br." }),
      el("p", { text: "Primeiro o editor recompacta sem alterar nada. Se não couber, diminui a resolução das fotos e imagens aos poucos, só até caber. Textos e desenhos em linha ficam iguais." }),
      info.signed ? el("p", { class: "shrink-warn", html: "<b>Este PDF já tem assinatura digital.</b> Reduzir invalida a assinatura: reduza antes e assine depois." }) : null,
    ]),
    actions: [{ label: "Cancelar", value: null }, { label: "Reduzir", value: () => parseFloat(String(mbIn.value).replace(",", ".")), kind: "primary" }],
  });
  if (go == null) return false;
  const mb = go > 0 ? clamp(go, 0.2, 500) : 10;
  prefs.set("shrinkMb", mb);
  const limit = shrinkLimit(mb);
  const drop = await layersForSave();
  if (drop === null) return false;
  let stop = false, res = null, tried = [];
  const onStop = () => { stop = true; };
  try {
    busy("Preparando o PDF…", null, onStop);
    const st0 = await Engine.call("shrinkStart", { flatten: !SaveOpt.keepEditable, cleanMeta: SaveOpt.cleanMeta, dropLayers: drop });
    let size = st0.size, anyImg = false;
    if (!stop) {
      busy("Recompactando sem alterar nada…", 0.08, onStop);
      const r = await Engine.call("shrinkStep", { step: null }); size = Math.min(size, r.size); tried.push({ step: null, size: r.size });
    }
    for (let k = 0; k < SHRINK_STEPS.length && !stop && size > limit; k++) {
      const s = SHRINK_STEPS[k];
      busy(`Diminuindo fotos e imagens (${s.label})…`, 0.15 + 0.8 * k / SHRINK_STEPS.length, onStop);
      const r = await Engine.call("shrinkStep", { step: { dpi: s.dpi, q: s.q, requant: !!s.requant } });
      tried.push({ step: s, size: r.size, st: r.st });
      if (r.st.changed) anyImg = true;
      if (r.size < size) size = r.size;
      // sem imagem nenhuma para diminuir, as outras tentativas dariam o mesmo
      if (!r.st.eligible && !r.st.changed) break;
    }
    if (stop) { await Engine.call("shrinkCancel"); busyDone(); toast("Redução interrompida."); return false; }
    res = await Engine.call("shrinkTake");
    res.from = st0.size; res.anyImg = anyImg;
  } catch (e) {
    console.error(e); busyDone();
    try { await Engine.call("shrinkCancel"); } catch (e2) { /* segue */ }
    toast("Não foi possível reduzir o PDF: " + (e && e.message), { kind: "warn", ms: 8000 });
    return false;
  }
  busyDone();
  const size = res.bytes.length, fits = size <= limit, s = res.step && SHRINK_STEPS.find((x) => x.dpi === res.step.dpi);
  const orig = Doc.size || 0, from = Math.max(res.from, orig);
  const how = !res.step ? "Só recompactado: nada mudou nas folhas." : `Fotos e imagens em até ${s ? s.label : res.step.dpi + " dpi"} (${s ? s.note : ""}): ${res.st.changed} ${res.st.changed === 1 ? "imagem diminuída" : "imagens diminuídas"}. Textos e desenhos em linha ficaram iguais.`;
  const body = el("div", { class: "help shrink-dlg" }, [
    el("p", { class: "shrink-res" + (fits ? " ok" : " no"), html: `<b>${fmtBytes(from)}</b> → <b>${fmtBytes(size)}</b>` + (fits ? ` — cabe em ${fmtMb(mb)} MB` : ` — ainda acima de ${fmtMb(mb)} MB`) }),
    el("p", { text: size < from ? how : "Este PDF já estava compactado: não deu para diminuir." }),
    fits ? null : el("p", { text: res.anyImg || (res.st && res.st.images) ? "O que ainda pesa são desenhos em linha, textos ou imagens que o editor não altera (digitalização em preto e branco, cores especiais). Para caber, divida o arquivo em partes em Salvar › Extrair folhas." : "O peso deste PDF está nos desenhos em linha e nos textos, que o editor não altera. Para caber, divida o arquivo em partes em Salvar › Extrair folhas." }),
  ]);
  const v = await dialog({ title: fits ? "PDF reduzido" : "Não coube no limite", body, actions: size < from ? [{ label: "Cancelar", value: null }, { label: fits ? "Salvar o PDF reduzido" : "Salvar assim mesmo", value: true, kind: "primary" }] : [{ label: "Fechar", value: null, kind: "primary" }] });
  window.__shrinkLast = { from, size, fits, step: res.step, st: res.st, tried: tried.map((t) => ({ dpi: t.step ? t.step.dpi : 0, size: t.size })) };
  if (!v) return false;
  const h = await saveBytesAs(res.bytes, reducedName());
  if (!h) return false;
  Doc.savedChangeId = Doc.changeId; updateChrome();
  logAction(`Salvo ${h.name} reduzido: ${fmtBytes(from)} → ${fmtBytes(size)}` + (res.step ? ` (imagens em até ${res.step.dpi} dpi)` : " (só recompactado)"));
  toast(`Salvo: ${h.name} (${fmtBytes(size)})`);
  return true;
}
const fmtMb = (n) => String(Math.round(n * 10) / 10).replace(".", ",");

// ------------------------------------------------------------------ salvar com senha

const protectedName = () => baseName().replace(/_protegido$/i, "") + "_protegido.pdf";
/** O que está errado na senha digitada (ou "" se serve). As regras são as do motor (exportDoc). */
function passwordProblem(a, b) {
  if (!a) return "Digite a senha.";
  if (a.length < 4) return "A senha precisa de pelo menos 4 caracteres.";
  if (a.length > 64) return "A senha pode ter no máximo 64 caracteres.";
  if (!/^[\x21-\x2B\x2D-\x7E]+$/.test(a)) return "Use letras sem acento, números e símbolos, sem espaço e sem vírgula.";
  if (a !== b) return "As duas senhas não estão iguais.";
  return "";
}

/**
 * Salvar › Salvar com senha: gera uma cópia que só abre com a senha. O arquivo aberto no editor continua como está,
 * e o Ctrl+S não passa a gravar nessa cópia (senão a próxima gravação sairia sem senha por cima dela).
 */
async function saveProtected() {
  if (!Doc.open) return false;
  const mk = () => el("input", { class: "field", type: "password", autocomplete: "new-password", spellcheck: "false" });
  const p1 = mk(), p2 = mk();
  const show = el("input", { type: "checkbox", onchange: () => { p1.type = p2.type = show.checked ? "text" : "password"; } });
  const err = el("p", { class: "pw-err", role: "alert" });
  const body = el("div", { class: "pw-box" }, [
    el("p", { text: "O editor salva uma cópia que só abre com a senha. Vale em qualquer leitor de PDF." }),
    el("label", { class: "lbl", text: "Senha" }), p1,
    el("label", { class: "lbl", text: "Repita a senha" }), p2,
    el("label", { class: "pw-show" }, [show, el("span", { text: "Mostrar a senha" })]),
    err,
    el("p", { class: "hint", text: "Guarde a senha: sem ela não dá para abrir o arquivo, e o editor não consegue recuperá-la." }),
  ]);
  let pw = null;
  for (;;) {
    const v = await dialog({ title: "Salvar com senha", cls: "pw-dialog", body, actions: [{ label: "Cancelar", value: null }, { label: "Salvar com senha", value: () => [p1.value, p2.value], kind: "primary" }] });
    if (!v) return false;
    const msg = passwordProblem(v[0], v[1]);
    if (!msg) { pw = v[0]; break; }
    err.textContent = msg;
  }
  const out = await run(() => buildOutput({ password: pw }));
  if (!out) return false;
  const h = await saveBytesAs(out.bytes, protectedName());
  if (!h) return false;
  Doc.savedChangeId = Doc.changeId; updateChrome();
  logAction(`Salvo ${h.name} com senha`);
  toast(`Salvo com senha: ${h.name}`);
  return true;
}

async function saveOverOriginal() {
  if (!Doc.open || !Doc.handle) return false;
  const ok = await confirmDialog("Salvar por cima do original?", `“${Doc.name}” será trocado pela versão editada. O que foi apagado não poderá ser recuperado a partir deste arquivo.`, "Salvar por cima", true);
  if (!ok) return false;
  const out = await run(buildOutput);
  if (!out) return false;
  if (!(await writeHandle(Doc.handle, out.bytes))) return false;
  Doc.saveHandle = Doc.handle; Doc.saveName = Doc.name;
  markSaved(Doc.name, out);
  return true;
}

function saveLabel() {
  const span = $("saveBtn").querySelector("span:last-child");
  span.textContent = Doc.saveHandle ? "Salvar" : "Salvar como…";
  $("saveBtn").title = Doc.saveHandle ? `Salvar em ${Doc.saveName} (Ctrl+S)` : "Salvar o PDF editado (Ctrl+S)";
}

function saveMenu() {
  showMenu($("saveMenuBtn"), [
    { label: Doc.saveHandle ? `Salvar em ${Doc.saveName}` : "Salvar", icon: "save", key: "Ctrl+S", onClick: save },
    { label: "Salvar como…", icon: "save", key: "Ctrl+Shift+S", onClick: saveAs },
    { label: "Salvar por cima do original", icon: "save", disabled: !Doc.handle, onClick: saveOverOriginal },
    { label: Tabs.list.length > 1 ? "Salvar em .zip (esta aba ou todas)…" : "Salvar em .zip…", icon: "zip", onClick: saveZip },
    { label: "Reduzir o tamanho do PDF…", icon: "shrink", onClick: saveReduced },
    { label: "Salvar com senha…", icon: "lock", onClick: saveProtected },
    { sep: true },
    { check: { label: "Manter textos e marcações editáveis", sub: "Ficam como anotações do PDF; este editor reabre e altera depois.", checked: SaveOpt.keepEditable, onChange: (v) => { SaveOpt.keepEditable = v; prefs.set("keepEditable", v); } } },
    { check: { label: "Limpar autor, título e outros dados", sub: "Tira as informações do arquivo que não aparecem na folha.", checked: SaveOpt.cleanMeta, onChange: (v) => { SaveOpt.cleanMeta = v; prefs.set("cleanMeta", v); } } },
    { sep: true },
    { label: "Extrair folhas…", icon: "cut", onClick: () => setTool("pages", { showPanel: true }) },
    { label: "Fechar o arquivo", icon: "x", onClick: closeDoc },
  ], true);
}

// ------------------------------------------------------------------ arrastar e soltar

async function dropFiles(dt) {
  // O navegador só entrega os arquivos soltos enquanto o evento acontece: tudo é pego de uma vez,
  // antes de qualquer espera (senão só o primeiro chegava).
  const items = [...(dt.items || [])].filter((it) => it.kind === "file");
  const files = items.map((it) => it.getAsFile());
  const handlesP = items.map((it) => (it.getAsFileSystemHandle ? it.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null)));
  const loose = [...(dt.files || [])];
  const handles = await Promise.all(handlesP);
  const entries = [];
  files.forEach((f, k) => { if (f) entries.push({ f, handle: handles[k] && handles[k].kind === "file" ? handles[k] : null }); });
  if (!entries.length) for (const f of loose) entries.push({ f, handle: null });
  const pdfs = entries.filter((x) => /\.pdf$/i.test(x.f.name) || x.f.type === "application/pdf" || isZipName(x.f));
  const hasZip = pdfs.some((x) => isZipName(x.f));
  const imgs = entries.filter((x) => /^image\//.test(x.f.type));
  if (!pdfs.length) {
    if (imgs.length && Doc.open) { for (const x of imgs) await libImport(x.f); setTool("library", { showPanel: true }); return; }
    toast("Solte um arquivo PDF ou um .zip com PDFs.");
    return;
  }
  const openAll = () => Promise.all(pdfs.map((x) => openFile(x.f, x.handle)));
  if (!Doc.open || hasZip) { await openAll(); return; }      // um .zip sempre abre em abas
  const v = await dialog({
    title: pdfs.length > 1 ? `${pdfs.length} PDFs soltos` : `“${pdfs[0].f.name}”`,
    body: el("p", { text: "O que fazer com " + (pdfs.length > 1 ? "estes arquivos?" : "este arquivo?") }),
    actions: [
      { label: "Cancelar", value: null },
      { label: `Juntar no fim de “${Doc.name}”`, value: "merge" },
      { label: pdfs.length > 1 ? "Abrir em abas" : "Abrir em outra aba", value: "open", kind: "primary" },
    ],
  });
  if (v === "open") await openAll();
  else if (v === "merge") await pagesMergeFiles(pdfs.map((x) => x.f), -1);
}

function dndInit() {
  let depth = 0;
  const isFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  window.addEventListener("dragenter", (e) => { if (!isFiles(e)) return; depth++; $("sheet").classList.add("over"); });
  window.addEventListener("dragleave", (e) => { if (!isFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) $("sheet").classList.remove("over"); });
  window.addEventListener("dragover", (e) => { if (!isFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
  window.addEventListener("drop", (e) => {
    if (!isFiles(e)) return;
    e.preventDefault();
    depth = 0; $("sheet").classList.remove("over");
    dropFiles(e.dataTransfer);
  });
}

// "Abrir com" (programa instalado): abre o que o sistema entregou a esta janela.
// `late`: o arquivo chegou com a janela já funcionando. Só acontece no modo "front", em que o navegador entrega
// à janela aberta e a traz para a frente (75_windows.js); se ela não veio, winArrived avisa.
function launchPump(late) {
  for (const h of launchTake()) {
    const job = openHandle(h, { burst: winBurst() });
    if (late === true && Cfg.get("launchMode") === "front") job.then((ok) => { if (ok) winArrived(h.name || "arquivo"); });
  }
}

window.addEventListener("beforeunload", (e) => { if (anyDirty()) { e.preventDefault(); e.returnValue = ""; } });
bus.on("doc:close", () => { Doc.saveHandle = null; Doc.saveName = ""; saveLabel(); });

bus.on("cfg", async (k) => {
  if (k !== "recents" && k !== "*") return;
  if (!Cfg.get("recents")) { await idb.clear("recents"); Recents.list = []; }
  recentsRender();
});
