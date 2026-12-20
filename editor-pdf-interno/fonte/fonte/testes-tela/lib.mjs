import { chromium } from "playwright";
export const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
export async function start(opts = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1440, height: 900 }, deviceScaleFactor: opts.dpr || 1, colorScheme: opts.dark ? "dark" : "light" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.type() + ": " + m.text()); });
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  await page.goto((process.env.EQP_URL || "http://localhost:8765/") + "?teste");
  await page.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  return { browser, ctx, page, errs };
}
export async function open(page, f) {
  const ok = await page.evaluate(async (name) => {
    const r = await fetch("/__t/" + name); const b = await r.blob();
    return EQP.openFile(new File([b], name, { type: "application/pdf" }), null);
  }, f);
  await page.waitForTimeout(800);
  return ok;
}
/** Centro (na tela) de uma palavra da página i. */
export async function wordAt(page, i, text, nth = 0) {
  return page.evaluate(async ([i, text, nth]) => {
    let c = EQP.Words.get(i);
    for (let k = 0; !c && k < 50; k++) { await new Promise((r) => setTimeout(r, 50)); c = EQP.Words.get(i); }
    const ws = c.words.filter((w) => w.t === text);
    const w = ws[nth];
    if (!w) return null;
    const v = document.getElementById("viewer"), vr = v.getBoundingClientRect();
    let r = EQP.PV[i].el.getBoundingClientRect(), s = EQP.View.S();
    const yy = r.top + w.q[1] * s;
    if (yy < vr.top + 40 || yy > vr.bottom - 60) { v.scrollTop += yy - (vr.top + vr.height / 2); await new Promise((res) => setTimeout(res, 250)); r = EQP.PV[i].el.getBoundingClientRect(); }
    const cx = (w.q[0] + w.q[2] + w.q[4] + w.q[6]) / 4, cy = (w.q[1] + w.q[3] + w.q[5] + w.q[7]) / 4;
    return { x: r.left + cx * s, y: r.top + cy * s, w, x1: r.left + w.q[2] * s };
  }, [i, text, nth]);
}
/** Ponto da página (pt) → tela. */
export async function pt(page, i, x, y) {
  const r = await page.evaluate(([i, x, y]) => {
    const v = document.getElementById("viewer"), vr = v.getBoundingClientRect();
    let r = EQP.PV[i].el.getBoundingClientRect(), s = EQP.View.S();
    const cy = r.top + y * s, cx = r.left + x * s;
    if (cy < vr.top + 40 || cy > vr.bottom - 40) { v.scrollTop += cy - (vr.top + vr.height / 2); return null; }
    if (cx < vr.left + 20 || cx > vr.right - 20) { v.scrollLeft += cx - (vr.left + vr.width / 2); return null; }
    return { x: cx, y: cy };
  }, [i, x, y]);
  if (r) return r;
  await page.waitForTimeout(250);
  return page.evaluate(([i, x, y]) => { const r = EQP.PV[i].el.getBoundingClientRect(), s = EQP.View.S(); return { x: r.left + x * s, y: r.top + y * s }; }, [i, x, y]);
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function idle(page) {
  await page.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 30000 });
  await page.waitForTimeout(350);
}
export async function words(page, i) { return page.evaluate((i) => EQP.Engine.call("words", i).then((r) => r.words.map((w) => w.t)), i); }
export async function objects(page, i) { return page.evaluate((i) => EQP.Engine.call("objects", i), i); }
let pass = 0, fail = 0;
export function ok(c, name, extra) { if (c) { pass++; } else { fail++; console.log("  ✗", name, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ""); } }
export function report() { console.log(`OK: ${pass} passaram, ${fail} falharam`); return fail; }
