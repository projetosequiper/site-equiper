// Quem já tem o editor instalado no modo antigo: o navegador troca sozinho para o modo novo depois que o site é atualizado?
import { setup, survey, launchEach, files, ORIGIN } from "./p2.mjs";
import fs from "fs";
const M = "/tmp/dist3/manifest.json";
const { ctx, bs } = await setup("profile11");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const appPages = () => ctx.pages().filter((p) => p.url().startsWith(ORIGIN));
const closeAll = async () => { for (const p of appPages()) await p.close().catch(() => {}); await wait(1200); };
const round = async (label) => {
  await closeAll();
  await launchEach(bs, files(6), 0); await wait(8000);
  const sv = await survey(ctx);
  console.log(label, "→ janelas:", sv.length, "abas:", sv.map((w) => (w.tabs || []).length), "travadas:", sv.filter((w) => w.boot).length);
  return sv;
};
await round("instalação antiga, 6 arquivos");
// o site é atualizado: manifesto novo
fs.writeFileSync(M, fs.readFileSync(M, "utf8").replace('"client_mode": ["focus-existing", "auto"]', '"client_mode": "navigate-new"'));
for (let k = 1; k <= 4; k++) await round(`depois de publicar o modo novo, ${k}ª abertura`);
await ctx.close();
