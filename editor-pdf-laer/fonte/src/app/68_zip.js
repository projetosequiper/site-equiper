/*
 * Arquivos .zip: ler os PDFs de dentro de um zip e gravar um zip com PDFs.
 * Feito aqui mesmo (sem biblioteca), usando a compactação que o navegador já tem.
 */

const ZIP_MAX_TOTAL = 1500e6;   // limite de segurança para o conteúdo descompactado

function looksLikeZip(bytes) {
  return bytes.length > 22 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05) && (bytes[3] === 0x04 || bytes[3] === 0x06);
}

function zipFail(msg) { const e = new Error(msg); e.user = true; return e; }

// Nomes antigos (sem a marca de UTF-8) vêm na página de código do DOS usada no Brasil (CP850).
const CP850_HIGH = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ";
function zipName(bytes, utf8) {
  if (utf8) return new TextDecoder("utf-8").decode(bytes);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { /* não é UTF-8: página de código antiga */ }
  let s = "";
  for (const b of bytes) s += b < 128 ? String.fromCharCode(b) : CP850_HIGH[b - 128];
  return s;
}

async function zipPipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/**
 * Lê um zip e devolve os PDFs de dentro: [{ name, data }] (name sem as pastas).
 * `other` conta os arquivos que não são PDF (para avisar).
 */
async function zipReadPdfs(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.length;
  let eocd = -1;
  for (let k = n - 22; k >= Math.max(0, n - 22 - 65535); k--) if (dv.getUint32(k, true) === 0x06054b50) { eocd = k; break; }
  if (eocd < 0) throw zipFail("O arquivo .zip está danificado ou incompleto.");
  const count = dv.getUint16(eocd + 10, true), cdSize = dv.getUint32(eocd + 12, true), cdOff = dv.getUint32(eocd + 16, true);
  if (count === 0xffff || cdOff === 0xffffffff || cdSize === 0xffffffff) throw zipFail("Este .zip é grande demais para abrir aqui (formato ZIP64). Descompacte no Windows e abra os PDFs.");
  if (cdOff + cdSize > n) throw zipFail("O arquivo .zip está danificado ou incompleto.");
  const entries = [];
  let p = cdOff, other = 0, total = 0;
  for (let k = 0; k < count; k++) {
    if (p + 46 > n || dv.getUint32(p, true) !== 0x02014b50) throw zipFail("O arquivo .zip está danificado.");
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), el2 = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
    const full = zipName(bytes.subarray(p + 46, p + 46 + nl), !!(flags & 0x800)).replace(/\\/g, "/");
    p += 46 + nl + el2 + cl;
    const base = full.split("/").pop();
    if (!base || full.endsWith("/")) continue;                             // pasta
    if (full.startsWith("__MACOSX/") || base.startsWith("._") || base.startsWith(".")) continue;   // sobras do macOS e ocultos
    if (!/\.pdf$/i.test(base)) { other++; continue; }
    if (flags & 1) throw zipFail("Este .zip é protegido por senha. Descompacte no Windows (com a senha) e abra os PDFs.");
    if (csize === 0xffffffff || usize === 0xffffffff || local === 0xffffffff) throw zipFail("Este .zip é grande demais para abrir aqui (formato ZIP64). Descompacte no Windows e abra os PDFs.");
    if (method !== 0 && method !== 8) throw zipFail(`O arquivo “${base}” usa um tipo de compactação que o editor não lê. Descompacte no Windows e abra os PDFs.`);
    total += usize;
    if (total > ZIP_MAX_TOTAL) throw zipFail("O conteúdo deste .zip é grande demais para abrir de uma vez. Descompacte no Windows e abra os PDFs.");
    entries.push({ name: base, path: full, method, csize, usize, local });
  }
  const out = [];
  for (const e of entries) {
    if (e.local + 30 > n || dv.getUint32(e.local, true) !== 0x04034b50) throw zipFail("O arquivo .zip está danificado.");
    const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
    if (start + e.csize > n) throw zipFail("O arquivo .zip está danificado ou incompleto.");
    const raw = bytes.subarray(start, start + e.csize);
    let data;
    if (e.method === 0) data = raw.slice();
    else {
      if (typeof DecompressionStream !== "function") throw zipFail("Este navegador não descompacta .zip. Use o Edge ou o Chrome atualizados.");
      try { data = await zipPipe(raw, new DecompressionStream("deflate-raw")); }
      catch (err) { throw zipFail(`Não foi possível descompactar “${e.name}”. O .zip pode estar danificado.`); }
    }
    out.push({ name: e.name, path: e.path, data });
  }
  out.sort((a, b) => a.path.localeCompare(b.path, "pt-BR", { numeric: true, sensitivity: "base" }));
  return { files: out, other };
}

// ---- gravar

let CRC_TABLE = null;
function crc32(bytes) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[i] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Monta um zip com os arquivos dados: [{ name, data: Uint8Array }]. Devolve Uint8Array. */
async function zipWrite(files) {
  const enc = new TextEncoder(), now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data);
    let body = f.data, method = 0;
    if (typeof CompressionStream === "function") {
      try { const z = await zipPipe(f.data, new CompressionStream("deflate-raw")); if (z.length < f.data.length) { body = z; method = 8; } } catch (e) { /* guarda sem compactar */ }
    }
    if (f.data.length > 0xfffffffe || offset + body.length > 0xfffffffe) throw zipFail("O conjunto é grande demais para um .zip comum (mais de 4 GB).");
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x800, true); head.setUint16(8, method, true);
    head.setUint16(10, dosTime, true); head.setUint16(12, dosDate, true); head.setUint32(14, crc, true);
    head.setUint32(18, body.length, true); head.setUint32(22, f.data.length, true); head.setUint16(26, name.length, true); head.setUint16(28, 0, true);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x800, true); cen.setUint16(10, method, true);
    cen.setUint16(12, dosTime, true); cen.setUint16(14, dosDate, true); cen.setUint32(16, crc, true);
    cen.setUint32(20, body.length, true); cen.setUint32(24, f.data.length, true); cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    parts.push(new Uint8Array(head.buffer), name, body);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...parts, ...central, new Uint8Array(end.buffer)]).arrayBuffer());
}
