"""Calculadora Equiper: colar da área de transferência + exportar a sequência de contas (28/12/2026).

Aplica as mesmas trocas (trecho antigo -> trecho novo) nos arquivos que têm o código da calculadora:
  - na FONTE do ERP: o módulo da calculadora e o arquivo que tem o estilo dela (as regras .calc-…), juntos na mesma chamada:
        python3 calc_colar_exportar.py tela/mod/04_calculadora.js <arquivo do estilo da base>
    depois, montar o ERP como sempre (o montar.py refaz o index.html do ERP e a calculadora/index.html);
  - ou direto num arquivo montado (calculadora/index.html, ou o index.html do ERP).
Cada trecho antigo tem de existir exatamente uma vez no conjunto dos arquivos dados; senão para sem gravar nada.
O editor de PDF (Equiper Studio) já tem isto desde a 3.52: o src/app/77_calc.js dele é gerado da calculadora/index.html do ERP
pelo ferramentas/calc2editor.py. Enquanto a fonte do ERP não tiver estas trocas, aplique este arquivo na calculadora/index.html
antes de gerar o 77_calc.js de novo."""
import sys

TROCAS = []
def troca(nome, antigo, novo): TROCAS.append((nome, antigo, novo))

# 1) estilo: a linha de botões do histórico
troca('estilo',
".calc-hl{display:block;margin:4px auto 2px;border:0;background:none;color:#ff6b6b;font-size:12px;cursor:pointer}.calc-hv{color:#77777f;font-size:12px;text-align:center;padding:10px}",
".calc-hl{display:block;margin:4px auto 2px;border:0;background:none;color:#ff6b6b;font-size:12px;cursor:pointer}.calc-hv{color:#77777f;font-size:12px;text-align:center;padding:10px}\n"
".calc-hb{display:flex;flex-wrap:wrap;gap:4px;position:sticky;top:-4px;z-index:1;background:#09090a;padding:2px 0 5px;margin-bottom:2px;border-bottom:1px solid #1d1d21}\n"
".calc-hb button{flex:1 1 auto;display:block;margin:0;border:0;background:#1a1a1d;color:#d5d5da;font-size:11px;font-weight:600;padding:6px 5px;border-radius:7px;cursor:pointer;white-space:nowrap}\n"
".calc-hb button:hover{background:#2a2a2f;color:#fff}.calc-hb button.calc-hl{color:#ff6b6b}\n"
"#calc .calc-acoes button{flex:1 1 auto;white-space:nowrap}")   # três botões (Copiar · Colar · Inserir no campo): cada um do tamanho do seu texto

# 2) histórico: guarda a hora de cada conta e até 200 contas (eram 40)
troca('histórico',
"function calcHist(expr, v){ CALC.hist.unshift({ e: expr, v }); CALC.hist = CALC.hist.slice(0, 40); calcSalva(); }",
"function calcHist(expr, v){ CALC.hist.unshift({ e: expr, v, t: Date.now() }); CALC.hist = CALC.hist.slice(0, 200); calcSalva(); }   // t: quando a conta foi feita (para exportar)")

# 3) botão Colar ao lado do Copiar
troca('botão Colar',
"""<div class="calc-acoes"><button id="calcCopiar" title="Copiar o resultado">Copiar</button>${CALC.solo ? '' : '<button id="calcInserir">Inserir no campo</button>'}</div>""",
"""<div class="calc-acoes"><button id="calcCopiar" title="Copiar o resultado">Copiar</button><button id="calcColar" title="Colar um número ou uma conta copiada (Ctrl+V)">Colar</button>${CALC.solo ? '' : '<button id="calcInserir">Inserir no campo</button>'}</div>""")
troca('liga o Colar',
"calcQ('#calcCopiar').onclick = calcCopia;",
"calcQ('#calcCopiar').onclick = calcCopia; calcQ('#calcColar').onclick = calcColaBt;")

