// 3.26: opção "Em abas, e o editor vem para a frente" (manifesto trocado pela página) e o vigia do carregamento interrompido.
// O que depende do programa instalado (a janela vir para a frente de verdade) está em testes-instalado/p17.mjs.
import { chromium } from "playwright";
const S = (process.env.EQP_TMP || "/tmp/eqp-testes/");
const URL0 = "http://localhost:8765/?teste";
const b = await chromium.launch();
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } };
const errs = [];
const booted = (p) => p.waitForSelector("#boot", { state: "detached", timeout: 30000 });
try {
  // ---------- A) a opção troca o manifesto apresentado pela página
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(URL0); await booted(p);
    const link = (pg) => pg.evaluate(() => document.getElementById("manifestLink").getAttribute("href"));
    ok(await link(p) === "manifest-frente.json" && await p.evaluate(() => EQP.Cfg.get("launchMode")) === "front", "de fábrica (3.27): o editor vem para a frente, manifest-frente.json", await link(p));
    const two = await p.evaluate(async () => { const a = await (await fetch("manifest.json")).json(), f = await (await fetch("manifest-frente.json")).json(); return { a: a.launch_handler.client_mode, f: f.launch_handler.client_mode, same: ["id", "start_url", "scope", "name", "short_name", "display"].every((k) => a[k] === f[k]) && JSON.stringify(a.icons) === JSON.stringify(f.icons) && JSON.stringify(a.file_handlers) === JSON.stringify(f.file_handlers) }; });
    ok(two.a === "navigate-new" && two.f === "focus-existing" && two.same, "os dois manifestos só diferem no modo de abertura", two);
    await p.click("#cfgBtn"); await p.waitForTimeout(300);
    ok(await p.isVisible("text=Em abas, e o editor vem para a frente"), "a opção aparece nas Configurações");
    const fits = await p.evaluate(() => { const d = document.querySelector(".cfg-dialog .dialog-body"); return d.scrollHeight <= d.clientHeight + 1; });
    ok(fits, "Configurações cabe inteira em 1366×768 (sem rolagem)");
    await p.check('input[name="cfg-launchMode"][value="burst"]'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => { const d = document.querySelector(".cfg-dialog .dialog-body"); return d.scrollHeight <= d.clientHeight + 1; }), "cabe também com o campo de segundos à mostra");
    await p.check('input[name="cfg-launchMode"][value="front"]'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => EQP.Cfg.get("launchMode")) === "front" && await link(p) === "manifest-frente.json", "escolher a opção troca o manifesto na hora", await link(p));
    await p.screenshot({ path: S + "j1_config_frente.png" });
    // outra janela do editor acompanha
    const p2 = await ctx.newPage(); await p2.goto(URL0); await booted(p2);
    ok(await link(p2) === "manifest-frente.json", "janela aberta depois já vem com o manifesto do modo escolhido", await link(p2));
    await p.check('input[name="cfg-launchMode"][value="always"]'); await p.waitForTimeout(400);
    ok(await link(p) === "manifest.json" && await link(p2) === "manifest.json", "desligar volta o manifesto, também na outra janela", [await link(p), await link(p2)]);
    await p.click("#dialogs button:has-text('Fechar')");
    await p.reload(); await booted(p);
    ok(await link(p) === "manifest.json" && await p.evaluate(() => EQP.Cfg.get("launchMode")) === "always", "quem escolheu outra opção fica com ela: ao reabrir, manifest.json", await link(p));
    await p.click("#cfgBtn"); await p.waitForTimeout(300);
    await p.check('input[name="cfg-launchMode"][value="front"]'); await p.waitForTimeout(300);
    await p.click("#dialogs button:has-text('Fechar')");
    await p.reload(); await booted(p);
    ok(await link(p) === "manifest-frente.json", "escolhida de novo, fica guardada: ao reabrir, manifest-frente.json");
    await p.click("#cfgBtn"); await p.waitForTimeout(300);
    await p.check('input[name="cfg-launchMode"][value="never"]'); await p.waitForTimeout(300);
    await p.click("#dialogs button:has-text('Fechar')");
    // Restaurar padrões volta ao manifesto de fábrica
    await p.click("#cfgBtn"); await p.waitForTimeout(300);
    await p.click("#dialogs button:has-text('Restaurar padrões')"); await p.waitForTimeout(300);
    await p.click("#dialogs button:has-text('Restaurar')"); await p.waitForTimeout(500);
    ok(await p.evaluate(() => EQP.Cfg.get("launchMode")) === "front" && await link(p) === "manifest-frente.json", "Restaurar padrões volta ao modo e ao manifesto de fábrica", await link(p));
    await ctx.close();
  }

  // ---------- B) carregamento interrompido: a página fica inteira, o programa não roda, "load" não vem → o vigia recarrega
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => {
      // para a página uma única vez, no instante em que o HTML acabou de ser lido e o programa ainda não rodou
      document.addEventListener("readystatechange", () => {
        if (document.readyState !== "interactive" || !/[?&]parar\b/.test(location.search) || sessionStorage.getItem("t28.parou")) return;
        sessionStorage.setItem("t28.parou", "1");
        window.stop();
      });
      window.addEventListener("load", () => sessionStorage.setItem("t28.load", String((+sessionStorage.getItem("t28.load") || 0) + 1)));
    });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    let docs = 0; p.on("framenavigated", (f) => { if (f === p.mainFrame()) docs++; });
    await p.goto(URL0 + "&parar", { waitUntil: "commit" });
    const started = await p.waitForFunction(() => window.__eqpStarted === true && !document.getElementById("boot"), null, { timeout: 30000 }).then(() => true, () => false);
    const st = await p.evaluate(() => ({ parou: sessionStorage.getItem("t28.parou"), loads: sessionStorage.getItem("t28.load") }));
    ok(st.parou === "1", "o teste conseguiu parar a página no meio", st);
    ok(started, "depois de parada no meio, a página se recupera sozinha e o editor abre");
    ok(docs === 2, "recarregou uma vez só", docs);
    await p.waitForTimeout(2500);
    ok(await p.evaluate(() => sessionStorage.getItem(EQP.BRAND.w + ".bootRetry")) === null, "contador de tentativas zerado depois que o editor abriu");
    ok(!(await p.isVisible("text=mandou abrir PDFs enquanto")), "sem o aviso de arquivos do Windows (não é o programa instalado no modo frente)");
    await ctx.close();
  }

  // ---------- C) arquivos guardados pelo vigia são abertos quando o programa começa
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(URL0); await booted(p);
    // arquivos de verdade (na área particular do navegador), guardados do jeito que o vigia guarda
    const put = await p.evaluate(async () => {
      const dir = await navigator.storage.getDirectory();
      const bytes = new Uint8Array(await (await fetch("/__t/doc_a4.pdf")).arrayBuffer());
      const hs = [];
      for (const name of ["B_segundo.pdf", "A_primeiro.pdf", "velho.pdf"]) { const h = await dir.getFileHandle(name, { create: true }); const w = await h.createWritable(); await w.write(bytes); await w.close(); hs.push(h); }
      const now = Date.now();
      await new Promise((res, rej) => {
        const q = indexedDB.open(EQP.BRAND.w + "-pdf-inbox", 1);
        q.onupgradeneeded = () => q.result.createObjectStore("items", { keyPath: "id" });
        q.onerror = () => rej(q.error);
        q.onsuccess = () => {
          const t = q.result.transaction("items", "readwrite"), st = t.objectStore("items");
          st.put({ id: "vigia" + now + "-0", from: "vigia", handle: hs[0], name: hs[0].name, when: now, seq: 0 });
          st.put({ id: "vigia" + now + "-1", from: "vigia", handle: hs[1], name: hs[1].name, when: now, seq: 1 });
          st.put({ id: "vigia0-0", from: "vigia", handle: hs[2], name: hs[2].name, when: now - 10 * 60000, seq: 0 });   // sobra de 10 minutos atrás
          t.oncomplete = () => { q.result.close(); res(); }; t.onerror = () => rej(t.error);
        };
      });
      return hs.length;
    });
    ok(put === 3, "arquivos de teste guardados na caixa de entrada");
    await p.reload(); await booted(p);
    await p.waitForFunction(() => document.querySelectorAll(".tab").length >= 2, null, { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(800);
    const tabs = await p.evaluate(() => [...document.querySelectorAll(".tab-n")].map((x) => x.textContent));
    ok(JSON.stringify(tabs) === JSON.stringify(["A_primeiro", "B_segundo"]), "os dois arquivos guardados abrem em abas, em ordem de nome; a sobra antiga não", tabs);
    ok(await p.isVisible("text=mandou abrir PDFs enquanto"), "avisa para conferir se faltou algum");
    const left = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open(EQP.BRAND.w + "-pdf-inbox", 1); q.onsuccess = () => { const r = q.result.transaction("items").objectStore("items").getAll(); r.onsuccess = () => res(r.result.length); }; }));
    ok(left === 0, "a caixa de entrada fica vazia", left);
    await p.screenshot({ path: S + "j2_recuperados.png" });
    await ctx.close();
  }

  // ---------- D) o vigia não pode recarregar à toa (carga lenta) nem contar tentativas em dobro (página cortada)
  for (const [cpu, kbps] of [[20, 0], [8, 1500]]) {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    let docs = 0; p.on("framenavigated", (f) => { if (f === p.mainFrame()) docs++; });
    const s = await ctx.newCDPSession(p);
    await s.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    if (kbps) await s.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: kbps * 125, uploadThroughput: kbps * 125 });
    await p.goto(URL0, { waitUntil: "commit" });
    const started = await p.waitForFunction(() => window.__eqpStarted === true, null, { timeout: 170000 }).then(() => true, () => false);
    await p.waitForTimeout(6000);          // tempo de sobra para o vigia agir, se fosse agir
    ok(started && docs === 1, `carga lenta (processador ${cpu}× mais lento, rede ${kbps || "livre"} kbps): abre sem recarregar`, { started, docs });
    await ctx.close();
  }
  {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    let docs = 0; p.on("framenavigated", (f) => { if (f === p.mainFrame()) docs++; });
    await ctx.route("http://localhost:8765/", async (route) => { const r = await route.fetch(); const body = await r.text(); await route.fulfill({ response: r, body: body.slice(0, Math.floor(body.length * 0.6)) }); });
    await p.goto("http://localhost:8765/", { waitUntil: "commit" });
    await p.waitForTimeout(16000);
    const msg = await p.evaluate(() => (document.getElementById("bootMsg") || {}).textContent);
    ok(docs === 4, "página cortada sempre: 1 carga + 3 tentativas, sem contar em dobro", docs);
    ok(/Não foi possível carregar o editor/.test(msg || ""), "página cortada sempre: depois das tentativas mostra a mensagem", msg);
    await ctx.close();
  }
  {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    let docs = 0, served = 0; p.on("framenavigated", (f) => { if (f === p.mainFrame()) docs++; });
    await ctx.route("http://localhost:8765/", async (route) => { const r = await route.fetch(); const body = await r.text(); served++; await route.fulfill({ response: r, body: served === 1 ? body.slice(0, Math.floor(body.length * 0.6)) : body }); });
    await p.goto("http://localhost:8765/", { waitUntil: "commit" });
    const started = await p.waitForFunction(() => window.__eqpStarted === true && !document.getElementById("boot"), null, { timeout: 30000 }).then(() => true, () => false);
    ok(started && docs === 2, "página cortada só na primeira vez: recarrega uma vez e abre", { started, docs });
    await ctx.close();
  }
} catch (e) { console.log("ERRO", e.message.slice(0, 500)); fail++; }
console.log("erros:", errs.slice(0, 6), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
