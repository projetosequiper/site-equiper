#!/usr/bin/env python3
"""Idiomas: junta os lotes de tradução (tools/i18n-loteN-<idioma>.tsv: "número<TAB>tradução", com os números de
tools/i18n-loteN-chaves.json) nos dicionários src/i18n/<idioma>.json. Rodar depois de mexer num lote:
    python3 tools/i18n-monta.py
Chaves com parte que varia: o texto colhido na tela traz um valor de exemplo ("Folha 1 de 3"); a troca pela chave com
{0}, {1}… é feita aqui (TROCA). EXTRA são chaves que a coleta não vê."""
import json, os, glob, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, "..", "src", "i18n")
LANGS = ["es", "it", "fr", "de", "en"]
# lote -> { número: chave certa (com {0}…) }; None = não entra no dicionário
TROCA = {
  1: {57: "log|Registro", 116: "Fechar as outras abas ({0}): fica aberta só a que está na tela", 206: None,
      134: "Ver tudo o que entrou na {0}", 136: None, 139: None, 160: "Exemplo: {0} vira {1}", 203: "Abrindo {0}…",
      205: "{0} retrato · {1}", 207: "Aberto {0} — {1} páginas, {2}", 218: "Marcados<small>{0}</small>",
      428: "= {0} mm no papel", 525: "Folha {0} de {1}", 542: "Desta ({0}) até o fim",
      543: "O PDF tem {0} folhas. O arquivo aberto não muda."},
  # lote 2 (tirado do código por tools/i18n-fonte.mjs): textos que chegam à tela dentro de outra marcação
  2: {229: "Voltar só para a folha atual",
      452: "<b>Um presente da Equiper Engenharia para amigos e parceiros.</b> Feito pela nossa equipe para facilitar o dia a dia de quem trabalha com projetos. As melhorias chegam sozinhas: é só clicar em Atualizar quando o editor avisar.",
      453: "Um presente da <b>Equiper Engenharia</b> para a <b>{0}</b>. O editor recebe as mesmas melhorias que a Equiper usa."},
  # lote 3: frases com cor ou link no meio — a chave é o HTML como o navegador devolve (aspas duplas, atributo vazio com ="")
  3: {340: "Sobrepõe duas versões da mesma planta e gera um PDF novo, numa aba: <b style=\"color:#d71a1f\">vermelho</b> é o que saiu, <b style=\"color:#008c3c\">verde</b> é o que entrou e cinza é o que ficou igual.",
      351: "Usando o alinhamento feito à mão (tamanho da antiga {0}%, giro {1}°). <a href=\"#\" data-cmp-clear=\"\">Voltar ao automático</a>"},
  # lote 4 (Água quente e Reunião): textos que o código monta dentro de marcação; a chave é o que chega à tela
  4: {208: "Chuveiro fechado", 209: "Chuveiro aberto há", 214: "Água na {0}", 216: "Água fria jogada fora", 217: "Vazão · pressão",
      220: "Economia por banho", 223: "quente · {0} °C ou mais",
      222: "<b>Retorno ligado à ida em {0} pontos.</b> A circulação volta pela ligação mais perto do aquecimento; o que fica depois dela não circula e esfria.",
      370: "O serviço que liga os convidados ainda não foi configurado nesta versão do programa.",
      372: None, 373: None,     # já traduzidos no lote 1 (colhidos da tela)
      427: "Os convidados fizeram <b>1 risco</b>.", 428: "Os convidados fizeram <b>{0} riscos</b>."},
  # lote 5 (Ajuda): o link do ajuste do ícone chega à tela com o atributo vazio escrito por extenso
  5: {78: "Com o editor instalado e definido como padrão para PDF, os arquivos podem aparecer com uma folha em branco no Windows. Para mostrar o ícone da {0}, <a href=\"ferramentas/{1}\" download=\"\">baixe este ajuste</a> e abra-o com dois cliques. Não precisa de administrador. O ajuste fica ligado: quando o Edge ou o Chrome atualiza o programa e tira o ícone, ele volta sozinho em até 10 minutos (ou ao entrar no Windows). Para voltar na hora, ligue em <b>Configurações › Outros</b> a opção “Manter o ícone da {2} nos PDFs ao atualizar”: o clique em Atualizar já chama o ajuste.",
      79: "Com o editor instalado e definido como padrão para PDF, os arquivos podem aparecer com uma folha em branco no Windows. Para mostrar o ícone da {3}, <a href=\"ferramentas/{4}\" download=\"\">baixe este ajuste</a> e abra-o com dois cliques. Não precisa de administrador."},
}
# chaves que a coleta não vê: { chave: { idioma: tradução } }
EXTRA = {
  "Idioma": {"es": "Idioma", "it": "Lingua", "fr": "Langue", "de": "Sprache", "en": "Language"},
  "Idioma: {0}": {"es": "Idioma: {0}", "it": "Lingua: {0}", "fr": "Langue : {0}", "de": "Sprache: {0}", "en": "Language: {0}"},
  "Idioma do programa: {0}": {"es": "Idioma del programa: {0}", "it": "Lingua del programma: {0}", "fr": "Langue du programme : {0}", "de": "Sprache des Programms: {0}", "en": "Program language: {0}"},
  "{0} paisagem · {1}": {"es": "{0} horizontal · {1}", "it": "{0} orizzontale · {1}", "fr": "{0} paysage · {1}", "de": "{0} Querformat · {1}", "en": "{0} landscape · {1}"},
  "Aberto {0} — 1 página, {1}": {"es": "Abierto {0} — 1 página, {1}", "it": "Aperto {0} — 1 pagina, {1}", "fr": "Ouvert {0} — 1 page, {1}", "de": "{0} geöffnet — 1 Seite, {1}", "en": "Opened {0} — 1 page, {1}"},
  "Marcados<small></small>": {"es": "Marcados<small></small>", "it": "Selezionati<small></small>", "fr": "Marqués<small></small>", "de": "Markiert<small></small>", "en": "Marked<small></small>"},
  "Registro": {"es": "Llave de paso", "it": "Valvola", "fr": "Vanne", "de": "Absperrventil", "en": "Valve"},   # o do desenho (válvula); o do rodapé é "log|Registro"
  "Abrir {0}": {"es": "Abrir {0}", "it": "Apri {0}", "fr": "Ouvrir {0}", "de": "{0} öffnen", "en": "Open {0}"},
}
out = {l: {} for l in LANGS}; probs = []
for kf in sorted(glob.glob(os.path.join(HERE, "i18n-lote*-chaves.json"))):
    lote = int(re.search(r"lote(\d+)-", kf).group(1)); keys = json.load(open(kf, encoding="utf-8")); troca = TROCA.get(lote, {})
    for l in LANGS:
        f = os.path.join(HERE, f"i18n-lote{lote}-{l}.tsv")
        if not os.path.exists(f): continue
        for ln, line in enumerate(open(f, encoding="utf-8").read().split("\n"), 1):
            if not line.strip(): continue
            m = re.match(r"^(\d+)\t(.+)$", line)
            if not m: probs.append(f"{os.path.basename(f)}:{ln}: linha fora do formato"); continue
            i, val = int(m.group(1)), m.group(2).strip()
            if i >= len(keys): probs.append(f"{os.path.basename(f)}:{ln}: número {i} não existe"); continue
            key = troca.get(i, keys[i])
            if key is None: continue
            # as marcas (<b>, <kbd>…) e as partes {0} têm de ser as mesmas da chave
            tags = lambda s: sorted(re.findall(r"</?[a-z]+>", s)); holes = lambda s: sorted(re.findall(r"\{\d\}", s))
            if tags(key) != tags(val): probs.append(f"{os.path.basename(f)}:{ln}: marcas diferentes da chave ({i})")
            if holes(key) != holes(val): probs.append(f"{os.path.basename(f)}:{ln}: partes {{n}} diferentes da chave ({i})")
            if key in out[l] and out[l][key] != val: probs.append(f"{os.path.basename(f)}:{ln}: chave repetida com outra tradução ({i})")
            out[l][key] = val
