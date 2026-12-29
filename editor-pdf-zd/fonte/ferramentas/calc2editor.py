import re, sys
src = open(sys.argv[1], encoding='utf8').read()
out = sys.argv[2]
css = re.search(r'<style>([\s\S]*?)</style>', src).group(1)
js = re.findall(r'<script>([\s\S]*?)</script>', src)[0]
# CSS: drop page-level rules, scope generic classes to the calculator
lines = []
for ln in css.split('\n'):
    s = ln.strip()
    if s.startswith('html,body') or s.startswith('body{') or s.startswith('*,*::before'): continue
    lines.append(ln)
css = '\n'.join(lines)
css = css.replace('.hidden{display:none!important}', '#calc.hidden,#calc .hidden{display:none!important}')
css = css.replace('.ico{display:block;flex:none}', '#calc .ico,#btnCalc .ico{display:block;flex:none}')
css = css.replace('.hd-btn.on{background:rgba(232,16,26,.25)}', '#btnCalc.on{background:rgba(232,16,26,.25)}')
css = css.replace('#calc{position:fixed;z-index:25;', '#calc{position:fixed;z-index:900;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;font-size:14px;color:#fff;-webkit-font-smoothing:antialiased;')
assert '#calc{position:fixed;z-index:900' in css
css += '\n#calc *,#calc *::before,#calc *::after{box-sizing:border-box}\n#btnCalc .ico{width:20px;height:20px}\n:root{--topoH:52px}\n'
# JS
for a in ["function toast(t){ calcAviso(t); }\n", "calcSoloInicia();\n"]:
    assert js.count(a) == 1, a
    js = js.replace(a, '')
a = "document.querySelectorAll('style, link[rel=\"stylesheet\"]').forEach(s => d.head.appendChild(s.cloneNode(true)));"
assert js.count(a) == 1
js = js.replace(a, "document.querySelectorAll('#calcCss').forEach(s => d.head.appendChild(s.cloneNode(true)));")
js = js.replace("d.title = 'Calculadora · ERP Equiper';", "d.title = 'Calculadora · Equiper';")
js = js.replace("'Clique antes no campo do ERP onde quer pôr o valor'", "'Clique antes no campo do editor onde quer pôr o valor (ex.: Tamanho, escala)'")
js = js.replace("calcAviso('Clique antes no campo do ERP onde quer pôr o valor.')", "calcAviso('Clique antes no campo do editor onde quer pôr o valor.')")
# o painel do editor refaz os campos (ex.: ao sair do Tamanho): acha o campo de novo pelo nome
a = "const ins = calcQ('#calcInserir'), alvo = CALC.alvo && CALC.alvo.isConnected && CALC.alvo.offsetParent !== null ? CALC.alvo : null;"
assert js.count(a) == 1; js = js.replace(a, "const ins = calcQ('#calcInserir'), alvo = calcAlvoVivo();")
a = "const el = CALC.alvo; if(!el || !el.isConnected || el.disabled || el.readOnly)"
assert js.count(a) == 1; js = js.replace(a, "const el = calcAlvoVivo(); if(!el || el.disabled || el.readOnly)")
a = "CALC.alvo = t; if(CALC.aberta) calcVisor();"
assert js.count(a) == 1; js = js.replace(a, "CALC.alvo = t; CALC.alvoNome = t.getAttribute('aria-label') || t.placeholder || ''; if(CALC.aberta) calcVisor();")
# idiomas (3.50): a janela própria da calculadora acompanha o idioma do programa
a = "  d.body.appendChild(el);\n  win.addEventListener('pagehide', () => calcVolta());"
assert js.count(a) == 1
js = js.replace(a, "  d.body.appendChild(el);\n  if(typeof i18nAdopt === 'function'){ d.documentElement.lang = document.documentElement.lang; d.title = tr(d.title); i18nAdopt(d); }   // idiomas: a janela própria acompanha o programa\n  win.addEventListener('pagehide', () => calcVolta());")
js += """
function calcAlvoVivo(){
  const a = CALC.alvo; if(a && a.isConnected && a.offsetParent !== null) return a;
  const n = CALC.alvoNome; if(!n) return null;
  const q = [...document.querySelectorAll('input')].find(i => (i.getAttribute('aria-label') || i.placeholder || '') === n && i.offsetParent !== null && !i.closest('#calc'));
  if(q) CALC.alvo = q;
  return q || null;
}
"""
head = '''/**
 * Calculadora (a mesma do ERP Equiper: básica/científica, algébrica ou RPN, histórico, memória, janela própria).
 * CÓPIA de https://projetosequiper.github.io/ERP---EQUIPER/calculadora/ (no ERP: tela/mod/04_calculadora.js),
 * gerada pelo calc2editor.py: o estilo vira <style id="calcCss">, tudo fica dentro de uma função (não mistura nomes com o editor)
 * e o aviso usa o toast do editor. Mudou a do ERP? Gere de novo. O histórico fica separado do ERP (outro endereço).
 */
(function () {
const CALC_STYLE = ''' + repr(css).replace('\\n', '\\n') + ''';
const calcTraduz = (s, ...a) => T(s, ...a);   // idiomas: os textos que a calculadora escreve fora da tela (o que copia e a planilha que exporta)
{ const st = document.createElement("style"); st.id = "calcCss"; st.textContent = CALC_STYLE; document.head.appendChild(st); }
{ const d = document.createElement("div"); d.id = "calc"; d.className = "hidden"; d.tabIndex = -1; d.setAttribute("role", "application"); d.setAttribute("aria-label", "Calculadora"); document.body.appendChild(d); }
'''
tail = '''
montaCalc();
// com a calculadora em foco, as teclas ficam nela (não trocam a ferramenta do editor)
document.getElementById("calc").addEventListener("keydown", (ev) => ev.stopPropagation());
window.calcToggle = () => document.getElementById("btnCalc").click();
})();
'''
open(out, 'w', encoding='utf8', newline='').write(head + js + tail)
print('ok', len(head + js + tail))
