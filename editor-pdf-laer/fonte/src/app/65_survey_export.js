/*
 * Saídas do levantamento: planilha do Excel (.xlsx) e relatório para imprimir/salvar em PDF,
 * no padrão Equiper, com as folhas marcadas.
 */

const XLSX_TYPES = [{ description: "Planilha do Excel", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } }];
const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function surveyMeta() {
  const i = View.page;
  return {
    doc: Doc.name,
    date: new Date().toLocaleDateString("pt-BR"),
    scale: areaScaleLabel(i) || "sem escala",
  };
}

/** Planilha .xlsx mínima (uma aba), com números de verdade e duas casas decimais. */
async function surveyXlsxBytes() {
  const T = surveyTables(), m = surveyMeta();
  const col = (n) => String.fromCharCode(65 + n);
  let r = 0;
  const rows = [];
  const row = (cells) => {
    r++;
    rows.push(`<row r="${r}">` + cells.map((c, n) => {
      if (c == null || c === "") return "";
      const ref = col(n) + r, v = c.v !== undefined ? c.v : c, s = c.s || 0;
      if (typeof v === "number") return `<c r="${ref}" s="${s || (Number.isInteger(v) ? 6 : 2)}"><v>${Math.round(v * 1e4) / 1e4}</v></c>`;
      if (v === "") return "";
      return `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
    }).join("") + "</row>");
  };
  row([{ v: i18nT("Levantamento — {0}", m.doc), s: 4 }]);
  row([{ v: i18nT("Data: {0} · Escala: {1}", m.date, m.scale), s: 0 }]);
  for (const t of T) {
    row([]);
    row([{ v: t.title, s: 1 }]);
    row(t.head.map((h) => ({ v: h, s: 5 })));
    for (const rr of t.rows) row(rr);
    if (t.total) row(t.total.map((v) => (typeof v === "number" ? { v, s: 3 } : { v, s: 1 })));
  }
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="6" width="17" customWidth="1"/></cols><sheetData>${rows.join("")}</sheetData></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FFD71A1F"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2B2B2B"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  const enc = (s) => new TextEncoder().encode(s);
  const files = [
    { name: "[Content_Types].xml", data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`) },
    { name: "_rels/.rels", data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`) },
    { name: "xl/workbook.xml", data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(tr("Levantamento"))}" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
    { name: "xl/_rels/workbook.xml.rels", data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
    { name: "xl/worksheets/sheet1.xml", data: enc(sheet) },
    { name: "xl/styles.xml", data: enc(styles) },
  ];
  return zipWrite(files);
}

async function surveyXlsx() {
  let bytes;
  try { bytes = await surveyXlsxBytes(); } catch (e) { toast("Não foi possível montar a planilha: " + e.message, { kind: "warn" }); return; }
  const h = await saveBytesAs(bytes, T("Levantamento_{0}.xlsx", baseName()), XLSX_TYPES);
  if (h) { toast("Planilha salva: " + h.name); logAction("Levantamento salvo em " + h.name); }
}

// ------------------------------------------------------------------ relatório

/** Imagem da folha com as marcações do levantamento (JPEG em data URL). */
async function surveyPageImage(i) {
  const pg = Doc.pages[i];
  let k = 2000 / Math.max(pg.w, pg.h);
  if (pg.w * pg.h * k * k > 5e6) k = Math.sqrt(5e6 / (pg.w * pg.h));
  const r = await Engine.call("renderRegion", { page: i, k, x: 0, y: 0, w: pg.w * k, h: pg.h * k, annots: true });
  const cv = document.createElement("canvas");
  cv.width = r.w; cv.height = r.h;
  const g = cv.getContext("2d");
  g.putImageData(new ImageData(r.pixels, r.w, r.h), 0, 0);
  g.save(); g.scale(k, k);
  const u = 1 / k, items = areasState().items, catN = {};
  const font = (px, bold) => { g.font = `${bold ? "700 " : ""}${px * u}px Arial, Helvetica, sans-serif`; };
  const tag = (x, y, t, color) => {
    font(15, true); g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 4 * u; g.strokeStyle = "#fff"; g.lineJoin = "round"; g.strokeText(t, x, y);
    g.fillStyle = color; g.fillText(t, x, y);
  };
  const poly = (pts, close) => { g.beginPath(); pts.forEach((p, n) => (n ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); };
  for (const it of items) {
    if (it.kind === "tcount") { g.fillStyle = "rgba(255,200,0,.45)"; for (const h of it.hits) if (h.page === i) g.fillRect(h.rect[0], h.rect[1], h.rect[2] - h.rect[0], h.rect[3] - h.rect[1]); continue; }
    if (it.page !== i) continue;
    if (it.kind === "read") {
      g.fillStyle = "rgba(18,161,80,.25)"; g.strokeStyle = "#0c7a3c"; g.lineWidth = 2 * u;
      g.fillRect(it.rect[0], it.rect[1], it.rect[2] - it.rect[0], it.rect[3] - it.rect[1]); g.strokeRect(it.rect[0], it.rect[1], it.rect[2] - it.rect[0], it.rect[3] - it.rect[1]);
    } else if (it.kind === "area") {
      poly(it.pts, true);
      g.fillStyle = it.sub ? "rgba(215,26,31,.18)" : "rgba(18,161,80,.18)"; g.fill();
      g.strokeStyle = it.sub ? "#d71a1f" : "#0c7a3c"; g.lineWidth = 2.5 * u; g.stroke();
      const c = polyCentroid(it.pts);
      tag(c[0], c[1], (it.sub ? "− " : "") + fmtArea(it.value) + " m²", it.sub ? "#b0141a" : "#0a5f2f");
    } else if (it.kind === "dist") {
      poly(it.pts); g.strokeStyle = "#1f5fd1"; g.lineWidth = 2.5 * u; g.stroke();
      const [a, b] = it.pts; tag((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, fmtLen(it.value) + " m", "#1f5fd1");
    } else if (it.kind === "path") {
      const col = rgbHex(sysOf(it.sys).c);
      poly(it.pts); g.strokeStyle = col; g.lineWidth = 3 * u; g.stroke();
      const last = it.pts[it.pts.length - 1]; tag(last[0] + 14 * u, last[1] - 12 * u, fmtLen(it.value) + " m", col);
    } else if (it.kind === "pt") {
      catN[it.cat] = (catN[it.cat] || 0) + 1;
      g.beginPath(); g.arc(it.p[0], it.p[1], 9 * u, 0, Math.PI * 2); g.fillStyle = rgbHex(catOf(it.cat).c); g.fill();
      g.lineWidth = 2 * u; g.strokeStyle = "#fff"; g.stroke();
      font(11, true); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(catN[it.cat]), it.p[0], it.p[1] + 0.5 * u);
    }
  }
  g.restore();
  return { src: cv.toDataURL("image/jpeg", 0.86), landscape: pg.w > pg.h };
}

async function surveyReportHtml() {
  const T = surveyTables(), m = surveyMeta(), S = surveySummary();
  const pages = [...new Set(S.st.items.flatMap((it) => (it.kind === "tcount" ? it.hits.map((h) => h.page) : [it.page])))].filter((p) => p != null).sort((a, b) => a - b);
  const imgs = [];
  for (const p of pages.slice(0, 12)) imgs.push({ page: p, ...(await surveyPageImage(p)) });
  const logo = new URL(BRAND.logo.src, location.href).href;
  const cell = (v) => `<td class="${typeof v === "number" ? "n" : ""}">${xmlEsc(cellTxt(v))}</td>`;
  const tables = T.map((t) => `
    <section><h2><span>${xmlEsc(t.title)}</span></h2>
    <table><thead><tr>${t.head.map((h, n) => `<th class="${n ? "n" : ""}">${xmlEsc(h)}</th>`).join("")}</tr></thead>
    <tbody>${t.rows.map((r) => `<tr>${r.map(cell).join("")}</tr>`).join("")}</tbody>
    ${t.total ? `<tfoot><tr>${t.total.map(cell).join("")}</tr></tfoot>` : ""}</table></section>`).join("");
  const cards = [];
  if (S.areas.length) cards.push(["Área total", fmtArea(S.areaTotal) + " m²", true]);
  if (S.volRows.length) cards.push(["Volume", fmt2(S.volTotal) + " m³"]);
  for (const g of S.bySys) cards.push([g.sys.label, fmtLen(S.st.extra ? g.withExtra : g.len) + " m"]);
  for (const g of S.byCat.slice(0, 4)) cards.push([g.cat.name, String(g.n)]);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Levantamento - ${xmlEsc(m.doc.replace(/\.pdf$/i, ""))}</title>
<style>
@page { size: A4; margin: 12mm 12mm 18mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 10pt/1.35 Helvetica, Arial, sans-serif; color: #1d1d1d; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
header { display: flex; align-items: center; gap: 16px; padding-bottom: 8px; border-bottom: 2.5px solid #d71a1f; }
header img { height: 34px; }
header .t { flex: 1; text-align: center; }
header h1 { margin: 0; font-size: 15pt; letter-spacing: .04em; }
header p { margin: 2px 0 0; color: #555; }
.meta { display: flex; gap: 0; margin: 10px 0 12px; border: 1px solid #ddd; }
.meta div { flex: 1; padding: 6px 10px; border-left: 1px solid #ddd; }
.meta div:first-child { border-left: 0; flex: 2; }
.meta b { display: block; font-size: 7.5pt; color: #d71a1f; letter-spacing: .03em; }
.cards { display: flex; gap: 6px; margin: 0 0 12px; flex-wrap: wrap; }
.card { flex: 1; min-width: 110px; background: #2b2b2b; color: #fff; padding: 7px 10px; }
.card.hi { background: #d71a1f; }
.card small { display: block; font-size: 7.5pt; opacity: .85; }
.card b { font-size: 12.5pt; }
section { margin: 0 0 12px; break-inside: avoid; }
h2 { margin: 0 0 4px; font-size: 9pt; }
h2 span { display: inline-block; background: #d71a1f; color: #fff; padding: 2px 8px; }
table { width: 100%; border-collapse: collapse; }
th { background: #2b2b2b; color: #fff; font-weight: 700; text-align: left; padding: 4px 8px; font-size: 8.5pt; }
td { padding: 3.5px 8px; border-bottom: 1px solid #e4e4e4; }
tbody tr:nth-child(even) td { background: #f5f5f5; }
.n { text-align: right; font-variant-numeric: tabular-nums; }
tfoot td { font-weight: 700; background: #e9e9e9; border-top: 2px solid #d71a1f; }
.sheet { break-before: page; }
.sheet h3 { margin: 0 0 6px; font-size: 10pt; }
.sheet img { width: 100%; border: 1px solid #ccc; }
footer { position: fixed; bottom: 0; left: 0; right: 0; display: flex; justify-content: space-between; border-top: 1.5px solid #d71a1f; padding-top: 3px; font-size: 7.5pt; color: #555; }
</style></head><body>
<header><img src="${logo}" alt="${xmlEsc(BRAND.short)}"><div class="t"><h1>LEVANTAMENTO</h1><p>${xmlEsc(m.doc)}</p></div><div style="width:90px"></div></header>
<div class="meta"><div><b>ARQUIVO</b>${xmlEsc(m.doc)}</div><div><b>DATA</b>${m.date}</div><div><b>ESCALA</b>${xmlEsc(m.scale)}</div></div>
${cards.length ? `<div class="cards">${cards.map((c) => `<div class="card${c[2] ? " hi" : ""}"><small>${xmlEsc(c[0])}</small><b>${xmlEsc(c[1])}</b></div>`).join("")}</div>` : ""}
${tables}
${imgs.map((im) => `<div class="sheet"><h3>Folha ${im.page + 1}</h3><img src="${im.src}" alt="Folha ${im.page + 1}"></div>`).join("")}
<footer><span>${xmlEsc(BRAND.company)}</span><span>Levantamento gerado pelo Editor de PDF</span></footer>
</body></html>`;
}

/** Abre o relatório para imprimir; no Windows, escolha "Salvar como PDF" (ou "Microsoft Print to PDF"). */
async function surveyReport() {
  busy("Montando o relatório…", null);
  let html;
  try { html = await surveyReportHtml(); }
  catch (e) { busyDone(); toast("Não foi possível montar o relatório: " + e.message, { kind: "warn" }); return; }
  busyDone();
  const old = document.getElementById("printFrame");
  if (old) old.remove();
  const fr = el("iframe", { id: "printFrame", title: "Relatório", style: { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" } });
  document.body.append(fr);
  fr.srcdoc = html;
  await new Promise((res) => fr.addEventListener("load", res, { once: true }));
  i18nAdopt(fr.contentDocument);                       // idiomas: o relatório sai no idioma do programa
  const imgs = [...fr.contentDocument.images];
  await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; }))));
  toast("Na janela de impressão, escolha “Salvar como PDF” para guardar o relatório.", { ms: 7000 });
  fr.contentWindow.focus();
  fr.contentWindow.print();
  logAction("Relatório do levantamento aberto para imprimir");
}