for key, tr in EXTRA.items():
    for l in LANGS:
        if l in tr: out[l][key] = tr[l]
# tools/i18n-extra.json: mais chaves soltas; as "etapas" entram também com a inicial minúscula ("Desfazer: inserir retângulo")
xf = os.path.join(HERE, "i18n-extra.json")
if os.path.exists(xf):
    x = json.load(open(xf, encoding="utf-8"))
    for key, tr in x.get("outros", {}).items():
        for l in LANGS:
            if l in tr: out[l].setdefault(key, tr[l])
    for key, tr in x.get("etapas", {}).items():
        low = key[0].lower() + key[1:]
        for l in LANGS:
            if l not in tr: continue
            out[l].setdefault(key, tr[l])
            out[l].setdefault(low, tr[l] if l == "de" else tr[l][0].lower() + tr[l][1:])     # em alemão o substantivo continua com maiúscula
# Dentro das frases: os sufixos dos nomes de arquivo e a palavra do fim do intervalo de folhas vão no idioma
# (o programa aceita "fim", "end", "fin", "fine" e "Ende" em qualquer idioma).
FIM = {"en": "end", "es": "fin", "it": "fine", "fr": "fin", "de": "Ende"}
for l in LANGS:
    troca = [(k, out[l][k]) for k in ("_editado", "_protegido", "_reduzido") if k in out[l] and out[l][k] != k] + [("18-fim", "18-" + FIM[l])]
    for key in list(out[l]):
        if key in ("_editado", "_protegido", "_reduzido"): continue
        v = out[l][key]
        for a, b in troca: v = v.replace(a, b)
        out[l][key] = v
os.makedirs(SRC, exist_ok=True)
for l in LANGS:
    json.dump(out[l], open(os.path.join(SRC, l + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0, sort_keys=True)
    print(l, len(out[l]), "textos")
for p in probs: print("  !", p)
sys.exit(1 if probs else 0)
