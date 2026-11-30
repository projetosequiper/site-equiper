/*
 * Programa instalado: botão Instalar e funcionamento sem internet (service worker).
 */

const Pwa = { prompt: null, standalone: false };

function pwaInit() {
  Pwa.standalone = matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches || navigator.standalone === true;
  document.body.classList.toggle("standalone", Pwa.standalone);
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    Pwa.prompt = e;
    pwaButtons();
  });
  window.addEventListener("appinstalled", () => {
    Pwa.prompt = null;
    pwaButtons();
    toast("Editor instalado. Ele aparece no menu Iniciar e pode ser fixado na barra de tarefas.", { ms: 8000 });
  });
  pwaButtons();
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    // a página vem da rede quando há internet (versão nova na hora) e da cópia guardada quando não há
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("service worker:", e));
  }
}

function pwaButtons() {
  const can = !!Pwa.prompt && !Pwa.standalone;
  $("installBtn").hidden = !can;
  $("homeInstall").hidden = !can;
}

async function pwaInstall() {
  if (!Pwa.prompt) { installHelp(); return; }
  const e = Pwa.prompt;
  Pwa.prompt = null;
  try {
    await e.prompt();
    await e.userChoice;
  } catch (err) { installHelp(); }
  pwaButtons();
}

function installHelp() {
  dialog({
    title: "Instalar o editor",
    body: el("div", { class: "help" }, [
      Pwa.standalone
        ? el("p", { text: "O editor já está instalado e aberto como programa." })
        : el("p", { html: "No <b>Edge</b> ou no <b>Chrome</b>, clique no ícone de instalar no fim da barra de endereço (um monitor com uma seta) ou abra o menu <b>⋯</b> e escolha <b>Aplicativos → Instalar este site como aplicativo</b>." }),
      el("h3", { text: "Depois de instalado" }),
      el("ul", null, [
        el("li", { text: "Ele abre em janela própria, pelo menu Iniciar, e pode ser fixado na barra de tarefas." }),
        el("li", { text: "Funciona sem internet: o motor de PDF fica guardado neste computador." }),
        el("li", { text: "Para abrir PDFs direto nele, clique com o botão direito num PDF → Abrir com → Editor de PDF · Equiper." }),
        el("li", { text: "Quando houver versão nova, ela é baixada sozinha na próxima vez em que o programa abrir com internet." }),
      ]),
    ]),
  });
}
