// 3.44 (todas as versões): a lista de recentes não some (recarregar, atualizar, permissão não dada); botão Abrir só com o ícone;
// ícones do programa instalado com o retrato do arquivo no nome (para o navegador trocar o ícone de quem já instalou).
import { start, ok, report, S } from "./lib.mjs";
import fs from "fs";
const b64 = fs.readFileSync(S + "areas/planta_aq_a.pdf").toString("base64");
const { browser, page: p, errs } = await start();
const state = () => p.evaluate(async () => { const db = await new Promise((res, rej) => { const q = indexedDB.open(EQP.BRAND.db); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const banco = await new Promise((res) => { const t = db.transaction("recents").objectStore("recents").getAll(); t.onsuccess = () => res(t.result.map((r) => r.name).sort()); t.onerror = () => res(["erro"]); });
  db.close();
  return { tela: [...document.querySelectorAll("#recentList .recent b")].map((b) => b.textContent), banco }; });
const openH = (name) => p.evaluate(async ([b64, name]) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const root = await navigator.storage.getDirectory(), fh = await root.getFileHandle(name, { create: true }), w = await fh.createWritable(); await w.write(u); await w.close();
  return EQP.openHandle(fh); }, [b64, name]);
const ready = async () => { await p.waitForSelector("#boot", { state: "detached", timeout: 30000 }); await p.waitForTimeout(700); };
try {
  // começa limpo (outros testes podem ter deixado arquivos na lista)
  await p.evaluate(() => document.getElementById("recentsClear").click()); await p.waitForTimeout(300);
  ok(await openH("casa um.pdf"), "abre o primeiro arquivo"); await p.waitForTimeout(1200);
  ok(await openH("casa dois.pdf"), "abre o segundo arquivo"); await p.waitForTimeout(1200);
  let s = await state();
  ok(s.banco.join() === "casa dois.pdf,casa um.pdf", "os dois ficam guardados na lista de recentes", s);
  // recarregar (é o que a atualização faz no fim)
  await p.reload(); await ready();
  s = await state();
  ok(s.tela.join() === "casa dois.pdf,casa um.pdf", "depois de recarregar a lista continua na tela inicial, o mais recente em cima", s);
  // o que o botão Atualizar faz: o service worker baixa tudo de novo; depois a página recarrega
  const sw = await p.evaluate(async () => { const reg = await navigator.serviceWorker.ready; const w = navigator.serviceWorker.controller || reg.active; if (!w) return "sem service worker";
    return new Promise((res) => { navigator.serviceWorker.addEventListener("message", (ev) => { if (ev.data && ev.data.t === "refreshed") res("ok " + ev.data.ok); }); w.postMessage({ t: "refresh" }); setTimeout(() => res("tempo"), 20000); }); });
  await p.reload(); await ready();
  s = await state();
  ok(sw === "ok true" && s.tela.length === 2 && s.banco.length === 2, "depois de atualizar o programa a lista continua lá", [sw, s]);
  // clicar num recente sem dar a permissão de leitura: o arquivo NÃO sai da lista
  await p.evaluate(() => { const P = FileSystemFileHandle.prototype; window.__keep = { q: P.queryPermission, r: P.requestPermission, g: P.getFile };
    P.queryPermission = async () => "prompt"; P.requestPermission = async () => "denied"; P.getFile = async () => { throw new DOMException("sem permissão", "NotAllowedError"); }; });
  await p.click("#recentList .recent >> nth=0"); await p.waitForTimeout(900);
  s = await state();
  ok(s.tela.length === 2 && s.banco.length === 2 && /Sem permissão para ler/.test(await p.textContent("#toasts")), "sem a permissão de leitura, o arquivo continua na lista (só avisa)", s);
  await p.evaluate(() => { const P = FileSystemFileHandle.prototype; P.queryPermission = window.__keep.q; P.requestPermission = window.__keep.r; P.getFile = window.__keep.g; });
  // arquivo apagado do disco: esse sim sai da lista ao tentar abrir
  await p.evaluate(async () => { const root = await navigator.storage.getDirectory(); await root.removeEntry("casa dois.pdf"); });
  await p.click("#recentList .recent >> text=casa dois.pdf"); await p.waitForTimeout(900);
  s = await state();
  ok(s.tela.join() === "casa um.pdf" && s.banco.join() === "casa um.pdf", "o arquivo que não existe mais sai da lista; o outro fica", s);
  // o programa pede ao navegador para guardar os dados de forma permanente (o navegador de teste pode responder que não)
  const keep = await p.evaluate(async () => ({ fn: typeof EQP.storageKeep, st: await EQP.storageKeep(), real: await navigator.storage.persisted() }));
  ok(keep.fn === "function" && keep.st === keep.real, "pede a guarda permanente e mostra o que o navegador respondeu", keep);
  // botão Abrir: só o ícone, com nome para quem usa leitor de tela, e continua abrindo o seletor
  const ob = await p.evaluate(() => { const b = document.getElementById("openBtn"), r = b.getBoundingClientRect(); return { text: b.textContent.trim(), svg: !!b.querySelector("svg"), aria: b.getAttribute("aria-label"), title: b.title, w: r.width, h: r.height }; });
  ok(ob.text === "" && ob.svg && ob.aria === "Abrir PDF" && /Ctrl\+O/.test(ob.title) && ob.w >= 30 && ob.w <= 40, "botão Abrir da barra de cima só com o ícone", ob);
  await p.evaluate(() => { window.__picked = 0; window.showOpenFilePicker = async () => { window.__picked++; throw new DOMException("cancelado", "AbortError"); }; });
  await p.click("#openBtn"); await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.__picked)) === 1, "clicar nele abre o seletor de arquivos");
  // ícones do programa instalado: nome com o retrato do arquivo, iguais na página, no manifesto e no service worker
  const ic = await p.evaluate(async () => { const out = { man: [], ok: [], link: document.querySelector('link[rel="icon"][sizes="192x192"]').getAttribute("href"), sw: await (await fetch("sw.js", { cache: "no-store" })).text() };
    for (const f of ["manifest.json", "manifest-frente.json"]) { const m = await (await fetch(f, { cache: "no-store" })).json(); for (const i of m.icons) { out.man.push(i.src); out.ok.push((await fetch(i.src, { cache: "no-store" })).ok); } }
    return out; });
  ok(ic.man.length === 6 && ic.man.every((s2) => /^icons\/icon-(192|512|maskable-512)-[0-9a-f]{8}\.png$/.test(s2)) && ic.ok.every(Boolean) && ic.man.includes(ic.link) && ic.man.every((s2) => ic.sw.includes('"' + s2 + '"')) && !/icons\/icon-192\.png/.test(ic.sw),
    "ícones do manifesto com o retrato do arquivo no nome, presentes na pasta e iguais na página e no service worker", [ic.man, ic.link]);
  // Reunião (3.45): só existe nas versões com o serviço (a interna); nas outras o botão nem aparece e o código não vai
  const mt = await p.evaluate(() => ({ brand: !!EQP.BRAND.meet, hidden: document.getElementById("meetBtn").hidden, code: typeof window.__meet !== "undefined" }));
  ok(mt.brand ? !mt.hidden && mt.code : mt.hidden && !mt.code, "botão Reunião só na versão que tem o serviço", mt);
} catch (e) { ok(false, "erro: " + e.message); console.log(e.stack); }
const bad = errs.filter((e) => !/favicon|DevTools|Download the React/.test(e));
ok(bad.length === 0, "sem erros no console", bad.slice(0, 5));
const fl = report();
await browser.close();
process.exit(fl ? 1 : 0);
