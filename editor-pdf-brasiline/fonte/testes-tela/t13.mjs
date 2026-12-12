import { chromium } from "playwright";
const names = ["PEDIDO_010980_A.pdf", "PEDIDO_010981_B.pdf", "PEDIDO_010982_C.pdf", "PEDIDO_010983_D.pdf"];
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const errs = [];
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log("  ✗", n, x === undefined ? "" : JSON.stringify(x)); } };
const tabsOf = (p) => p.evaluate(() => [...document.querySelectorAll(".tab-n")].map((x) => x.textContent));
async function fresh() { const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); await p.goto("http://localhost:8765/?teste"); await p.waitForSelector("#boot", { state: "detached", timeout: 30000 }); return p; }
// 1) arrastar: a lista "some" logo depois do evento, como no navegador real
{
  const p = await fresh();
  await p.evaluate(async (names) => {
    const files = [];
    for (const n of names) files.push(new File([await (await fetch("/__t/" + n)).blob()], n, { type: "application/pdf" }));
    let alive = true;
    const items = files.map((f) => ({ kind: "file", type: f.type, getAsFile: () => (alive ? f : null), getAsFileSystemHandle: () => new Promise((r) => setTimeout(() => r(null), 30)) }));
    const dt = { types: ["Files"], items, get files() { return alive ? files : []; } };
    const ev = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(ev, "dataTransfer", { value: dt });
    document.body.dispatchEvent(ev);
    alive = false;            // depois do evento, o navegador esvazia a lista
  }, names);
  await p.waitForFunction(() => document.querySelectorAll(".tab").length >= 4, null, { timeout: 20000 }).catch(() => {});
  const t = await tabsOf(p);
  ok(t.length === 4, "arrastar 4: abriram os 4", t);
  ok(JSON.stringify(t) === JSON.stringify(names.map((n) => n.replace(".pdf", ""))), "arrastar 4: na ordem", t);
  await p.close();
}
// 2) "Abrir com" no Windows: 4 pedidos chegando ao mesmo tempo (mais um chegando no meio)
{
  const p = await fresh();
  await p.evaluate(async (names) => {
    const mk = async (n) => { const f = new File([await (await fetch("/__t/" + n)).blob()], n, { type: "application/pdf" }); const h = { kind: "file", name: n, getFile: async () => { await new Promise((r) => setTimeout(r, Math.random() * 80)); return f; }, queryPermission: async () => "granted", isSameEntry: async (o) => o === h }; return h; };
    const hs = await Promise.all(names.map(mk));
    window.__hs = hs;
  }, names);
  // dispara os pedidos sem esperar um pelo outro
  await p.evaluate(() => { window.__t = [EQP.openFile ? null : null]; });
  await p.evaluate(() => { for (const h of window.__hs) EQP.openHandle(h); });
  await p.waitForFunction(() => document.querySelectorAll(".tab").length >= 4, null, { timeout: 20000 }).catch(() => {});
  const t = await tabsOf(p);
  ok(t.length === 4, "4 pedidos juntos: abriram os 4", t);
  ok(JSON.stringify(t) === JSON.stringify(names.map((n) => n.replace(".pdf", ""))), "4 pedidos juntos: na ordem", t);
  // pedir de novo os mesmos 4 juntos: não duplica
  await p.evaluate(() => { for (const h of window.__hs) EQP.openHandle(h); });
  await p.waitForTimeout(2500);
  ok((await tabsOf(p)).length === 4, "repetidos não duplicam");
  await p.close();
}
console.log("erros:", errs.slice(0, 6), `OK: ${pass} passaram, ${fail} falharam`); await b.close();