# 4) histórico na tela: Copiar contas · Exportar · Limpar histórico
troca('botões do histórico',
"""    h.innerHTML = CALC.hist.length ? CALC.hist.map((x, i) => `<div class="calc-h" data-h="${i}" title="Usar este resultado"><span>${esc(x.e)} =</span><b>${esc(calcFmt(x.v))}</b></div>`).join('')
      + '<button class="calc-hl" id="calcHistLimpa">Limpar histórico</button>' : '<div class="calc-hv">Nenhuma conta ainda.</div>';""",
"""    h.innerHTML = CALC.hist.length ? '<div class="calc-hb"><button id="calcSeqCopia" title="Copiar todas as contas, na ordem em que foram feitas">Copiar contas</button>'
      + '<button id="calcSeqXlsx" title="Baixar as contas numa planilha do Excel (.xlsx)">Exportar</button><button class="calc-hl" id="calcHistLimpa">Limpar histórico</button></div>'
      + CALC.hist.map((x, i) => `<div class="calc-h" data-h="${i}" title="Usar este resultado"><span>${esc(x.e)} =</span><b>${esc(calcFmt(x.v))}</b></div>`).join('') : '<div class="calc-hv">Nenhuma conta ainda.</div>';
    const sc = calcQ('#calcSeqCopia'), sx = calcQ('#calcSeqXlsx'); if(sc) sc.onclick = calcCopiaSeq; if(sx) sx.onclick = calcExporta;""")

# 5) copiar passa a usar uma função só para escrever na área de transferência
troca('copiar',
"""  const t = calcPlano(v);
  const el = calcQ('#calc'), d = el ? el.ownerDocument : document, w = d.defaultView || window;   // na janela própria, copia por ela (é a que está em foco)
  try{ await w.navigator.clipboard.writeText(t); }
  catch(e){ const a = d.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; d.body.appendChild(a); a.select(); try{ d.execCommand('copy'); }catch(x){} a.remove(); }
  calcAviso('Copiado: ' + t); if(el) el.focus({ preventScroll: true });
}""",
"""  const t = calcPlano(v);
  await calcEscreve(t);
  calcAviso('Copiado: ' + t); const el = calcQ('#calc'); if(el) el.focus({ preventScroll: true });
}
async function calcEscreve(t){   // põe um texto na área de transferência
  const el = calcQ('#calc'), d = el ? el.ownerDocument : document, w = d.defaultView || window;   // na janela própria, copia por ela (é a que está em foco)
  try{ await w.navigator.clipboard.writeText(t); }
  catch(e){ const a = d.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; d.body.appendChild(a); a.select(); try{ d.execCommand('copy'); }catch(x){} a.remove(); }
}""")

