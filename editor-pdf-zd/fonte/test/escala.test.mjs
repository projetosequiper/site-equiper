// Leitura da escala escrita na folha (areaScaleRead, de src/app/64_areas.js) com as palavras que o motor entrega.
// 3.54: carimbo com o rótulo "Escala:" em cima e o valor embaixo, valor escrito com espaços ("1 : 50"), e o que NÃO é escala
// ("Prancha: 1/5", "ESCADA 1:20", traço 1:3). Os PDFs de test/arquivos/escala/ são feitos por test/arquivos/escala/gera.py.
import * as mupdf from "mupdf";
import fs from "fs";
import { createRequire } from "module";
import { fileURLToPath } from "url";
const require = createRequire(import.meta.url);
const { createEngine } = require("../src/engine.js");
const D = fileURLToPath(new URL("./arquivos/escala/", import.meta.url));
const src = fs.readFileSync(fileURLToPath(new URL("../src/app/64_areas.js", import.meta.url)), "utf8");
const a = src.indexOf("const SCALE_LABEL"), b = src.indexOf("/** As escalas diferentes escritas na folha");
if (a < 0 || b < a) throw new Error("não achei a leitura da escala em 64_areas.js");
const areaScaleRead = new Function(src.slice(a, b) + "\nreturn areaScaleRead;")();
const casos = {
  "carimbo.pdf": [50, [50], "carimbo: rótulo em cima, \"1 : 50\" embaixo"],
  "indicada.pdf": [50, [50, 20], "carimbo \"INDICADA\" com \"1/5\" da prancha ao lado; ESC. 1:50 (duas vezes) e ESC.: 1/20 nos desenhos"],
  "escada.pdf": [null, [], "\"ESCADA\" com 1:20 embaixo, traço 1:3, \"Escritório 1:1\": nada disso é escala"],
  "tabela.pdf": [75, [75], "cabeçalhos ESCALA | PRANCHA com 1/75 e 1/5 embaixo"],
  "vertical.pdf": [100, [100], "carimbo na vertical (texto girado)"],
  "so_valor.pdf": [25, [25], "a palavra escala longe e um 1:25 sozinho; \"Folha: 1/3\" não conta"],
  "linha.pdf": [50, [50, 100], "na mesma linha: ESC.: 1/50, ESCALA 1:100 e colado (ESC.:1/50)"],
  "sem.pdf": [null, [], "folha sem escala: \"Folha 1/5\", \"11:30\""],
};
let pass = 0, fail = 0;
for (const [f, [quer, todos, nome]] of Object.entries(casos)) {
  const E = createEngine(mupdf, {});
  E.open(new Uint8Array(fs.readFileSync(D + f)), f);
  const c = E.words(0), d = areaScaleRead(c);
  if (d === quer && JSON.stringify(c.scaleAll) === JSON.stringify(todos)) pass++;
  else { fail++; console.log("  ✗", f, "—", nome, "→", d, JSON.stringify(c.scaleAll), "(esperado", quer, JSON.stringify(todos) + ")"); }
}
console.log(`${fail ? "FALHOU" : "OK"}: ${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
