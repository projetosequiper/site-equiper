import { start, open, idle, ok, report, S, pt } from "./lib.mjs";
const { browser, page, errs } = await start({ dark: true });
await page.screenshot({ path: S + "20_home_dark.png" });
let t0 = Date.now();
ok(await open(page, "prancha_A0.pdf"), "abre A0");
await page.waitForFunction(() => EQP.PV[0] && EQP.PV[0].baseRev >= 0, null, { timeout: 20000 });
console.log("A0 base em", Date.now() - t0, "ms");
await page.screenshot({ path: S + "21_a0_dark.png" });
// zoom profundo no centro
for (const z of [4, 16, 32]) {
  t0 = Date.now();
  await page.evaluate((z) => EQP.View && document.getElementById("viewer") && null, z);
  await page.keyboard.press("Control+1");
  await page.evaluate((z) => { const v = document.getElementById("viewer"); v.dispatchEvent(new Event("scroll")); }, z);
  await page.evaluate((z) => window.__setZoom && window.__setZoom(z), z);
  const r = await page.evaluate(async (z) => {
    const v = document.getElementById("viewer"), vr = v.getBoundingClientRect();
    // usa ctrl+rodinha simulado: aproxima até o zoom pedido
    while (EQP.View.zoom < z * 0.99) v.dispatchEvent(new WheelEvent("wheel", { deltaY: -240, ctrlKey: true, clientX: vr.left + vr.width / 2, clientY: vr.top + vr.height / 2, bubbles: true, cancelable: true }));
    const t = performance.now();
    await new Promise((res) => { const chk = () => { const st = EQP.PV[0]; if (st.detail && Math.abs(st.detail.k - EQP.View.S() * devicePixelRatio) < 0.01 * st.detail.k) res(); else setTimeout(chk, 30); }; chk(); });
    return { ms: Math.round(performance.now() - t), zoom: EQP.View.zoom, px: EQP.PV[0].detail.w * EQP.PV[0].detail.h };
  }, z);
  console.log("zoom", Math.round(r.zoom * 100) + "%", "detalhe em", r.ms, "ms", r.px, "px");
  ok(r.ms < 6000, "detalhe rápido em " + z);
}
await page.screenshot({ path: S + "22_a0_zoom.png" });
const mem = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : -1);
console.log("heap MB", mem);
console.log("erros:", errs.slice(0, 10));
report();
await browser.close();
