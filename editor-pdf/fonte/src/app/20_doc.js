/*
 * Estado do documento aberto e as operações que o alteram.
 */

const Doc = {
  open: false,
  name: "",
  handle: null,        // FileSystemFileHandle, quando o navegador deu acesso ao arquivo
  size: 0,
  count: 0,
  pages: [],           // [{ w, h, rot }] em pontos
  journal: { canUndo: false, canRedo: false, undoName: null, redoName: null, position: 0 },
  epoch: 0,            // muda quando a lista de páginas muda (a tela é remontada)
  rev: [],             // revisão do conteúdo de cada página (para descartar desenhos antigos)
  changeId: 0,
  savedChangeId: 0,
  encrypted: false,
  get dirty() { return this.open && this.changeId !== this.savedChangeId; },
};

function applyInfo(info) {
  Doc.count = info.count;
  Doc.pages = info.pages;
  Doc.journal = info.journal;
}

/** Roda uma ação do motor; em caso de erro avisa e mantém a tela coerente. */
async function run(fn) {
  try { return await fn(); }
  catch (e) {
    console.error(e);
    busyDone();
    toast(e.user ? e.message : "Não foi possível concluir: " + e.message, { kind: "warn", ms: 7000 });
    try { Doc.journal = await Engine.call("journal"); updateChrome(); } catch (e2) { /* motor indisponível */ }
    return undefined;
  }
}

/** Como `run`, mas devolve true/false (para comandos que não devolvem nada). */
async function runOk(fn) { return (await run(async () => { await fn(); return true; })) === true; }

/** Conteúdo ou objetos de algumas páginas mudaram. */
async function pagesChanged(pages) {
  for (const i of pages) Doc.rev[i] = (Doc.rev[i] || 0) + 1;
  Doc.journal = await Engine.call("journal");
  Doc.changeId++;
  bus.emit("doc:pages", pages);
  updateChrome();
}

/** A lista de páginas (ou o tamanho de alguma) mudou: remonta a tela. */
async function structChanged() {
  applyInfo(await Engine.call("info"));
  Doc.epoch++;
  Doc.rev = new Array(Doc.count).fill(0);
  Doc.changeId++;
  bus.emit("doc:struct");
  updateChrome();
}

async function historyStep(kind) {
  if (!Doc.open) return;
  if (kind === "undo" ? !Doc.journal.canUndo : !Doc.journal.canRedo) return;
  const name = kind === "undo" ? Doc.journal.undoName : Doc.journal.redoName;
  const before = JSON.stringify(Doc.pages);
  const info = await run(() => Engine.call(kind));
  if (!info) return;
  applyInfo(info);
  Doc.changeId++;
  if (JSON.stringify(info.pages) !== before) {
    Doc.epoch++; Doc.rev = new Array(Doc.count).fill(0);
    bus.emit("doc:struct");
  } else {
    const all = [];
    for (let i = 0; i < Doc.count; i++) { Doc.rev[i] = (Doc.rev[i] || 0) + 1; all.push(i); }
    bus.emit("doc:pages", all);
  }
  updateChrome();
  logAction((kind === "undo" ? "Desfeito: " : "Refeito: ") + (name || "última alteração"));
}

/** Abre um PDF a partir dos bytes. `handle` (opcional) permite salvar por cima e lembrar nos recentes. */
async function openPdfBytes(bytes, name, handle) {
  if (Doc.dirty && !(await confirmDialog("Abrir outro arquivo?", "Há alterações que ainda não foram salvas. Elas serão perdidas.", "Abrir mesmo assim", true))) return false;
  busy("Abrindo " + name + "…", null);
  const size = bytes.length;
  try {
    let r = await Engine.callT("open", [bytes, name], [bytes.buffer]);
    while (r && r.needsPassword) {
      busyDone();
      const pw = await promptText({
        title: "PDF protegido por senha", type: "password", okLabel: "Abrir", label: "Senha",
        text: r.wrong ? "A senha não confere. Tente de novo." : "Digite a senha para abrir este arquivo.",
      });
      if (pw == null) { if (!Doc.open) setStatus("Abertura cancelada."); return false; }
      busy("Abrindo " + name + "…", null);
      r = await Engine.call("unlock", pw);
    }
    Doc.open = true; Doc.name = name; Doc.handle = handle || null; Doc.size = size;
    Doc.encrypted = !!r.encrypted;
    applyInfo(r);
    Doc.epoch++; Doc.rev = new Array(Doc.count).fill(0);
    Doc.changeId = 0; Doc.savedChangeId = 0;
    document.body.classList.remove("no-doc");
    sessionLog.length = 0; $("lgLog").hidden = true;
    bus.emit("doc:open");
    updateChrome();
    logAction(`Aberto ${name} — ${Doc.count} ${Doc.count === 1 ? "página" : "páginas"}, ${fmtBytes(size)}`);
    if (r.repaired) toast("O arquivo estava com a estrutura danificada e foi reparado ao abrir.");
    if (r.encrypted) toast("PDF protegido: a cópia que você salvar ficará sem senha.");
    return true;
  } catch (e) {
    console.error(e);
    toast(e.user ? e.message : "Não foi possível abrir o arquivo: " + e.message, { kind: "warn", ms: 7000 });
    if (!Doc.open) document.body.classList.add("no-doc");
    return false;
  } finally { busyDone(); }
}

async function closeDoc() {
  if (!Doc.open) return;
  if (Doc.dirty && !(await confirmDialog("Fechar o arquivo?", "Há alterações que ainda não foram salvas. Elas serão perdidas.", "Fechar sem salvar", true))) return;
  await Engine.call("close");
  Doc.open = false; Doc.name = ""; Doc.handle = null; Doc.count = 0; Doc.pages = []; Doc.changeId = Doc.savedChangeId = 0;
  document.body.classList.add("no-doc");
  bus.emit("doc:close");
  updateChrome();
  setStatus("Pronto.");
}

/** Atualiza barra superior e legenda conforme o estado do documento. */
function updateChrome() {
  const o = Doc.open, j = Doc.journal;
  $("docName").textContent = o ? Doc.name : "";
  const st = $("docState");
  st.textContent = !o ? "" : Doc.dirty ? "alterações não salvas" : (Doc.changeId ? "salvo" : "");
  st.classList.toggle("dirty", Doc.dirty);
  $("undoBtn").disabled = !o || !j.canUndo;
  $("redoBtn").disabled = !o || !j.canRedo;
  $("undoBtn").title = "Desfazer" + (j.undoName ? ": " + j.undoName.toLowerCase() : "") + " (Ctrl+Z)";
  $("redoBtn").title = "Refazer" + (j.redoName ? ": " + j.redoName.toLowerCase() : "") + " (Ctrl+Y)";
  $("saveBtn").disabled = !o; $("saveMenuBtn").disabled = !o;
  for (const id of ["lgPageCell", "lgFormatCell", "lgZoomCell"]) $(id).hidden = !o;
  document.title = (o ? (Doc.dirty ? "• " : "") + Doc.name + " — " : "") + "Editor de PDF · Equiper";
}