# 6) as funções novas (antes do "teclado, arrastar…")
NOVO = r"""/* ---------- colar e exportar (28/12: "a calculadora tem que aceitar colar da área de transferência, e poder exportar a sequência de contas feitas") ----------
   Colar: Ctrl+V com a calculadora em foco, ou o botão Colar. Aceita
     · um número, como estiver escrito: 1.234,56 · 1,234.56 · 12,5 · 0.75 · R$ 1.234,56 · 12,5 m (com um número só no texto, vale ele);
       um ponto sozinho seguido de três algarismos (1.234) é milhar, como a calculadora mostra;
     · uma conta: 12,5 × 4 + (3 − 1) · 2x3 · =2+3 · "2 + 3 = 5" vale "2 + 3" · também as contas que a própria calculadora exporta;
     · uma lista de números, um por linha (uma coluna copiada do Excel): vira a soma deles.
   Na forma algébrica o que foi colado entra no visor (não faz o = sozinho); em RPN o número, ou o resultado da conta, vai para o X.
   Exportar (no histórico): "Copiar contas" leva todas as contas como texto, na ordem em que foram feitas; "Exportar" baixa uma planilha
   .xlsx (nº, data, conta, resultado). A planilha é montada aqui mesmo (um zip sem compressão), sem depender de nada de fora. */
const calcTx = (s, ...a) => typeof calcTraduz === 'function' ? calcTraduz(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => a[+i] ?? '');   // o editor de PDF traduz (idiomas); o ERP e a avulsa, não
function calcNumTxt(s){   // um número escrito → valor; não é um número → null
  s = String(s).replace(/[\s\u00a0\u202f]/g, '').replace(/[−–—]/g, '-');
  let exp = ''; const me = /^(.*\d)[eE]([+-]?\d{1,3})$/.exec(s); if(me){ s = me[1]; exp = 'e' + me[2]; }
  if(!/^[+-]?\d[\d.,]*$/.test(s) && !/^[+-]?[.,]\d+$/.test(s)) return null;
  const neg = s[0] === '-'; s = s.replace(/^[+-]/, '');
  const np = s.split('.').length - 1, nv = s.split(',').length - 1;
  let dec = '';
  if(np && nv) dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';     // os dois: o último é o decimal
  else if(nv === 1) dec = ',';                                                 // uma vírgula: decimal (12,5)
  else if(np === 1) dec = /^[1-9]\d{0,2}\.\d{3}$/.test(s) ? '' : '.';          // um ponto: 1.234 é milhar; 0.75 e 12.5 são decimais
  const p = dec ? s.split(dec) : [s]; if(p.length > 2) return null;            // vários pontos (ou várias vírgulas) sozinhos: milhar
  let i = p[0]; const d = p[1] || '';
  if(/[.,]/.test(i)){ if(!/^\d{1,3}(\.\d{3})+$/.test(i) && !/^\d{1,3}(,\d{3})+$/.test(i)) return null; i = i.replace(/[.,]/g, ''); }
  if(/[.,]/.test(d)) return null;
  const v = Number((neg ? '-' : '') + (i || '0') + (d ? '.' + d : '') + exp);
  return isFinite(v) ? v : null;
}
const CALC_RE_NUM = /^(\d{1,3}(?:[\u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d[\d.,]*|[.,]\d+)(?:[eE][+-]?\d{1,3}(?![\d.,]))?/;
const CALC_COLA_FN = [['sin⁻¹','asin'],['cos⁻¹','acos'],['tan⁻¹','atan'],['arcsin','asin'],['arccos','acos'],['arctan','atan'],['asin','asin'],['acos','acos'],['atan','atan'],
  ['sqrt','sqrt'],['raiz','sqrt'],['sin','sin'],['sen','sin'],['cos','cos'],['tan','tan'],['tg','tan'],['ln','ln'],['log','log'],['abs','abs'],['√','sqrt'],['∛','cbrt']];
const CALC_COLA_OP = { '+':'+', '-':'-', '−':'-', '–':'-', '—':'-', '*':'*', '×':'*', 'x':'*', 'X':'*', '·':'*', '/':'/', '÷':'/', '^':'^' };
function calcLeTexto(txt){   // o texto colado → os pedaços da conta (como os das teclas); não deu para entender → null
  let s = String(txt).replace(/[\u200b\ufeff]/g, '').replace(/(?:US|R|U)?\$|€|£/gi, ' ').trim();
  if(!s || s.length > 2000) return null;
  const num = v => ({ k:'n', s:String(v), r:true });
  // uma lista de números, um por linha (ou separados por tabulação ou ponto e vírgula): a soma deles
  const partes = s.split(/[\n\r\t;]+/).map(x => x.trim()).filter(Boolean);
  if(partes.length > 1){
    const vs = partes.map(calcNumTxt);
    if(vs.every(v => v !== null)){ const toks = [];
      vs.forEach((v, i) => { if(i || v < 0) toks.push({ k:'op', s: v < 0 ? '-' : '+' }); toks.push(num(Math.abs(v))); });
      return toks; }
  }
  if(s[0] === '=') s = s.slice(1);                                   // fórmula copiada do Excel: =2+3
  const ig = s.indexOf('='); if(ig > 0) s = s.slice(0, ig);         // "2 + 3 = 5" vale "2 + 3"
  s = s.trim(); if(!s) return null;
  const toks = [], operando = () => calcOperando(toks[toks.length - 1]), vezes = () => { if(operando()) toks.push({ k:'op', s:'*' }); };
  let i = 0, pend = false;                                           // pend: função sem parênteses (√9): fecha depois do número
  const fechaPend = () => { if(pend){ toks.push({ k:')', s:')' }); pend = false; } };
  while(i < s.length){
    const r = s.slice(i), c = r[0]; let m;
    if(/\s/.test(c)){ i++; continue; }
    if((m = CALC_RE_NUM.exec(r))){
      if(operando()) return null;                                    // dois números seguidos, sem operação entre eles
      const temExp = /[eE]/.test(m[0]), t = temExp ? m[0] : m[0].replace(/[.,]+$/, ''), v = calcNumTxt(t);
      if(v === null) return null;
      toks.push(num(v)); fechaPend(); i += m[0].length; continue; }
    if(pend && c !== '-' && c !== '−' && c !== 'π') return null;
    const baixo = r.toLowerCase(), fn = CALC_COLA_FN.find(f => baixo.startsWith(f[0]));
    if(fn){ vezes(); toks.push({ k:'fn', s:fn[1] }); i += fn[0].length;
      if(s.slice(i).trimStart()[0] !== '('){ toks.push({ k:'(', s:'(' }); pend = true; }
      continue; }
    if(c === 'π' || /^pi(?![a-z])/i.test(r)){ vezes(); toks.push({ k:'c', s:'π' }); fechaPend(); i += c === 'π' ? 1 : 2; continue; }
    if(c === 'e' && !/^e[a-z0-9]/i.test(r)){ vezes(); toks.push({ k:'c', s:'e' }); i++; continue; }
    if(r.startsWith('**')){ toks.push({ k:'op', s:'^' }); i += 2; continue; }
    if(r.startsWith('⁻¹')){ if(!operando()) return null; toks.push({ k:'p', s:'inv' }); i += 2; continue; }
    if(CALC_COLA_OP[c]){ toks.push({ k:'op', s:CALC_COLA_OP[c] }); i++; continue; }
    if('([{'.includes(c)){ vezes(); toks.push({ k:'(', s:'(' }); i++; continue; }
    if(')]}'.includes(c)){ toks.push({ k:')', s:')' }); i++; continue; }
    if('%²³!'.includes(c)){ if(!operando()) return null; toks.push({ k:'p', s:c }); i++; continue; }
    return null;
  }
  if(pend || !toks.length || toks.length > 400) return null;
  try{ calcAvalia(toks, CALC.ang); }catch(e){ if(e && (e.message === 'incompleta' || e.message === 'vazio')) return null; }   // dividir por zero etc. não é erro de escrita
  return toks;
}
function calcUmNumero(txt){   // texto com um número só no meio (R$ 1.234,56 · 12,5 m · Total: 37,50) → o número; senão null
  const s = String(txt), ms = [...s.matchAll(/\d{1,3}(?:[\u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d[\d.,]*/g)];
  if(ms.length !== 1) return null;
  const v = calcNumTxt(ms[0][0].replace(/[.,]+$/, '')); if(v === null) return null;
  return /(^|[\s($])[-−]$/.test(s.slice(0, ms[0].index)) ? -v : v;   // sinal colado no número: −12,5
}
function calcCola(txt){
  txt = String(txt ?? '');
  if(!txt.trim()) return calcAviso(calcTx('Não há nada copiado para colar.'));
  let toks = calcLeTexto(txt);
  if(!toks){ const v = calcUmNumero(txt); if(v !== null) toks = [{ k:'n', s:String(v), r:true }]; }
  if(!toks) return calcAviso(calcTx('Não deu para colar: copie só um número ou uma conta (ex.: 1.234,56 ou 12,5 × 4).'));
  // um número só (com ou sem sinal)?
  let um = null;
  if(toks.length === 1 && toks[0].k === 'n') um = Number(toks[0].s);
  else if(toks.length === 2 && toks[0].k === 'op' && (toks[0].s === '-' || toks[0].s === '+') && toks[1].k === 'n') um = (toks[0].s === '-' ? -1 : 1) * Number(toks[1].s);
  const conta = calcExprTxt(toks) + ')'.repeat(calcFalta(toks));
  if(CALC.rpn){
    let v = um;
    if(v === null){ try{ v = calcAvalia(toks, CALC.ang); }catch(e){ CALC.erro = calcMsg(e); return calcVisor(); } calcHist(conta, v); }
    CALC.erro = ''; rPoe(v);
  } else if(um !== null) aValor(um);
  else {
    aNova();
    if(calcUlt() && calcUlt().k === 'n') CALC.toks.pop(); else aJunta();     // como o MR: entra no lugar do número que estava sendo digitado
    if(!CALC.toks.length) CALC.toks.push(...toks);
    else {                                                                    // no meio de uma conta: entra entre parênteses
      const t = toks.slice(); while(t.length && ['op', '(', 'fn'].includes(t[t.length - 1].k)) t.pop();
      let f = calcFalta(t); while(f-- > 0) t.push({ k:')', s:')' });
      CALC.toks.push({ k:'(', s:'(' }, ...t, { k:')', s:')' });
    }
  }
  calcVisor();
  const mostra = um !== null ? calcFmt(um) : conta;
  calcAviso(calcTx('Colado: {0}', mostra.length > 60 ? mostra.slice(0, 59) + '…' : mostra));
}
async function calcColaBt(){   // o botão Colar: lê a área de transferência (o navegador pode pedir licença na primeira vez)
  const el = calcQ('#calc'), w = (el && el.ownerDocument.defaultView) || window;
  let t = null;
  try{ t = await w.navigator.clipboard.readText(); }catch(e){ t = null; }
  if(el) el.focus({ preventScroll: true });
  if(t === null) return calcAviso(calcTx('O navegador não deixou ler o que foi copiado. Use Ctrl+V com a calculadora na frente.'));
  calcCola(t);
}
// ---- exportar a sequência de contas ----
const calcP2 = n => String(n).padStart(2, '0');
const calcData = t => { const d = new Date(t); return `${calcP2(d.getDate())}/${calcP2(d.getMonth() + 1)}/${d.getFullYear()} ${calcP2(d.getHours())}:${calcP2(d.getMinutes())}`; };
const calcSeq = () => CALC.hist.slice().reverse();   // na ordem em que as contas foram feitas (o histórico mostra a última em cima)
function calcSeqTxt(){
  return [calcTx('Calculadora — sequência de contas ({0})', calcData(Date.now())), ...calcSeq().map((x, i) => `${i + 1}) ${x.e} = ${calcFmt(x.v)}`)].join('\r\n');
}
async function calcCopiaSeq(){
  const n = CALC.hist.length; if(!n) return;
  await calcEscreve(calcSeqTxt());
  calcAviso(n === 1 ? calcTx('1 conta copiada.') : calcTx('{0} contas copiadas.', n)); const el = calcQ('#calc'); if(el) el.focus({ preventScroll: true });
}
function calcCrc(b){
  if(!calcCrc.t){ calcCrc.t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; calcCrc.t[n] = c >>> 0; } }
  let crc = -1; for(let i = 0; i < b.length; i++) crc = calcCrc.t[(crc ^ b[i]) & 255] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}
function calcZip(arqs){   // zip sem compressão (o .xlsx é um zip): [{ n: nome, t: texto }] → bytes
  const te = new TextEncoder(), partes = [], dir = []; let pos = 0;
  const u16 = v => [v & 255, v >>> 8 & 255], u32 = v => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255];
  for(const a of arqs){
    const nome = te.encode(a.n), dados = te.encode(a.t), crc = calcCrc(dados), tam = dados.length;
    const meio = [...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(tam), ...u32(tam), ...u16(nome.length), ...u16(0)];
    partes.push(new Uint8Array([...u32(0x04034b50), ...u16(20), ...meio]), nome, dados);
    dir.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...meio, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos)]), nome);
    pos += 30 + nome.length + tam;
  }
  const tamDir = dir.reduce((s, p) => s + p.length, 0);
  partes.push(...dir, new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(arqs.length), ...u16(arqs.length), ...u32(tamDir), ...u32(pos), ...u16(0)]));
  let n = 0; for(const p of partes) n += p.length;
  const tudo = new Uint8Array(n); let o = 0; for(const p of partes){ tudo.set(p, o); o += p.length; }
  return tudo;
}
function calcXlsx(){   // a planilha das contas: nº · data · conta · resultado (o resultado vai como número)
  const x = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  const lin = [];
  const txt = (col, r, v, s = 0) => `<c r="${col}${r}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const num = (col, r, v, s = 0) => `<c r="${col}${r}" s="${s}"><v>${v}</v></c>`;
  const linha = (r, cels) => lin.push(`<row r="${r}">${cels.join('')}</row>`);
  linha(1, [txt('A', 1, calcTx('Calculadora — sequência de contas'), 1)]);
  linha(2, [txt('A', 2, calcTx('Exportada em {0}', calcData(Date.now())))]);
  linha(4, [txt('A', 4, calcTx('Nº'), 2), txt('B', 4, calcTx('Data'), 2), txt('C', 4, calcTx('Conta'), 2), txt('D', 4, calcTx('Resultado'), 2)]);
  calcSeq().forEach((h, i) => { const r = 5 + i, ok = typeof h.v === 'number' && isFinite(h.v);
    linha(r, [num('A', r, i + 1), h.t ? txt('B', r, calcData(h.t)) : '', txt('C', r, h.e), ok ? num('D', r, Number(h.v.toPrecision(13)), 3) : '']); });
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', PK = 'http://schemas.openxmlformats.org/package/2006/', OD = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return calcZip([
    { n: '[Content_Types].xml', t: `${X}<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { n: '_rels/.rels', t: `${X}<Relationships xmlns="${PK}relationships"><Relationship Id="rId1" Type="${OD}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { n: 'xl/workbook.xml', t: `${X}<workbook xmlns="${NS}" xmlns:r="${OD}"><sheets><sheet name="${x(calcTx('Contas').replace(/[\\/?*:\[\]]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { n: 'xl/_rels/workbook.xml.rels', t: `${X}<Relationships xmlns="${PK}relationships"><Relationship Id="rId1" Type="${OD}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${OD}/styles" Target="styles.xml"/></Relationships>` },
    { n: 'xl/worksheets/sheet1.xml', t: `${X}<worksheet xmlns="${NS}"><cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="17" customWidth="1"/><col min="3" max="3" width="48" customWidth="1"/><col min="4" max="4" width="20" customWidth="1"/></cols><sheetData>${lin.join('')}</sheetData></worksheet>` },
    { n: 'xl/styles.xml', t: `${X}<styleSheet xmlns="${NS}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FFD71A1F"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2B2B2B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
  ]);
}
function calcExporta(){
  if(!CALC.hist.length) return;
  const d = new Date(), nome = calcTx('Contas_{0}.xlsx', `${d.getFullYear()}-${calcP2(d.getMonth() + 1)}-${calcP2(d.getDate())}_${calcP2(d.getHours())}${calcP2(d.getMinutes())}`);
  const url = URL.createObjectURL(new Blob([calcXlsx()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = nome; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();   // pela página principal (a janela própria é só a vitrine)
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  calcAviso(calcTx('Planilha baixada: {0}', nome));
}
"""
troca('funções novas',
"// teclado, arrastar e o último campo usado — liga uma vez só",
NOVO + "// teclado, arrastar e o último campo usado — liga uma vez só")

