/*
 * Separar uma aba numa janela nova: arraste a aba para baixo (para fora da barra de abas)
 * ou use o botão direito › "Abrir em outra janela". Bom para pôr duas plantas lado a lado.
 * O PDF vai com as alterações ainda não salvas (o histórico de desfazer fica para trás).
 */

const Split = {
  db: null,
  open() {
    if (this.db) return this.db;
    this.db = new Promise((resolve, reject) => {
      const q = indexedDB.open(BRAND.p + "-pdf-split", 1);
      q.onupgradeneeded = () => { q.result.createObjectStore("items", { keyPath: "id" }); };
      q.onsuccess = () => resolve(q.result);
      q.onerror = () => reject(q.error);
    });
    this.db.catch(() => { this.db = null; });
    return this.db;
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const t = db.transaction("items", mode), st = t.objectStore("items");
      let out;
      t.oncomplete = () => resolve(out);
      t.onerror = t.onabort = () => reject(t.error || new Error("falha ao separar a aba"));
      fn(st, (v) => { out = v; });
    });
  },
  put(it) { return this.tx("readwrite", (st) => st.put(it)); },
  take(id) { return this.tx("readwrite", (st, ret) => { const q = st.get(id); q.onsuccess = () => { if (q.result) st.delete(id); ret(q.result || null); }; }); },
  del(id) { return this.tx("readwrite", (st) => st.delete(id)); },
  /** Limpa sobras com mais de um dia (janela que não abriu). */
  sweep() { return this.tx("readwrite", (st) => { const q = st.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return; if (Date.now() - (c.value.at || 0) > 864e5) c.delete(); c.continue(); }; }).catch(() => {}); },
};
let splitBC = null;
try { splitBC = new BroadcastChannel(BRAND.p + "-split"); } catch (e) { splitBC = null; }

/** Manda a aba `id` para uma janela nova do editor. */
async function splitTab(id) {
  const t = tabById(id);
  if (!t || !window.indexedDB) return;
  commitEditor();
  tabStash();
  const st = t.id === Tabs.active ? Doc : t.state;
  const key = "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  // a janela precisa ser aberta já, dentro do gesto do usuário (senão o navegador bloqueia)
  const url = new URL(location.href);
  url.hash = "";
  url.searchParams.set("janela", key);
  const w = window.open(url.href, "_blank");
  if (!w) { toast("O navegador bloqueou a janela nova. Permita janelas pop-up para este site e tente de novo.", { kind: "warn", ms: 8000 }); return; }
  busy("Abrindo em outra janela…", null);
  try {
    const out = await Engine.callOn(id, "exportDoc", { flatten: false, cleanMeta: false });
    const view = t.id === Tabs.active ? { page: View.page, zoom: View.zoom } : t.view ? { page: t.view.page, zoom: t.view.zoom } : null;
    await Split.put({
      id: key, at: Date.now(), name: st.name, bytes: out.bytes, handle: st.handle || null, saveHandle: st.saveHandle || null,
      saveName: st.saveName || "", zipName: st.zipName || "", dirty: st.changeId !== st.savedChangeId, view,
    });
  } catch (e) {
    busyDone();
    try { w.close(); } catch (e2) { /* nada */ }
    toast("Não foi possível separar a aba: " + e.message, { kind: "warn" });
    return;
  }
  // espera a janela nova confirmar que abriu, e só então fecha a aba aqui
  const ok = await new Promise((resolve) => {
    const timer = setTimeout(() => { if (splitBC) splitBC.removeEventListener("message", on); resolve(false); }, 60000);
    const on = (ev) => { if (ev.data && ev.data.t === "split-ok" && ev.data.key === key) { clearTimeout(timer); splitBC.removeEventListener("message", on); resolve(true); } };
    if (splitBC) splitBC.addEventListener("message", on); else { clearTimeout(timer); resolve(true); }
  });
  busyDone();
  if (!ok) { Split.del(key).catch(() => {}); toast("A janela nova não respondeu. A aba continua aqui.", { kind: "warn" }); return; }
  if (t.id === Tabs.active) Doc.savedChangeId = Doc.changeId; else t.state.savedChangeId = t.state.changeId;   // foi junto para a outra janela
  await closeDoc(id);
  logAction(`“${st.name}” separado em outra janela`);
}

/** Na janela nova: abre o PDF que veio da outra janela. */
async function splitReceive() {
  const key = new URLSearchParams(location.search).get("janela");
  Split.sweep();
  if (!key) return;
  const u = new URL(location.href);
  u.searchParams.delete("janela");
  history.replaceState(null, "", u.href);              // recarregar não tenta abrir de novo
  let it = null;
  for (let n = 0; n < 40 && !it; n++) {                 // a outra janela grava logo depois de abrir esta
    it = await Split.take(key).catch(() => null);
    if (!it) await sleep(250);
  }
  if (!it) { toast("Não encontrei o arquivo que veio da outra janela.", { kind: "warn" }); return; }
  const ok = await openPdfBytes(new Uint8Array(it.bytes), it.name, it.handle, { zip: it.zipName });
  if (!ok) return;
  if (splitBC) splitBC.postMessage({ t: "split-ok", key });
  Doc.saveHandle = it.saveHandle || null;
  Doc.saveName = it.saveName || "";
  if (it.dirty) { Doc.changeId = Doc.savedChangeId + 1; }
  if (it.view) { if (it.view.zoom) setZoom(it.view.zoom); if (it.view.page > 0) goToPage(it.view.page); }
  updateChrome();
  window.focus();
}

/** Arrastar a aba: para baixo, para fora da barra, separa numa janela nova. */
function splitDragInit(tab, id) {
  tab.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest(".tab-x")) return;
    const bar = $("tabs").getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    let ghost = null, out = false;
    const move = (ev) => {
      const far = Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8;
      if (!far && !ghost) return;
      if (!ghost) {
        ghost = el("div", { class: "tab-ghost" }, [ic("pages", 15), el("span", { text: tab.querySelector(".tab-n").textContent })]);
        document.body.append(ghost);
        hydrateIcons(ghost);
        tab.classList.add("dragging");
      }
      out = ev.clientY > bar.bottom + 30 || ev.clientY < 0 || ev.clientX < 0 || ev.clientX > window.innerWidth;
      ghost.classList.toggle("out", out);
      ghost.querySelector("span").textContent = out ? "Soltar para abrir em outra janela" : tab.querySelector(".tab-n").textContent;
      ghost.style.left = ev.clientX + 12 + "px";
      ghost.style.top = ev.clientY + 10 + "px";
    };
    const up = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!ghost) return;
      ghost.remove();
      tab.classList.remove("dragging");
      // não deixa o clique trocar de aba depois de arrastar
      const eat = (c) => { c.stopImmediatePropagation(); c.preventDefault(); };
      tab.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => tab.removeEventListener("click", eat, { capture: true }), 0);
      if (out && ev.type === "pointerup") splitTab(id);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });
}
