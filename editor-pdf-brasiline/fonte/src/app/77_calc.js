/**
 * Calculadora (a mesma do ERP Equiper: básica/científica, algébrica ou RPN, histórico, memória, janela própria).
 * CÓPIA de https://projetosequiper.github.io/ERP---EQUIPER/calculadora/ (no ERP: tela/mod/04_calculadora.js),
 * gerada pelo calc2editor.py: o estilo vira <style id="calcCss">, tudo fica dentro de uma função (não mistura nomes com o editor)
 * e o aviso usa o toast do editor. Mudou a do ERP? Gere de novo. O histórico fica separado do ERP (outro endereço).
 */
(function () {
const CALC_STYLE = '\n#calc.hidden,#calc .hidden{display:none!important}\n#calc .ico,#btnCalc .ico{display:block;flex:none}\n/* calculadora (ao lado do sino) */\n#btnCalc.on{background:rgba(232,16,26,.25)}\n#calc{position:fixed;z-index:900;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;font-size:14px;color:#fff;-webkit-font-smoothing:antialiased;top:calc(var(--topoH) + 8px);right:16px;width:318px;background:linear-gradient(180deg,#1d1d20,#121214);color:#fff;border-radius:18px;box-shadow:0 26px 60px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.07);padding:10px;user-select:none;-webkit-user-select:none;touch-action:manipulation;outline:none}\n#calc.cient{width:646px}#calc button{-webkit-tap-highlight-color:transparent}#calc.arrastando{opacity:.93}\n.calc-cab{display:flex;align-items:center;gap:6px;padding:0 0 8px;cursor:grab}#calc.arrastando .calc-cab{cursor:grabbing}\n.calc-seg{display:flex;background:#0d0d0f;border-radius:10px;padding:3px;gap:2px;border:1px solid #2a2a2f}\n.calc-seg button,.calc-rpn{border:0;background:none;color:#b9b9c0;font:600 12px/1 inherit;padding:7px 10px;border-radius:8px;cursor:pointer}\n.calc-seg button.on{background:#3a3a40;color:#fff}\n.calc-rpn{border:1px solid #3a3a40;background:#0d0d0f;letter-spacing:.06em}.calc-rpn.on{background:#e8101a;border-color:#e8101a;color:#fff}\n.calc-bt{border:0;background:none;color:#c9c9ce;width:30px;height:30px;border-radius:8px;cursor:pointer;font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;padding:0}\n.calc-bt:hover{background:#2a2a2f;color:#fff}.calc-bt .ico{width:18px;height:18px}#calcHistBt{margin-left:auto}\n.calc-visor{background:#09090a;border:1px solid #26262b;border-radius:14px;padding:7px 14px 10px;min-height:104px;display:flex;flex-direction:column;justify-content:flex-end;text-align:right;overflow:hidden}\n.calc-ind{display:flex;gap:7px;min-height:13px;font-size:10px;font-weight:700;letter-spacing:.07em;color:#ff4d4d}\n.calc-expr{color:#8d8d95;font-size:14px;min-height:19px;word-break:break-all;line-height:1.35}.calc-fant{color:#45454c}\n.calc-res{font-size:34px;font-weight:300;line-height:1.15;word-break:break-all;font-variant-numeric:tabular-nums;color:#fff}\n.calc-res.apag{color:#6f6f77}.calc-res.err{color:#ff5a5a;font-size:16px;font-weight:500;padding:8px 0}\n.calc-pl{display:flex;justify-content:space-between;gap:10px;color:#8a8a92;font-size:13px;line-height:1.55;font-variant-numeric:tabular-nums}.calc-pl b{font-weight:400}\n.calc-pl span,.calc-xl{color:#55555c;font-size:11px;font-weight:700}.calc-xl{float:left;margin-top:15px}\n.calc-hist{background:#09090a;border:1px solid #26262b;border-radius:12px;margin-top:8px;max-height:170px;overflow:auto;padding:4px}\n.calc-h{display:flex;flex-direction:column;align-items:flex-end;padding:6px 8px;border-radius:8px;cursor:pointer}.calc-h:hover{background:#1d1d21}\n.calc-h span{color:#8d8d95;font-size:12px;word-break:break-all;text-align:right}.calc-h b{font-weight:500;font-size:15px}\n.calc-hl{display:block;margin:4px auto 2px;border:0;background:none;color:#ff6b6b;font-size:12px;cursor:pointer}.calc-hv{color:#77777f;font-size:12px;text-align:center;padding:10px}\n.calc-hb{display:flex;flex-wrap:wrap;gap:4px;position:sticky;top:-4px;z-index:1;background:#09090a;padding:2px 0 5px;margin-bottom:2px;border-bottom:1px solid #1d1d21}\n.calc-hb button{flex:1 1 auto;display:block;margin:0;border:0;background:#1a1a1d;color:#d5d5da;font-size:11px;font-weight:600;padding:6px 5px;border-radius:7px;cursor:pointer;white-space:nowrap}\n.calc-hb button:hover{background:#2a2a2f;color:#fff}.calc-hb button.calc-hl{color:#ff6b6b}\n#calc .calc-acoes button{flex:1 1 auto;white-space:nowrap}\n.calc-acoes{display:flex;gap:6px;margin:8px 0}\n.calc-acoes button{flex:1;border:1px solid #2e2e34;background:#1a1a1d;color:#e9e9ec;border-radius:10px;padding:7px 8px;font-size:12px;font-weight:600;cursor:pointer}\n.calc-acoes button:hover:not(:disabled){border-color:#e8101a}.calc-acoes button:disabled{opacity:.38;cursor:default}\n.calc-corpo{display:flex;gap:10px;align-items:stretch}\n.calc-base{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;width:298px;flex:0 0 298px}\n.calc-cient{display:grid;grid-template-columns:repeat(5,1fr);grid-template-rows:repeat(5,1fr);gap:6px;flex:1}\n.calc-k{border:0;border-radius:12px;min-height:46px;background:#2b2b30;color:#fff;font:400 19px/1 inherit;cursor:pointer;transition:filter .08s,transform .08s;padding:0}\n@media (hover:hover){.calc-k:hover{filter:brightness(1.18)}}.calc-k:active,.calc-k.apertada{filter:brightness(1.5);transform:scale(.96)}\n.calc-k.m{min-height:30px;background:transparent;color:#a9a9b0;font-size:12px;font-weight:600;border:1px solid #2a2a2f}\n.calc-k.f{background:#3b3b42;font-size:15px;font-weight:500}.calc-k.o{background:#3b3b42;color:#ff4d4d;font-size:24px}\n.calc-k.ig{background:#e8101a;font-size:22px;font-weight:600}.calc-base.r .calc-k.ig{font-size:14px;letter-spacing:.06em}\n.calc-cient .calc-k{background:#222226;font-size:14px;min-height:0;color:#e4e4e8}.calc-cient .calc-k.a{color:#ff4d4d;font-weight:700;font-size:12px;letter-spacing:.05em}\n@media (max-width:700px){\n  #calc,#calc.cient{left:0!important;right:0!important;top:auto!important;bottom:0;width:auto;border-radius:20px 20px 0 0;max-height:92vh;overflow:auto;padding:10px 10px calc(10px + env(safe-area-inset-bottom))}\n  .calc-cab{cursor:default}.calc-corpo{flex-direction:column;gap:6px}.calc-base{width:auto;flex:none}\n  .calc-cient{grid-template-rows:none}.calc-cient .calc-k{min-height:32px;font-size:13px}.calc-k{min-height:50px}.calc-visor{min-height:92px}\n  #calc.cient .calc-base .calc-k:not(.m){min-height:42px}#calc.cient .calc-acoes{margin:6px 0}\n}\n/* (10/12, Marcelo: "um 3d nela para ela soltar da tela") corpo em relevo, visor fundo (LCD) e teclas que afundam ao apertar */\n#calc{background:linear-gradient(160deg,#36363c 0%,#1c1c1f 42%,#0f0f11 100%);border:1px solid #000;box-shadow:inset 1px 1px 0 rgba(255,255,255,.13),inset -2px -3px 0 rgba(0,0,0,.65),0 30px 60px rgba(0,0,0,.55),0 10px 18px rgba(0,0,0,.4)}\n#calc .calc-visor{background:linear-gradient(180deg,#05150c,#0c2c19);border-color:#000;box-shadow:inset 0 5px 12px rgba(0,0,0,.9),inset 0 -1px 0 rgba(255,255,255,.07)}\n#calc .calc-res,#calc .calc-pl b{color:#c8ffd9;text-shadow:0 0 7px rgba(140,255,180,.45)}\n#calc .calc-res.apag{color:#5f9a75;text-shadow:none}#calc .calc-res.err{color:#ff7a7a;text-shadow:none}\n#calc .calc-expr{color:#7fb894}#calc .calc-fant{color:#3d6b4e}#calc .calc-pl span,#calc .calc-xl{color:#4b7a5c}\n#calc .calc-k{background:linear-gradient(180deg,#48484f,#2b2b30);box-shadow:0 4px 0 #111114,0 6px 9px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.18);transform:translateY(-2px);transition:transform .06s,box-shadow .06s,filter .08s}\n#calc .calc-k.f,#calc .calc-k.o{background:linear-gradient(180deg,#55555d,#36363c)}\n#calc .calc-k.o{color:#ff5c5c}\n#calc .calc-k.ig{background:linear-gradient(180deg,#ff3d43,#c0080f);box-shadow:0 4px 0 #6d0005,0 6px 9px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.35)}\n#calc .calc-k.m{background:linear-gradient(180deg,#2a2a2f,#1b1b1e);border-color:#000;box-shadow:0 3px 0 #0a0a0b,inset 0 1px 0 rgba(255,255,255,.1)}\n#calc .calc-cient .calc-k{background:linear-gradient(180deg,#36363c,#222226)}\n#calc .calc-k:active,#calc .calc-k.apertada{transform:translateY(2px);filter:brightness(1.12);box-shadow:0 1px 0 #111114,inset 0 2px 5px rgba(0,0,0,.6)}\n#calc .calc-k.ig:active,#calc .calc-k.ig.apertada{box-shadow:0 1px 0 #6d0005,inset 0 2px 5px rgba(0,0,0,.45)}\n#calc .calc-base,#calc .calc-cient{row-gap:9px}\n/* avulsa */\n#calc.solo.fora{margin:0 auto;max-width:318px}#calc.solo.fora.cient{max-width:646px}\n/* celular (tela de toque): a calculadora ocupa a tela toda e as teclas crescem até o fim */\n#calc.solo:not(.fora),#calc.solo.cient:not(.fora){position:fixed!important;inset:0!important;top:0!important;bottom:0!important;width:auto!important;max-height:none!important;border-radius:0!important;box-shadow:none!important;\n  display:flex;flex-direction:column;overflow:auto;padding:calc(8px + env(safe-area-inset-top)) calc(10px + env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) calc(10px + env(safe-area-inset-left))!important}\n#calc.solo:not(.fora) .calc-cab{cursor:default}\n#calc.solo:not(.fora) .calc-corpo{flex:1 1 auto;min-height:0;flex-direction:column;gap:6px}\n#calc.solo:not(.fora) .calc-base{flex:1 1 auto;width:auto;grid-template-rows:auto;grid-auto-rows:minmax(44px,1fr)}\n#calc.solo:not(.fora) .calc-cient{flex:none;grid-template-rows:none}\n#calc.solo:not(.fora) .calc-k{min-height:0;font-size:22px}#calc.solo:not(.fora) .calc-k.m{min-height:30px;font-size:12px}\n#calc.solo:not(.fora) .calc-k.f{font-size:17px}#calc.solo:not(.fora) .calc-k.o{font-size:26px}\n#calc.solo:not(.fora) .calc-cient .calc-k{min-height:34px;font-size:13px}#calc.solo:not(.fora) .calc-cient .calc-k.a{font-size:12px}\n#calc.solo:not(.fora) .calc-visor{min-height:110px;display:flex;flex-direction:column;justify-content:flex-end}\n#calc.solo:not(.fora) .calc-res{font-size:42px}\n#calc.solo:not(.fora) .calc-hist{max-height:30vh}\n/* instalada no computador (janela): a científica fica ao lado da básica, as duas crescendo com a janela */\n#calc.solo.janela.cient .calc-corpo{flex-direction:row;gap:10px}\n#calc.solo.janela.cient .calc-cient{flex:1 1 0;grid-template-rows:repeat(5,1fr)}\n#calc.solo.janela.cient .calc-base{flex:1.25 1 0}\n#calc.solo.janela .calc-hist{max-height:24vh}\n\n#calc *,#calc *::before,#calc *::after{box-sizing:border-box}\n#btnCalc .ico{width:20px;height:20px}\n:root{--topoH:52px}\n';
const calcTraduz = (s, ...a) => T(s, ...a);   // idiomas: os textos que a calculadora escreve fora da tela (o que copia e a planilha que exporta)
{ const st = document.createElement("style"); st.id = "calcCss"; st.textContent = CALC_STYLE; document.head.appendChild(st); }
{ const d = document.createElement("div"); d.id = "calc"; d.className = "hidden"; d.tabIndex = -1; d.setAttribute("role", "application"); d.setAttribute("aria-label", "Calculadora"); document.body.appendChild(d); }

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const IC = {calc: '<rect x="5" y="2.8" width="14" height="18.4" rx="2.6"/><path d="M8.3 6.5h7.4v3.2H8.3z"/><path stroke-width="2.5" d="M8.7 13.2h.01M12 13.2h.01M15.3 13.2h.01M8.7 17h.01M12 17h.01M15.3 17h.01"/>', relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'};
function ico(k, cls = ''){ return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || IC.orc}</svg>`; }
/* =================== Calculadora (botão ao lado do sino) ===================
   Básica ou científica · algébrica (respeita a ordem das contas e os parênteses) ou RPN (pilha X Y Z T, como a HP 12C).
   Fica aberta enquanto se navega no ERP. Com ela em foco, funciona pelo teclado.
   "Inserir no campo" põe o resultado no último campo do ERP em que você clicou.
   (10/12) Este arquivo também é a calculadora avulsa, para instalar (calculadora/index.html): o tela/montar.py a monta junto com o ERP
   a partir daqui e de tela/calculadora.html. Mudou este arquivo? Publique também a calculadora/index.html. */
const CALC = { aberta:false, modo:'basica', rpn:false, ang:'deg', mem:0, hist:[], verHist:false, alvo:null, pos:null,
  toks:[], fim:false, res:null, prev:null, erro:'', exprFeita:'',             // algébrica
  X:0, Y:0, Z:0, T:0, ent:null, lift:true, lastX:0 };                          // RPN
const CALC_OP = { '+':'+', '-':'−', '*':'×', '/':'÷', '^':'^' };
const CALC_FN = { sin:'sin', cos:'cos', tan:'tan', asin:'sin⁻¹', acos:'cos⁻¹', atan:'tan⁻¹', ln:'ln', log:'log', sqrt:'√', cbrt:'∛', abs:'abs',
  x2:'x²', x3:'x³', inv:'1/x', fat:'n!', ex:'e^', '10x':'10^' };
const CALC_POS = { '²':'²', '³':'³', inv:'⁻¹', '!':'!', '%':'%' };
const CALC_ERRO = { div0:'Não dá para dividir por zero', dominio:'Fora do domínio da função', fat:'Fatorial só de inteiro de 0 a 170',
  grande:'Número grande demais', incompleta:'Conta incompleta', vazio:'Conta incompleta' };
const calcNF = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 10 });

/* ---------- números ---------- */
function calcFmt(v){
  if(typeof v !== 'number' || !isFinite(v)) return 'Erro';
  if(v === 0) return '0';
  const a = Math.abs(v);
  if(a >= 1e15 || a < 1e-9){ let [m, e] = v.toExponential(10).split('e'); m = m.replace(/\.?0+$/, ''); return m.replace('.', ',').replace('-', '−') + 'E' + Number(e); }
  return calcNF.format(Number(v.toPrecision(13))).replace('-', '−');
}
function calcPlano(v){   // para copiar e para pôr num campo: sem separador de milhar, vírgula decimal
  if(typeof v !== 'number' || !isFinite(v)) return '';
  const n = Number(v.toPrecision(13)), a = Math.abs(n);
  const s = a === 0 || (a >= 1e-6 && a < 1e21) ? String(n) : a < 1e-6 ? n.toFixed(20).replace(/0+$/, '') : n.toExponential();
  return s.replace('.', ',');
}
function calcFmtDig(s){   // número sendo digitado: "1234.50" → "1.234,50" (mantém a vírgula e os zeros do fim)
  const neg = s.startsWith('-'); if(neg) s = s.slice(1);
  let [i, d] = s.split('.'); i = (i || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '−' : '') + i + (d !== undefined ? ',' + d : '');
}
function calcFat(n){
  const r = Math.round(n); if(n < 0 || Math.abs(n - r) > 1e-9) throw new Error('fat'); if(r > 170) throw new Error('fat');
  let f = 1; for(let k = 2; k <= r; k++) f *= k; return f;
}
// funções de uma variável (as duas formas usam)
function calcFuncao(f, x, ang){
  const deg = ang === 'deg', rad = v => deg ? v * Math.PI / 180 : v, grau = v => deg ? v * 180 / Math.PI : v, zera = v => Math.abs(v) < 1e-12 ? 0 : v;
  let v;
  switch(f){
    case 'sin': v = deg && x % 180 === 0 ? 0 : deg && (x - 90) % 360 === 0 ? 1 : deg && (x + 90) % 360 === 0 ? -1 : zera(Math.sin(rad(x))); break;
    case 'cos': v = deg && (x - 90) % 180 === 0 ? 0 : deg && x % 360 === 0 ? 1 : deg && (x - 180) % 360 === 0 ? -1 : zera(Math.cos(rad(x))); break;
    case 'tan': if(deg && (x - 90) % 180 === 0) throw new Error('dominio'); v = deg && x % 180 === 0 ? 0 : zera(Math.tan(rad(x))); break;
    case 'asin': if(x < -1 || x > 1) throw new Error('dominio'); v = grau(Math.asin(x)); break;
    case 'acos': if(x < -1 || x > 1) throw new Error('dominio'); v = grau(Math.acos(x)); break;
    case 'atan': v = grau(Math.atan(x)); break;
    case 'ln': if(x <= 0) throw new Error('dominio'); v = Math.log(x); break;
    case 'log': if(x <= 0) throw new Error('dominio'); v = Math.log10(x); break;
    case 'sqrt': if(x < 0) throw new Error('dominio'); v = Math.sqrt(x); break;
    case 'cbrt': v = Math.cbrt(x); break;
    case 'abs': v = Math.abs(x); break;
    case 'x2': v = x * x; break;
    case 'x3': v = x * x * x; break;
    case 'inv': if(x === 0) throw new Error('div0'); v = 1 / x; break;
    case 'fat': v = calcFat(x); break;
    case 'ex': v = Math.exp(x); break;
    case '10x': v = Math.pow(10, x); break;
    default: throw new Error('incompleta');
  }
  if(isNaN(v)) throw new Error('dominio'); if(!isFinite(v)) throw new Error('grande');
  return v;
}
const calcMsg = e => CALC_ERRO[e && e.message] || 'Conta inválida';

/* ---------- forma algébrica: avalia a lista de pedaços ---------- */
function calcAvalia(toks0, ang){
  const toks = toks0.slice();
  while(toks.length){ const u = toks[toks.length - 1]; if(u.k === 'op' || u.k === '(' || u.k === 'fn') toks.pop(); else break; }   // tira o que ficou pendurado no fim
  if(!toks.length) throw new Error('vazio');
  let abertos = toks.filter(t => t.k === '(').length - toks.filter(t => t.k === ')').length;
  while(abertos-- > 0) toks.push({ k:')', s:')' });                                                                                   // fecha os parênteses que faltam
  let i = 0; const ve = () => toks[i], anda = () => toks[i++];
  const ehOp = (...l) => ve() && ve().k === 'op' && l.includes(ve().s);
  function soma(){ let a = mult();
    while(ehOp('+', '-')){ const op = anda().s, b = mult(), bv = b.pct != null ? a.v * b.pct / 100 : b.v; a = { v: op === '+' ? a.v + bv : a.v - bv }; }   // 50 + 10% = 55
    return a; }
  function mult(){ let a = unario();
    while(ehOp('*', '/')){ const op = anda().s, b = unario(); if(op === '/' && b.v === 0) throw new Error('div0'); a = { v: op === '*' ? a.v * b.v : a.v / b.v }; }
    return a; }
  function unario(){ if(ehOp('-', '+')){ const op = anda().s, a = unario(); return op === '-' ? { v: -a.v, pct: a.pct != null ? -a.pct : undefined } : a; } return pot(); }
  function pot(){ const a = pos(); if(ehOp('^')){ anda(); const b = unario(), v = Math.pow(a.v, b.v); if(isNaN(v)) throw new Error('dominio'); return { v }; } return a; }
  function pos(){ let a = prim();
    while(ve() && ve().k === 'p'){ const p = anda().s;
      a = p === '%' ? { v: a.v / 100, pct: a.v } : { v: calcFuncao({ '²':'x2', '³':'x3', inv:'inv', '!':'fat' }[p], a.v, ang) }; }
    return a; }
  function prim(){ const t = anda(); if(!t) throw new Error('incompleta');
    if(t.k === 'n') return { v: Number(t.s) || 0 };
    if(t.k === 'c') return { v: t.s === 'π' ? Math.PI : Math.E };
    if(t.k === '('){ const a = soma(); if(!ve() || ve().k !== ')') throw new Error('incompleta'); anda(); return { v: a.v }; }
    if(t.k === 'fn'){ if(!ve() || ve().k !== '(') throw new Error('incompleta'); anda(); const a = soma(); if(!ve() || ve().k !== ')') throw new Error('incompleta'); anda(); return { v: calcFuncao(t.s, a.v, ang) }; }
    throw new Error('incompleta'); }
  const r = soma(); if(i < toks.length) throw new Error('incompleta');
  if(isNaN(r.v)) throw new Error('dominio'); if(!isFinite(r.v)) throw new Error('grande');
  return r.v;
}
function calcExprTxt(toks){
  let s = '';
  toks.forEach((t, i) => { const a = toks[i - 1];
    if(t.k === 'n'){ const txt = t.r ? calcFmt(Number(t.s)) : calcFmtDig(t.s); s += t.s.startsWith('-') && a && a.k === 'op' ? '(' + txt + ')' : txt; }
    else if(t.k === 'op'){ const un = !a || a.k === 'op' || a.k === '('; s += t.s === '^' ? '^' : un ? (t.s === '-' ? '−' : '') : ' ' + CALC_OP[t.s] + ' '; }
    else if(t.k === 'fn') s += CALC_FN[t.s]; else if(t.k === 'c') s += t.s; else if(t.k === 'p') s += CALC_POS[t.s]; else s += t.s; });
  return s;
}
const calcFalta = toks => Math.max(0, toks.filter(t => t.k === '(').length - toks.filter(t => t.k === ')').length);
const calcExprHtml = toks => esc(calcExprTxt(toks)) + (calcFalta(toks) ? `<span class="calc-fant">${')'.repeat(calcFalta(toks))}</span>` : '');

/* ---------- forma algébrica: teclas ---------- */
const calcUlt = () => CALC.toks[CALC.toks.length - 1];
const calcOperando = t => !!t && (t.k === 'n' || t.k === 'c' || t.k === 'p' || t.k === ')');
function aNova(){ if(CALC.fim){ CALC.toks = []; CALC.fim = false; } CALC.erro = ''; }
function aSegue(){ if(CALC.fim){ CALC.toks = [{ k:'n', s:String(CALC.res), r:true }]; CALC.fim = false; } CALC.erro = ''; }
function aJunta(){ if(calcOperando(calcUlt())) CALC.toks.push({ k:'op', s:'*' }); }    // 2π, 3(…): multiplica
function aDigito(d){ aNova(); const u = calcUlt();
  if(u && u.k === 'n' && !u.r){ if(u.s.replace(/\D/g, '').length >= 15) return; u.s = u.s === '0' ? d : u.s === '-0' ? '-' + d : u.s + d; return; }
  aJunta(); CALC.toks.push({ k:'n', s:d }); }
function aVirgula(){ aNova(); const u = calcUlt();
  if(u && u.k === 'n' && !u.r){ if(!u.s.includes('.')) u.s += '.'; return; }
  aJunta(); CALC.toks.push({ k:'n', s:'0.' }); }
function aLimpaPonto(){ const u = calcUlt(); if(u && u.k === 'n' && u.s.endsWith('.')) u.s = u.s.slice(0, -1) || '0'; }
function aOperador(op){ aSegue(); let u = calcUlt();
  if(!u || u.k === '('){ if(op === '-') CALC.toks.push({ k:'op', s:'-' }); else if(!u){ CALC.toks.push({ k:'n', s:'0' }, { k:'op', s:op }); } return; }
  if(u.k === 'op'){
    if(op === '-' && u.s !== '-' && u.s !== '+') { CALC.toks.push({ k:'op', s:'-' }); return; }          // 2 × −3
    while(u && u.k === 'op'){ CALC.toks.pop(); u = calcUlt(); }                                           // troca o operador
    if(!u || u.k === '('){ if(op === '-') CALC.toks.push({ k:'op', s:'-' }); return; }
  }
  aLimpaPonto(); CALC.toks.push({ k:'op', s:op }); }
function aAbre(){ aNova(); aJunta(); CALC.toks.push({ k:'(', s:'(' }); }
function aFecha(){ if(CALC.fim) return; CALC.erro = '';
  const abertos = CALC.toks.filter(t => t.k === '(').length - CALC.toks.filter(t => t.k === ')').length;
  if(abertos > 0 && calcOperando(calcUlt())){ aLimpaPonto(); CALC.toks.push({ k:')', s:')' }); } }
function aInicioOperando(){   // onde começa o último número / grupo: 8 → "8"; (1+2) → "(1+2)"; sin(30)² → "sin(30)²"
  let i = CALC.toks.length - 1;
  while(i >= 0 && CALC.toks[i].k === 'p') i--;
  if(i < 0) return -1;
  const t = CALC.toks[i];
  if(t.k === 'n' || t.k === 'c') return i;
  if(t.k === ')'){ let n = 0; for(; i >= 0; i--){ if(CALC.toks[i].k === ')') n++; else if(CALC.toks[i].k === '(' && --n === 0) break; }
    return i > 0 && CALC.toks[i - 1].k === 'fn' ? i - 1 : i; }
  return -1;
}
function aEnvolve(pre){   // sin(, √(, e^( …: depois de um número ou resultado, aplica nele (8 √ = √(8)); sem número antes, espera o número (√ 8)
  CALC.erro = '';
  if(CALC.fim){ CALC.toks = [...pre, { k:'n', s:String(CALC.res), r:true }, { k:')', s:')' }]; CALC.fim = false; return; }
  const i = calcOperando(calcUlt()) ? aInicioOperando() : -1;
  if(i >= 0){ aLimpaPonto(); CALC.toks.splice(i, 0, ...pre); CALC.toks.push({ k:')', s:')' }); return; }
  CALC.toks.push(...pre); }
function aPos(p){ aSegue(); if(!calcOperando(calcUlt())) return; aLimpaPonto(); CALC.toks.push({ k:'p', s:p }); }
function aConst(c){ aNova(); aJunta(); CALC.toks.push({ k:'c', s:c }); }
function aDepois(...l){ aSegue(); if(!calcOperando(calcUlt())) return; aLimpaPonto(); CALC.toks.push(...l); }   // ʸ√x e EXP precisam de um número antes
function aSinal(){
  if(CALC.fim){ CALC.res = -CALC.res; return; }
  CALC.erro = ''; const u = calcUlt();
  if(u && u.k === 'n'){ u.s = u.s.startsWith('-') ? u.s.slice(1) : '-' + u.s; return; }
  if(!u || u.k === 'op' || u.k === '(') CALC.toks.push({ k:'n', s:'-0' }); }
function aApaga(){
  if(CALC.fim || CALC.erro){ if(CALC.fim) aLimpa(); CALC.erro = ''; return; }
  const u = calcUlt(); if(!u) return;
  if(u.k === 'n' && !u.r){ u.s = u.s.slice(0, -1); if(u.s === '' || u.s === '-') CALC.toks.pop(); return; }
  CALC.toks.pop(); if(u.k === '(' && calcUlt() && calcUlt().k === 'fn') CALC.toks.pop(); }
function aLimpa(){ CALC.toks = []; CALC.fim = false; CALC.res = null; CALC.prev = null; CALC.erro = ''; CALC.exprFeita = ''; }
function aIgual(){
  if(CALC.fim || !CALC.toks.length) return true;
  try{ const v = calcAvalia(CALC.toks, CALC.ang);
       CALC.exprFeita = calcExprTxt(CALC.toks) + ')'.repeat(calcFalta(CALC.toks));
       CALC.res = v; CALC.fim = true; CALC.erro = ''; calcHist(CALC.exprFeita, v); return true; }
  catch(e){ CALC.erro = calcMsg(e); return false; } }
function aValor(v){ aNova(); const u = calcUlt(); if(u && u.k === 'n') CALC.toks.pop(); else aJunta(); CALC.toks.push({ k:'n', s:String(v), r:true }); }

/* ---------- RPN (como a HP 12C: X Y Z T) ---------- */
function rConclui(){ if(CALC.ent !== null){ CALC.X = Number(CALC.ent) || 0; CALC.ent = null; } }
function rSobe(){ CALC.T = CALC.Z; CALC.Z = CALC.Y; CALC.Y = CALC.X; }
function rDesce(){ CALC.Y = CALC.Z; CALC.Z = CALC.T; }
function rDigito(d){
  if(CALC.ent === null){ if(CALC.lift) rSobe(); CALC.ent = d === '.' ? '0.' : d; }
  else if(d === '.'){ if(!CALC.ent.includes('.')) CALC.ent += '.'; }
  else { if(CALC.ent.replace(/\D/g, '').length >= 15) return; CALC.ent = CALC.ent === '0' ? d : CALC.ent === '-0' ? '-' + d : CALC.ent + d; }
  CALC.X = Number(CALC.ent) || 0; }
function rPoe(v){ rConclui(); if(CALC.lift) rSobe(); CALC.X = v; CALC.lift = true; }       // π, e, MR, LSTx, histórico
function rBin(op){
  rConclui(); const y = CALC.Y, x = CALC.X; let v;
  if(op === '+') v = y + x; else if(op === '-') v = y - x; else if(op === '*') v = y * x;
  else if(op === '/'){ if(x === 0) throw new Error('div0'); v = y / x; }
  else if(op === '^') v = Math.pow(y, x);
  else if(op === 'yroot'){ if(x === 0) throw new Error('div0'); v = Math.pow(y, 1 / x); }
  else if(op === 'exp') v = y * Math.pow(10, x);
  if(isNaN(v)) throw new Error('dominio'); if(!isFinite(v)) throw new Error('grande');
  calcHist(`${calcFmt(y)} ${op === 'yroot' ? 'ʸ√' : op === 'exp' ? '× 10^' : CALC_OP[op]} ${calcFmt(x)}`, v);
  CALC.lastX = x; CALC.X = v; rDesce(); CALC.lift = true; }
function rUn(f){ rConclui(); const x = CALC.X, v = calcFuncao(f, x, CALC.ang); calcHist(`${CALC_FN[f]}(${calcFmt(x)})`, v); CALC.lastX = x; CALC.X = v; CALC.lift = true; }
function rPct(tipo){   // %, Δ% e %T da HP 12C: o Y continua na pilha
  rConclui(); const y = CALC.Y, x = CALC.X; let v, t;
  if(tipo === 'pct'){ v = y * x / 100; t = `${calcFmt(x)}% de ${calcFmt(y)}`; }
  else { if(y === 0) throw new Error('div0'); v = tipo === 'dpct' ? (x - y) / y * 100 : x / y * 100; t = tipo === 'dpct' ? `Δ% de ${calcFmt(y)} para ${calcFmt(x)}` : `${calcFmt(x)} em ${calcFmt(y)} (%T)`; }
  calcHist(t, v); CALC.lastX = x; CALC.X = v; CALC.lift = true; }

/* ---------- uma tecla ---------- */
function calcValor(){
  if(CALC.rpn) return CALC.ent !== null ? (Number(CALC.ent) || 0) : CALC.X;
  if(CALC.fim) return CALC.res;
  try{ return calcAvalia(CALC.toks, CALC.ang); }catch(e){ return CALC.prev; }
}
function calcAperta(k){
  try{
    if(k === 'ang'){ CALC.ang = CALC.ang === 'deg' ? 'rad' : 'deg'; calcSalva(); return calcMonta(); }
    if(k === 'mc'){ CALC.mem = 0; calcSalva(); return calcVisor(); }
    if(k === 'mr'){ CALC.rpn ? rPoe(CALC.mem) : aValor(CALC.mem); return calcVisor(); }
    if(k === 'm+' || k === 'm-'){ if(!CALC.rpn && !aIgual()) return calcVisor(); if(CALC.rpn){ rConclui(); CALC.lift = true; }
      const v = calcValor(); if(typeof v === 'number' && isFinite(v)){ CALC.mem += k === 'm+' ? v : -v; calcSalva(); } return calcVisor(); }
    if(CALC.rpn){
      CALC.erro = '';
      if(/^\d$/.test(k)) rDigito(k); else if(k === ',') rDigito('.');
      else if(k === 'enter' || k === '=') { rConclui(); rSobe(); CALC.lift = false; }
      else if(['+','-','*','/','^','yroot','exp'].includes(k)) rBin(k);
      else if(['pct','%','dpct','tpct'].includes(k)) rPct(k === '%' ? 'pct' : k);
      else if(k === '±'){ if(CALC.ent !== null){ CALC.ent = CALC.ent.startsWith('-') ? CALC.ent.slice(1) : '-' + CALC.ent; CALC.X = Number(CALC.ent) || 0; } else CALC.X = -CALC.X; }
      else if(k === 'swap'){ rConclui(); [CALC.X, CALC.Y] = [CALC.Y, CALC.X]; CALC.lift = true; }
      else if(k === 'rdown'){ rConclui(); const x = CALC.X; CALC.X = CALC.Y; CALC.Y = CALC.Z; CALC.Z = CALC.T; CALC.T = x; CALC.lift = true; }
      else if(k === 'rup'){ rConclui(); const x = CALC.X; CALC.X = CALC.T; CALC.T = CALC.Z; CALC.Z = CALC.Y; CALC.Y = x; CALC.lift = true; }
      else if(k === '⌫'){ if(CALC.ent !== null){ CALC.ent = CALC.ent.slice(0, -1); if(CALC.ent === '' || CALC.ent === '-'){ CALC.ent = null; CALC.X = 0; CALC.lift = false; } else CALC.X = Number(CALC.ent) || 0; } else { CALC.X = 0; CALC.lift = false; } }
      else if(k === 'C'){ CALC.X = CALC.Y = CALC.Z = CALC.T = 0; CALC.ent = null; CALC.lift = false; }
      else if(k === 'pi') rPoe(Math.PI); else if(k === 'e') rPoe(Math.E); else if(k === 'lastx') rPoe(CALC.lastX);
      else if(CALC_FN[k]) rUn(k);
    } else {
      if(/^\d$/.test(k)) aDigito(k); else if(k === ',') aVirgula();
      else if(['+','-','*','/','^'].includes(k)) aOperador(k);
      else if(k === '=' || k === 'enter') aIgual();
      else if(k === '(') aAbre(); else if(k === ')') aFecha();
      else if(k === '%') aPos('%'); else if(k === 'x2') aPos('²'); else if(k === 'x3') aPos('³'); else if(k === 'inv') aPos('inv'); else if(k === 'fat') aPos('!');
      else if(k === '±') aSinal(); else if(k === '⌫') aApaga(); else if(k === 'C') aLimpa();
      else if(k === 'pi') aConst('π'); else if(k === 'e') aConst('e');
      else if(k === 'ex') aEnvolve([{ k:'c', s:'e' }, { k:'op', s:'^' }, { k:'(', s:'(' }]);
      else if(k === '10x') aEnvolve([{ k:'n', s:'10', r:true }, { k:'op', s:'^' }, { k:'(', s:'(' }]);
      else if(k === 'yroot') aDepois({ k:'op', s:'^' }, { k:'(', s:'(' }, { k:'n', s:'1', r:true }, { k:'op', s:'/' });
      else if(k === 'exp') aDepois({ k:'op', s:'*' }, { k:'n', s:'10', r:true }, { k:'op', s:'^' }, { k:'(', s:'(' });
      else if(['sin','cos','tan','asin','acos','atan','ln','log','sqrt','cbrt','abs'].includes(k)) aEnvolve([{ k:'fn', s:k }, { k:'(', s:'(' }]);
    }
  }catch(e){ CALC.erro = calcMsg(e); }
  calcVisor();
}

/* ---------- histórico, memória, guardar preferências ---------- */
function calcHist(expr, v){ CALC.hist.unshift({ e: expr, v, t: Date.now() }); CALC.hist = CALC.hist.slice(0, 200); calcSalva(); }   // t: quando a conta foi feita (para exportar)
function calcSalva(){ try{ localStorage.setItem('erp-calc', JSON.stringify({ modo: CALC.modo, rpn: CALC.rpn, ang: CALC.ang, mem: CALC.mem, hist: CALC.hist })); }catch(e){} }
function calcCarrega(){ try{ const o = JSON.parse(localStorage.getItem('erp-calc') || '{}'); ['modo','rpn','ang','mem','hist'].forEach(k => { if(o[k] !== undefined) CALC[k] = o[k]; }); }catch(e){} }

/* ---------- tela ---------- */
const CALC_BASE = [['mc','MC','m','Zera a memória'],['mr','MR','m','Traz o valor da memória'],['m+','M+','m','Soma o valor na memória'],['m-','M−','m','Tira o valor da memória'],
  ['C','C','f','Limpa tudo'],['⌫','⌫','f','Apaga o último'],['%','%','f','Porcentagem: 50 + 10% = 55 · 200 × 5% = 10'],['/','÷','o'],
  ['7','7'],['8','8'],['9','9'],['*','×','o'],['4','4'],['5','5'],['6','6'],['-','−','o'],['1','1'],['2','2'],['3','3'],['+','+','o'],
  ['±','±','f','Troca o sinal'],['0','0'],[',',','],['=','=','ig']];
const CALC_RPN = [['mc','MC','m','Zera a memória'],['mr','MR','m','Traz o valor da memória para X'],['m+','M+','m','Soma X na memória'],['m-','M−','m','Tira X da memória'],
  ['pct','%','f','Y × X ÷ 100 (o Y continua na pilha)'],['sqrt','√x','f','Raiz quadrada de X'],['inv','1/x','f','1 dividido por X'],['⌫','⌫','f','Apaga o último número (CLx)'],
  ['C','C','f','Limpa a pilha toda'],['swap','x↔y','f','Troca X e Y'],['rdown','R↓','f','Gira a pilha para baixo'],['/','÷','o'],
  ['7','7'],['8','8'],['9','9'],['*','×','o'],['4','4'],['5','5'],['6','6'],['-','−','o'],['1','1'],['2','2'],['3','3'],['+','+','o'],
  ['0','0'],[',',','],['±','CHS','f','Troca o sinal de X'],['enter','ENTER','ig','Põe X na pilha']];
const calcCient = () => [['ang', CALC.ang === 'deg' ? 'DEG' : 'RAD', 'a', 'Ângulos em graus (DEG) ou radianos (RAD)'],
  CALC.rpn ? ['rup','R↑','','Gira a pilha para cima'] : ['(','('], CALC.rpn ? ['lastx','LSTx','','Traz o X de antes da última conta'] : [')',')'], ['fat','n!'], ['abs','|x|'],
  ['sin','sin'],['cos','cos'],['tan','tan'],['pi','π'],['e','e'],
  ['asin','sin⁻¹'],['acos','cos⁻¹'],['atan','tan⁻¹'],['ln','ln'],['log','log'],
  // (11/12, Marcelo) em RPN, √x e 1/x ficam na básica, ao lado do %; aqui entram no lugar deles o Δ% e o %T (que saíram da básica)
  ['x2','x²'],['^','xʸ','',CALC.rpn ? 'Y elevado a X' : 'Elevado a'], CALC.rpn ? ['dpct','Δ%','','Diferença em % de Y para X'] : ['sqrt','√x'],
  ['yroot','ʸ√x','',CALC.rpn ? 'Raiz X de Y' : 'Raiz: 27 ʸ√x 3 = 3'], CALC.rpn ? ['tpct','%T','','Quanto X é de Y, em %'] : ['inv','1/x'],
  ['ex','eˣ'],['10x','10ˣ'],['exp','EXP','',CALC.rpn ? 'Y × 10^X' : '× 10 elevado a'],['x3','x³'],['cbrt','∛x']];
const calcTecla = ([k, r, c = '', t = '']) => `<button class="calc-k ${c}" data-k="${esc(k)}"${t ? ` title="${esc(t)}"` : ''}>${esc(r)}</button>`;

/* ---------- janela própria (10/12, Marcelo: "não consigo levá-la para outro monitor") ----------
   No computador, o botão do topo (ao lado do nome, em todas as telas, também em Projetos) abre a calculadora numa janela só dela:
   o Picture-in-Picture de documento (Chrome/Edge: fica por cima e vai para outra tela) ou, sem ele, uma janela comum do navegador.
   O próprio #calc é levado para lá (os botões e o teclado continuam ligados) e volta para a página quando a janela fecha.
   Bloqueada a janela, ou no celular, abre na página como antes. A janela é da página principal: fica aberta ao trocar de tela. */
const calcFora = () => !!(CALC.win && !CALC.win.closed);
const calcEl = () => calcFora() ? CALC.win.document.getElementById('calc') : document.getElementById('calc');
const calcQ = s => { const el = calcEl(); return !el ? null : s === '#calc' ? el : el.querySelector(s); };
function calcNaPagina(){ return innerWidth <= 700 || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches); }
const CALC_CSS_FORA = `html,body{margin:0;background:#121214;min-height:100%}
#calc.fora,#calc.fora.cient{position:static!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;width:auto!important;max-height:none!important;
  border-radius:0!important;box-shadow:none!important;overflow:visible!important;padding:10px!important;box-sizing:border-box}
#calc.fora .calc-cab{cursor:default}#calc.fora .calc-corpo{flex-direction:row;gap:10px}#calc.fora .calc-base{width:298px;flex:0 0 298px}
#calc.fora .calc-cient{grid-template-rows:repeat(5,1fr)}#calc.fora .calc-cient .calc-k{min-height:0;font-size:14px}#calc.fora .calc-k{min-height:46px}
#calc.fora .calc-base .calc-k.m{min-height:30px}#calc.fora .calc-visor{min-height:104px}
.calc-msg{margin:6px 0 0;padding:6px 10px;border-radius:10px;background:#1f3d27;color:#c9f2d3;font-size:12px;text-align:center}`;
// (10/12, Marcelo: "quando arrasto para a outra tela aparece essas barras laterais, parece que ela ficou maior do que a janela")
// Na janela própria do ERP a calculadora ocupa a janela e as teclas acompanham o tamanho dela. Antes as teclas tinham tamanho fixo:
// noutra tela (outra escala do Windows, ou o Chrome limitando a janela por cima) a janela ficava menor que a calculadora e surgiam barras de rolagem.
const CALC_CSS_ENCHE = `html,body{height:100%;overflow:hidden}
#calc.fora.enche{height:100vh;display:flex;flex-direction:column;overflow:hidden!important}
#calc.fora.enche .calc-corpo{flex:1 1 auto;min-height:0}
#calc.fora.enche .calc-base{flex:1 1 0;width:auto;min-width:0;grid-template-rows:auto;grid-auto-rows:minmax(0,1fr)}
#calc.fora.enche.cient .calc-cient{flex:1 1 0;min-width:0;grid-template-rows:repeat(5,minmax(0,1fr))}
#calc.fora.enche.cient .calc-base{flex:1.25 1 0}
#calc.fora.enche .calc-k,#calc.fora.enche .calc-cient .calc-k,#calc.fora.enche.cient .calc-base .calc-k:not(.m){min-height:0}
#calc.fora.enche .calc-base .calc-k.m{min-height:24px}
#calc.fora.enche .calc-visor{flex:none;min-height:min(104px,18vh)}
#calc.fora.enche .calc-hist{flex:none;max-height:min(170px,24vh)}
#calc.fora.enche .calc-cab{min-width:0;gap:min(6px,1.8vw)}
#calc.fora.enche .calc-seg button,#calc.fora.enche .calc-rpn{padding-left:min(10px,2.2vw);padding-right:min(10px,2.2vw);font-size:min(12px,4.2vw)}
#calc.fora.enche .calc-bt{width:min(30px,9vw);min-width:0}
#calc.fora.enche .calc-acoes button{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;font-size:min(12px,4vw)}`;
function montaCalc(){
  calcCarrega();
  const b = $('#btnCalc'); if(!b) return;
  b.innerHTML = ico('calc'); b.title = 'Calculadora (abre numa janela própria, que pode ir para outra tela)';
  b.onclick = ev => { ev.stopPropagation(); calcFora() ? calcFrente() : CALC.aberta ? calcFecha() : calcAbre(); };
  calcLiga();
}
function calcFrente(){ try{ CALC.win.focus(); }catch(e){} }   // já está na janela própria: traz para a frente
async function calcAbre(){
  if(calcFora()) return calcFrente();
  CALC.aberta = true; $('#btnCalc').classList.add('on');
  const el = $('#calc'), soltar = !calcNaPagina();
  if(soltar) el.style.visibility = 'hidden';                 // mede sem aparecer na página
  el.classList.remove('hidden'); calcMonta(); calcPosiciona();
  if(soltar){
    const ok = await calcSolta();
    el.style.visibility = '';
    if(ok) return;
    if(CALC.aberta) toast('O navegador não deixou abrir a janela da calculadora: ela abriu aqui na página. Para levá-la a outra tela, libere as janelas (pop-ups) deste site.');
  }
  el.focus({ preventScroll: true });
}
async function calcSolta(){
  const el = $('#calc'); if(!el) return false;
  const w = Math.ceil(el.offsetWidth), h = Math.ceil(el.offsetHeight);
  let win = null;
  try{ if(window.documentPictureInPicture && documentPictureInPicture.requestWindow) win = await documentPictureInPicture.requestWindow({ width: w, height: h }); }catch(e){ win = null; }
  if(!win){
    try{ win = window.open('', 'calcEquiperErp', `popup=yes,width=${w},height=${h}`); }catch(e){ win = null; }
    if(!win) return false;
    try{ win.document.open(); win.document.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Calculadora</title></head><body></body></html>'); win.document.close(); }
    catch(e){ try{ win.close(); }catch(x){} return false; }
  }
  if(!CALC.aberta){ try{ win.close(); }catch(e){} return false; }   // fechou enquanto a janela abria
  const d = win.document; d.title = 'Calculadora · Equiper';
  document.querySelectorAll('#calcCss').forEach(s => d.head.appendChild(s.cloneNode(true)));
  const st = d.createElement('style'); st.textContent = CALC_CSS_FORA + '\n' + CALC_CSS_ENCHE; d.head.appendChild(st);
  CALC.casa = el.parentNode; CALC.win = win;
  el.classList.add('fora', 'enche'); el.style.left = el.style.top = el.style.right = '';
  d.body.appendChild(el);
  if(typeof i18nAdopt === 'function'){ d.documentElement.lang = document.documentElement.lang; d.title = tr(d.title); i18nAdopt(d); }   // idiomas: a janela própria acompanha o programa
  win.addEventListener('pagehide', () => calcVolta());
  try{ el.focus({ preventScroll: true }); }catch(e){}
  return true;
}
function calcVolta(){   // a janela própria fechou: a calculadora volta (escondida) para a página
  if(!CALC.win) return;
  const el = CALC.win.document && CALC.win.document.getElementById('calc'); CALC.win = null;
  if(el){ el.classList.remove('fora', 'enche'); (CALC.casa || document.body).appendChild(el); el.classList.add('hidden'); }
  CALC.aberta = false; const b = $('#btnCalc'); if(b) b.classList.remove('on');
}
function calcAjustaJanela(){   // trocou básica/científica ou abriu o histórico: a janela própria acompanha o tamanho
  if(CALC.solo) return calcSoloAjusta();
  if(!calcFora()) return; const w = CALC.win, el = calcEl(); if(!el) return;
  const lw = CALC.modo === 'cientifica' ? 646 : 318;
  el.classList.remove('enche'); el.style.setProperty('width', lw + 'px', 'important');   // mede o tamanho natural (sem esticar para a janela)
  const lh = el.offsetHeight; el.style.removeProperty('width'); el.classList.add('enche');
  const dw = lw - w.innerWidth, dh = lh - w.innerHeight;
  if(Math.abs(dw) > 4 || Math.abs(dh) > 4) try{ w.resizeBy(dw, dh); }catch(e){}
}
function calcAviso(t){   // na janela própria o aviso aparece nela (o da página pode estar na outra tela)
  if(!calcFora() && !CALC.solo) return toast(t);
  const el = calcEl(); let m = el.querySelector('.calc-msg');
  if(!m){ m = el.ownerDocument.createElement('div'); m.className = 'calc-msg'; el.appendChild(m); }
  m.textContent = t; clearTimeout(m._t); m._t = setTimeout(() => m.remove(), 2600);
}
function calcFecha(){
  if(calcFora()){ const w = CALC.win; calcVolta(); try{ w.close(); }catch(e){} return; }
  CALC.aberta = false; $('#calc').classList.add('hidden'); $('#btnCalc').classList.remove('on');
}
function calcPosiciona(){
  const el = calcQ('#calc'); if(!el || CALC.solo) return;
  if(calcFora() || innerWidth <= 700){ el.style.left = el.style.top = el.style.right = ''; return; }
  if(CALC.pos){ const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.min(Math.max(8, CALC.pos.x), innerWidth - w - 8) + 'px'; el.style.top = Math.min(Math.max(8, CALC.pos.y), Math.max(8, innerHeight - h - 8)) + 'px'; el.style.right = 'auto'; return; }
  const r = $('#btnCalc').getBoundingClientRect();
  el.style.left = 'auto'; el.style.top = (r.bottom + 10) + 'px'; el.style.right = Math.max(8, innerWidth - r.right) + 'px';
}
function calcMonta(){
  const el = calcQ('#calc'), cient = CALC.modo === 'cientifica';
  el.classList.toggle('cient', cient); el.classList.toggle('rpn', CALC.rpn);
  el.innerHTML = `<div class="calc-cab"${calcFora() || CALC.solo ? '' : ' title="Arraste para mudar de lugar"'}>
      <div class="calc-seg"><button data-modo="basica" class="${cient ? '' : 'on'}">Básica</button><button data-modo="cientifica" class="${cient ? 'on' : ''}">Científica</button></div>
      <button class="calc-rpn ${CALC.rpn ? 'on' : ''}" id="calcRpn" title="RPN: digite o número, ENTER, o outro número e a operação (como a HP 12C)">RPN</button>
      <button class="calc-bt" id="calcHistBt" title="Histórico">${ico('relogio')}</button>
      ${CALC.solo ? '' : '<button class="calc-bt" id="calcFechar" title="Fechar (Esc)">×</button>'}</div>
    <div class="calc-visor" id="calcVisor"></div>
    <div class="calc-hist ${CALC.verHist ? '' : 'hidden'}" id="calcHist"></div>
    <div class="calc-acoes"><button id="calcCopiar" title="Copiar o resultado">Copiar</button><button id="calcColar" title="Colar um número ou uma conta copiada (Ctrl+V)">Colar</button>${CALC.solo ? '' : '<button id="calcInserir">Inserir no campo</button>'}</div>
    <div class="calc-corpo">${cient ? `<div class="calc-cient">${calcCient().map(calcTecla).join('')}</div>` : ''}
      <div class="calc-base ${CALC.rpn ? 'r' : ''}">${(CALC.rpn ? CALC_RPN : CALC_BASE).map(calcTecla).join('')}</div></div>`;
  el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => calcAperta(b.dataset.k));
  el.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { if(CALC.modo === b.dataset.modo) return; CALC.modo = b.dataset.modo; calcSalva(); calcMonta(); calcPosiciona(); calcAjustaJanela(); });
  calcQ('#calcRpn').onclick = () => { const v = calcValor(), ok = typeof v === 'number' && isFinite(v);
    CALC.rpn = !CALC.rpn; calcSalva();
    if(CALC.rpn){ CALC.X = ok ? v : 0; CALC.Y = CALC.Z = CALC.T = 0; CALC.ent = null; CALC.lift = true; }
    else { aLimpa(); if(ok && v !== 0){ CALC.res = v; CALC.fim = true; CALC.exprFeita = ''; } }
    CALC.erro = ''; calcMonta(); calcAjustaJanela(); };
  calcQ('#calcHistBt').onclick = () => { CALC.verHist = !CALC.verHist; calcQ('#calcHist').classList.toggle('hidden', !CALC.verHist); calcVisor(); calcPosiciona(); calcAjustaJanela(); };
  const bf = calcQ('#calcFechar'), bi = calcQ('#calcInserir');
  if(bf) bf.onclick = calcFecha;
  calcQ('#calcCopiar').onclick = calcCopia; calcQ('#calcColar').onclick = calcColaBt;
  if(bi) bi.onclick = calcInsere;
  calcVisor();
}
function calcVisor(){
  const v = calcQ('#calcVisor'); if(!v) return;
  const ind = `<div class="calc-ind">${CALC.mem ? `<span title="Memória: ${esc(calcFmt(CALC.mem))}">M</span>` : ''}${CALC.modo === 'cientifica' ? `<span>${CALC.ang === 'deg' ? 'DEG' : 'RAD'}</span>` : ''}${CALC.rpn ? '<span>RPN</span>' : ''}</div>`;
  if(CALC.rpn){
    const lin = (r, x) => `<div class="calc-pl"><span>${r}</span><b>${esc(calcFmt(x))}</b></div>`;
    v.innerHTML = `${ind}<div class="calc-pilha">${lin('T', CALC.T)}${lin('Z', CALC.Z)}${lin('Y', CALC.Y)}</div>
      <div class="calc-res ${CALC.erro ? 'err' : ''}"><span class="calc-xl">X</span>${CALC.erro ? esc(CALC.erro) : esc(CALC.ent !== null ? calcFmtDig(CALC.ent) : calcFmt(CALC.X))}</div>`;
  } else {
    let topo = '', grande = '', apagado = false;
    if(CALC.fim){ topo = CALC.exprFeita ? esc(CALC.exprFeita) + ' =' : ''; grande = calcFmt(CALC.res); }
    else if(!CALC.toks.length){ grande = '0'; }
    else if(CALC.toks.length === 1 && CALC.toks[0].k === 'n' && !CALC.toks[0].r){ grande = calcFmtDig(CALC.toks[0].s); }
    else { topo = calcExprHtml(CALC.toks);
      try{ const r = calcAvalia(CALC.toks, CALC.ang); CALC.prev = r; grande = calcFmt(r); }
      catch(e){ apagado = true; grande = CALC.prev != null ? calcFmt(CALC.prev) : '0'; } }
    v.innerHTML = `${ind}<div class="calc-expr">${topo || '&nbsp;'}</div>
      <div class="calc-res ${CALC.erro ? 'err' : apagado ? 'apag' : ''}">${CALC.erro ? esc(CALC.erro) : esc(grande)}</div>`;
  }
  const res = v.querySelector('.calc-res'); res.style.fontSize = '';
  const tam = res.textContent.length; if(tam > 14) res.style.fontSize = Math.max(18, 34 - (tam - 14) * 1.4) + 'px';
  // histórico
  const h = calcQ('#calcHist');
  if(h && CALC.verHist){
    h.innerHTML = CALC.hist.length ? '<div class="calc-hb"><button id="calcSeqCopia" title="Copiar todas as contas, na ordem em que foram feitas">Copiar contas</button>'
      + '<button id="calcSeqXlsx" title="Baixar as contas numa planilha do Excel (.xlsx)">Exportar</button><button class="calc-hl" id="calcHistLimpa">Limpar histórico</button></div>'
      + CALC.hist.map((x, i) => `<div class="calc-h" data-h="${i}" title="Usar este resultado"><span>${esc(x.e)} =</span><b>${esc(calcFmt(x.v))}</b></div>`).join('') : '<div class="calc-hv">Nenhuma conta ainda.</div>';
    const sc = calcQ('#calcSeqCopia'), sx = calcQ('#calcSeqXlsx'); if(sc) sc.onclick = calcCopiaSeq; if(sx) sx.onclick = calcExporta;
    h.querySelectorAll('[data-h]').forEach(d => d.onclick = () => { const x = CALC.hist[+d.dataset.h]; if(!x) return; CALC.rpn ? rPoe(x.v) : aValor(x.v); calcVisor(); });
    const l = calcQ('#calcHistLimpa'); if(l) l.onclick = () => { CALC.hist = []; calcSalva(); calcVisor(); };
  }
  // "Inserir no campo"
  const ins = calcQ('#calcInserir'), alvo = calcAlvoVivo();
  if(ins){ ins.disabled = !alvo; ins.title = alvo ? 'Põe o resultado em: ' + calcRotulo(alvo) : 'Clique antes no campo do editor onde quer pôr o valor (ex.: Tamanho, escala)'; }
}
function calcRotulo(el){
  const lab = el.closest('label') || (el.labels && el.labels[0]); let t = lab ? [...lab.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim() : '';
  return (t || el.getAttribute('title') || el.placeholder || el.getAttribute('aria-label') || 'campo').replace(/\s+/g, ' ').slice(0, 60);
}
async function calcCopia(){
  const v = calcValor(); if(typeof v !== 'number' || !isFinite(v)) return;
  const t = calcPlano(v);
  await calcEscreve(t);
  calcAviso('Copiado: ' + t); const el = calcQ('#calc'); if(el) el.focus({ preventScroll: true });
}
async function calcEscreve(t){   // põe um texto na área de transferência
  const el = calcQ('#calc'), d = el ? el.ownerDocument : document, w = d.defaultView || window;   // na janela própria, copia por ela (é a que está em foco)
  try{ await w.navigator.clipboard.writeText(t); }
  catch(e){ const a = d.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; d.body.appendChild(a); a.select(); try{ d.execCommand('copy'); }catch(x){} a.remove(); }
}
function calcInsere(){
  const el = calcAlvoVivo(); if(!el || el.disabled || el.readOnly) return calcAviso('Clique antes no campo do editor onde quer pôr o valor.');
  if(!CALC.rpn && !CALC.fim && !aIgual()) return calcVisor();
  const v = calcValor(); if(typeof v !== 'number' || !isFinite(v)) return;
  const t = el.type === 'number' ? String(Number(v.toPrecision(13))) : calcPlano(v);
  const Ev = (el.ownerDocument.defaultView || window).Event;   // o campo pode estar no Dimensionamento ou num app (outro documento)
  el.value = t; el.dispatchEvent(new Ev('input', { bubbles: true })); el.dispatchEvent(new Ev('change', { bubbles: true }));
  calcVisor(); calcAviso(`${t} inserido em “${calcRotulo(el)}”.`);
}
/* ---------- colar e exportar (28/12: "a calculadora tem que aceitar colar da área de transferência, e poder exportar a sequência de contas feitas") ----------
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
// teclado, arrastar e o último campo usado — liga uma vez só
function calcLiga(){
  const el = calcQ('#calc'); if(!el || calcLiga.feito) return; calcLiga.feito = true;
  calcVigia(document);
  addEventListener('resize', () => { if(CALC.aberta && !calcFora()) calcPosiciona(); });
  addEventListener('pagehide', () => { if(calcFora()) try{ CALC.win.close(); }catch(e){} });   // saiu do ERP: a janela da calculadora fecha junto
  el.addEventListener('mousedown', ev => { if(ev.target.closest('button')){ ev.preventDefault(); el.focus({ preventScroll: true }); } });   // a tecla não "rouba" o foco: o teclado continua na calculadora
  addEventListener('storage', ev => {   // o ERP e a calculadora avulsa abertos ao mesmo tempo no mesmo navegador: um não apaga o histórico do outro
    if(ev.key !== 'erp-calc') return;
    try{ const o = JSON.parse(ev.newValue || '{}'); if(Array.isArray(o.hist)) CALC.hist = o.hist; if(typeof o.mem === 'number') CALC.mem = o.mem; }catch(e){}
    if(CALC.aberta) calcVisor(); });
  (CALC.solo ? document : el).addEventListener('keydown', ev => {
    if(ev.altKey) return;
    if(ev.ctrlKey || ev.metaKey){ if(ev.key.toLowerCase() === 'c' && !String(getSelection())){ ev.preventDefault(); calcCopia(); } return; }
    const c = ev.key; let k = null;
    if(c === 'Escape'){ if(CALC.solo) return; ev.preventDefault(); return calcFecha(); }
    if(/^\d$/.test(c)) k = c; else if(c === ',' || c === '.' || c === 'Decimal') k = ',';
    else if(['+','-','*','/','^','(',')'].includes(c)) k = c; else if(c === 'x' || c === 'X') k = '*';
    else if(c === '%') k = CALC.rpn ? 'pct' : '%';
    else if(c === 'Enter' || c === '=') k = CALC.rpn ? 'enter' : '=';
    else if(c === 'Backspace') k = '⌫'; else if(c === 'Delete') k = 'C';
    if(!k || (CALC.rpn && (k === '(' || k === ')'))) return;
    ev.preventDefault(); calcAperta(k);
    const b = el.querySelector(`[data-k="${CSS.escape(k === '=' && CALC.rpn ? 'enter' : k)}"]`); if(b){ b.classList.add('apertada'); setTimeout(() => b.classList.remove('apertada'), 110); }
  });
  (CALC.solo ? document : el).addEventListener('paste', ev => {   // Ctrl+V com a calculadora em foco
    if(ev.target && ev.target.closest && ev.target.closest('input,textarea,[contenteditable]')) return;
    const t = ev.clipboardData ? ev.clipboardData.getData('text') : ''; ev.preventDefault(); ev.stopPropagation(); calcCola(t); });
  let arr = null;
  el.addEventListener('pointerdown', ev => { if(CALC.solo || calcFora() || innerWidth <= 700 || !ev.target.closest('.calc-cab') || ev.target.closest('button')) return;
    const r = el.getBoundingClientRect(); arr = { dx: ev.clientX - r.left, dy: ev.clientY - r.top }; el.setPointerCapture(ev.pointerId); el.classList.add('arrastando'); });
  el.addEventListener('pointermove', ev => { if(!arr) return; CALC.pos = { x: ev.clientX - arr.dx, y: ev.clientY - arr.dy }; calcPosiciona(); });
  const solta = () => { if(!arr) return; arr = null; el.classList.remove('arrastando'); };
  el.addEventListener('pointerup', solta); el.addEventListener('pointercancel', solta);
}

// lembra o último campo em que a pessoa clicou (para "Inserir no campo"), também dentro do Dimensionamento e dos apps (iframes do mesmo site)
function calcVigia(doc){
  if(!doc || doc.__calcVigia) return; doc.__calcVigia = true;
  doc.addEventListener('focusin', ev => { const t = ev.target;
    if(!t || t.tagName !== 'INPUT' || t.closest('#calc') || t.closest('#login')) return;
    if(['text','number','tel',''].includes(t.type) && !t.readOnly && !t.disabled && t.id !== 'busca'){ CALC.alvo = t; CALC.alvoNome = t.getAttribute('aria-label') || t.placeholder || ''; if(CALC.aberta) calcVisor(); } });
  doc.addEventListener('load', ev => { if(ev.target && ev.target.tagName === 'IFRAME') calcVigiaFrame(ev.target); }, true);
  doc.querySelectorAll('iframe').forEach(calcVigiaFrame);
}
function calcVigiaFrame(f){ try{ const d = f.contentDocument; if(d) calcVigia(d); }catch(e){} }

/* ---------- calculadora avulsa (10/12, Marcelo: "instalar essa calculadora direto no meu desktop e também no meu celular") ----------
   A mesma calculadora sozinha numa página (calculadora/index.html), instalável, sem login e sem "Inserir no campo" (fica fora do ERP).
   No computador tem o arranjo da janela própria e a janela instalada acompanha o tamanho; no celular ocupa a tela toda.
   O histórico e a memória são os mesmos do ERP no mesmo navegador (localStorage 'erp-calc' do mesmo site). */
const calcToque = () => matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
function calcSoloInicia(){
  CALC.solo = true; calcCarrega(); CALC.aberta = true;
  const el = $('#calc');
  // (10/12, Marcelo: "margens estranhas") instalada no computador: ocupa a janela inteira e as teclas acompanham o tamanho dela
  // (o Windows nem sempre deixa a janela encolher até a calculadora, e sobravam faixas dos lados). No navegador comum continua o cartão no meio.
  const janela = !calcToque() && ['standalone', 'window-controls-overlay', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches);
  if(janela) el.classList.add('janela');
  else if(!calcToque()){ const st = document.createElement('style'); st.textContent = CALC_CSS_FORA; document.head.appendChild(st); el.classList.add('fora'); }
  el.classList.remove('hidden'); calcMonta(); calcLiga();
  el.focus({ preventScroll: true });
  calcSoloAjusta();
  if('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
function calcSoloAjusta(){   // instalada no computador: ao trocar básica/científica a janela muda de largura (lembra a de cada modo)
  const el = $('#calc'); if(!el) return;
  // (10/12, TAMANHO-AO-TROCAR-MODO) com a classe "janela" (instalada, ocupando a janela) a função saía sem fazer nada:
  // a troca de modo nunca pedia para a janela mudar de tamanho. Agora guarda a largura que a pessoa deixou em cada modo e muda só a largura.
  if(el.classList.contains('janela')){
    let L = {}; try{ L = JSON.parse(localStorage.getItem('erp-calc-larg') || '{}') || {}; }catch(e){}
    const ant = CALC._modoJan;
    if(ant && ant !== CALC.modo){
      L[ant] = outerWidth; try{ localStorage.setItem('erp-calc-larg', JSON.stringify(L)); }catch(e){}
      const alvo = L[CALC.modo] || Math.round(CALC.modo === 'cientifica' ? outerWidth * 2.03 : outerWidth / 2.03);
      try{ resizeTo(Math.max(300, Math.min(alvo, screen.availWidth)), outerHeight); }catch(e){}   // o navegador comum recusa; a janela do app instalado deixa
    }
    CALC._modoJan = CALC.modo; return;
  }
  if(!el.classList.contains('fora') || !matchMedia('(display-mode: standalone)').matches) return;
  const lw = CALC.modo === 'cientifica' ? 646 : 318;
  el.style.setProperty('width', lw + 'px', 'important'); const lh = el.offsetHeight; el.style.removeProperty('width');
  const dw = lw - innerWidth, dh = lh - innerHeight;
  if(Math.abs(dw) > 4 || Math.abs(dh) > 4) try{ resizeBy(dw, dh); }catch(e){}
}


function calcAlvoVivo(){
  const a = CALC.alvo; if(a && a.isConnected && a.offsetParent !== null) return a;
  const n = CALC.alvoNome; if(!n) return null;
  const q = [...document.querySelectorAll('input')].find(i => (i.getAttribute('aria-label') || i.placeholder || '') === n && i.offsetParent !== null && !i.closest('#calc'));
  if(q) CALC.alvo = q;
  return q || null;
}

montaCalc();
// com a calculadora em foco, as teclas ficam nela (não trocam a ferramenta do editor)
document.getElementById("calc").addEventListener("keydown", (ev) => ev.stopPropagation());
window.calcToggle = () => document.getElementById("btnCalc").click();
})();