# 7) Ctrl+V: o que foi copiado entra na calculadora
troca('Ctrl+V',
"  let arr = null;\n  el.addEventListener('pointerdown'",
"  (CALC.solo ? document : el).addEventListener('paste', ev => {   // Ctrl+V com a calculadora em foco\n"
"    if(ev.target && ev.target.closest && ev.target.closest('input,textarea,[contenteditable]')) return;\n"
"    const t = ev.clipboardData ? ev.clipboardData.getData('text') : ''; ev.preventDefault(); ev.stopPropagation(); calcCola(t); });\n"
"  let arr = null;\n  el.addEventListener('pointerdown'")

if __name__ == '__main__':
    arqs = sys.argv[1:]
    if not arqs: sys.exit(__doc__ or 'uso: python3 calc_colar_exportar.py ARQUIVO [ARQUIVO...]')
    txt = {a: open(a, encoding='utf8', newline='').read() for a in arqs}
    if any('function calcCola(' in t for t in txt.values()): sys.exit('já aplicado: nada foi gravado')
    for nome, antigo, novo in TROCAS:
        onde = [a for a in arqs if antigo in txt[a]]
        n = sum(txt[a].count(antigo) for a in arqs)
        if n != 1: sys.exit(f'"{nome}": o trecho antigo aparece {n} vez(es) nos arquivos dados (tem de ser 1); nada foi gravado')
        txt[onde[0]] = txt[onde[0]].replace(antigo, novo)
    for a in arqs: open(a, 'w', encoding='utf8', newline='').write(txt[a])
    print('ok:', len(TROCAS), 'trocas em', ', '.join(arqs))
