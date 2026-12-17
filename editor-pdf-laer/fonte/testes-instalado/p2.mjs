import { chromium } from "playwright";
import fs from "fs";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const ORIGIN = process.env.ORIGIN || "http://localhost:8765/";
const files = (n) => Array.from({ length: n }, (_, k) => S + "pwa/ARQ_" + String(k + 1).padStart(2, "0") + ".pdf");
// `mode`: opção de "PDFs abertos pelo Windows" gravada antes de instalar. Desde a 3.27 o de fábrica é "front";
// os testes antigos são do modo "always", por isso ele é o valor usado aqui. Passe null para testar o de fábrica.
export async function setup(name, mode = "always") {
  const dir = S + "pwa/" + name; fs.rmSync(dir, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(dir, { headless: false, args: ["--no-first-run"], viewport: null });
  const page = ctx.pages()[0];
  await page.goto(ORIGIN); await page.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  if (mode) {
    await page.evaluate((m) => { const p = JSON.parse(document.querySelector("script[type=module]").textContent.match(/const BRAND = (\{.*?\});/)[1]).p; localStorage.setItem(p + ".cfg.launchMode", JSON.stringify(m)); }, mode);
    await page.reload(); await page.waitForSelector("#boot", { state: "detached", timeout: 30000 });
  }
  await page.waitForTimeout(1200);
  const bs = await ctx.browser().newBrowserCDPSession();
  await bs.send("PWA.install", { manifestId: ORIGIN, installUrlOrBundleUrl: ORIGIN });
  await bs.send("PWA.changeAppUserSettings", { manifestId: ORIGIN, displayMode: "standalone" }).catch((e) => console.log("changeAppUserSettings:", e.message));
  await page.goto("about:blank");   // esta aba fica aberta para o navegador não fechar entre os testes
  return { ctx, bs, page };
}
/** Situação de todas as janelas do editor: abas abertas, tela de carga etc. */
export async function survey(ctx) {
  const out = [];
  for (const p of ctx.pages()) {
    if (!p.url().startsWith(ORIGIN)) continue;
    const st = await p.evaluate(() => ({
      boot: !!document.getElementById("boot"), bootMsg: (document.getElementById("bootMsg") || {}).textContent,
      tabs: [...document.querySelectorAll(".tab-n")].map((x) => x.textContent),
      dialog: (document.querySelector("#dialogs h2, #dialogs .dlg-title") || {}).textContent || "",
      standalone: matchMedia("(display-mode: standalone)").matches,
    })).catch((e) => ({ err: e.message.slice(0, 80) }));
    out.push(st);
  }
  return out;
}
export async function launchEach(bs, list, gapMs) {
  const res = [];
  for (const f of list) {
    res.push(bs.send("PWA.launchFilesInApp", { manifestId: ORIGIN, files: [f] }).then((r) => r.targetIds.length, (e) => "ERRO " + e.message.slice(0, 90)));
    if (gapMs) await new Promise((r) => setTimeout(r, gapMs));
  }
  return Promise.all(res);
}
export { files, S, ORIGIN };
if (process.argv[1].endsWith("p2.mjs")) {
  const { ctx, bs } = await setup("profile2");
  console.log("— programa fechado, 5 arquivos (um pedido por arquivo, juntos)");
  console.log("  pedidos:", await launchEach(bs, files(5), 0));
  await new Promise((r) => setTimeout(r, 9000));
  let sv = await survey(ctx); console.log("  janelas:", JSON.stringify(sv));
  console.log("— programa aberto, +5 arquivos (06 a 10)");
  console.log("  pedidos:", await launchEach(bs, files(10).slice(5), 0));
  await new Promise((r) => setTimeout(r, 9000));
  sv = await survey(ctx); console.log("  janelas:", JSON.stringify(sv));
  await ctx.close();
}
