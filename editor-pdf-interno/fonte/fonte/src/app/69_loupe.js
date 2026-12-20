/*
 * Lupa: um círculo que acompanha o mouse e mostra a folha 4× maior, desenhada na hora com nitidez
 * (bom para conferir uma cota ou um texto pequeno sem mudar o zoom). Tecla Z ou botão na barra de cima.
 */

const Loupe = { on: false, el: null, cv: null, busy: false, next: null, last: null, size: 260, mag: 4 };

function loupeBuild() {
  if (Loupe.el) return;
  Loupe.cv = el("canvas");
  Loupe.el = el("div", { id: "loupe", hidden: true }, [Loupe.cv, el("span", { class: "loupe-x" }), el("small", { text: "Lupa · Z desliga" })]);
  document.body.append(Loupe.el);
}

function loupeToggle(force) {
  loupeBuild();
  Loupe.on = force != null ? force : !Loupe.on;
  $("loupeBtn").classList.toggle("on", Loupe.on);
  $("loupeBtn").setAttribute("aria-pressed", String(Loupe.on));
  if (!Loupe.on) { Loupe.el.hidden = true; return; }
  toast("Lupa ligada: passe o mouse sobre a folha. Z desliga.");
  if (Loupe.last) loupeMove(Loupe.last);
}

function loupeMove(e) {
  Loupe.last = { clientX: e.clientX, clientY: e.clientY };
  if (!Loupe.on || !Doc.open) return;
  const v = $("viewer").getBoundingClientRect();
  if (e.clientX < v.left || e.clientX > v.right || e.clientY < v.top || e.clientY > v.bottom) { Loupe.el.hidden = true; return; }
  const at = pageAt(e.clientX, e.clientY);
  if (!at.inside) { Loupe.el.hidden = true; return; }
  const sz = Loupe.size;
  // fica acima e à direita do cursor, sem sair da tela
  let left = e.clientX + 24, top = e.clientY - sz - 24;
  if (left + sz > window.innerWidth - 8) left = e.clientX - sz - 24;
  if (top < 8) top = e.clientY + 24;
  Loupe.el.style.left = left + "px"; Loupe.el.style.top = top + "px";
  Loupe.el.hidden = false;
  loupeAsk(at);
}

function loupeAsk(at) {
  Loupe.next = at;
  if (Loupe.busy) return;
  Loupe.busy = true;
  requestAnimationFrame(async () => {
    try {
      while (Loupe.next) {
        const a = Loupe.next;
        Loupe.next = null;
        const dpr = window.devicePixelRatio || 1, px = Math.round(Loupe.size * dpr), k = View.S() * Loupe.mag * dpr;
        const r = await Engine.call("renderRegion", { page: a.page, k, x: a.x * k - px / 2, y: a.y * k - px / 2, w: px, h: px, annots: true });
        if (!Loupe.on) break;
        const cv = Loupe.cv;
        if (cv.width !== r.w || cv.height !== r.h) { cv.width = r.w; cv.height = r.h; }
        cv.getContext("2d").putImageData(new ImageData(r.pixels, r.w, r.h), 0, 0);
      }
    } catch (e) { /* fora da folha: ignora */ }
    Loupe.busy = false;
  });
}

document.addEventListener("pointermove", (e) => { if (Loupe.on) loupeMove(e); }, { passive: true });
$("viewer").addEventListener("scroll", () => { if (Loupe.on && Loupe.last) loupeMove(Loupe.last); }, { passive: true });
bus.on("view:zoom", () => { if (Loupe.on && Loupe.last) loupeMove(Loupe.last); });
bus.on("doc:close", () => { if (!Doc.open && Loupe.on) loupeToggle(false); });
