# Faz os PDFs de teste da leitura da escala (test/escala.test.mjs e testes-tela/t50.mjs). Precisa do reportlab.
# Uso: python3 gera.py   (grava os PDFs na pasta em que for chamado)
from reportlab.pdfgen import canvas
MM = 72 / 25.4
def carimbo(c, x, y, escala='1 : 50', prancha='01/05'):
    # carimbo como o das pranchas da Equiper: rótulo pequeno no alto da casa e o valor embaixo
    c.setLineWidth(0.6); c.rect(x, y, 440, 150)
    c.line(x+210, y, x+210, y+150); c.line(x+290, y, x+290, y+150); c.line(x+365, y, x+365, y+150); c.line(x+210, y+75, x+440, y+75)
    def casa(cx, cy, rotulo, val, size=11):
        c.setFont('Helvetica', 5.5); c.drawString(cx+4, cy+66, rotulo)
        c.setFont('Helvetica', size); c.drawCentredString(cx+38, cy+38, val)
    casa(x+210, y+75, 'Data:', '03/07/23', 8); casa(x+290, y+75, 'Escala:', escala); casa(x+365, y+75, 'Folha:', 'A1', 16)
    casa(x+210, y, 'Desenho:', 'Júlio Soares', 7); casa(x+290, y, 'Revisão:', 'R2', 16); casa(x+365, y, 'PRANCHA:', prancha, 16)
    c.setFont('Helvetica-Bold', 14); c.drawString(x+10, y+60, 'Marcelo Ratto'); c.setFont('Helvetica', 7); c.drawString(x+10, y+48, 'Engenheiro Eletricista'); c.drawString(x+10, y+10, 'Rua Dr. Agostinho Goulão, 22 LJ 07')
def folha(nome, w=2384, h=1684):
    c = canvas.Canvas(nome, pagesize=(w, h)); c.setTitle(nome); return c
def sala(c, x, y, wm, hm, denom):   # retângulo de wm x hm metros na escala 1:denom
    c.setLineWidth(1.2); c.rect(x, y, wm*1000/denom*MM, hm*1000/denom*MM)
c = folha('carimbo.pdf'); sala(c, 300, 600, 7, 5, 50); carimbo(c, 1900, 40)
c.setFont('Helvetica', 12); c.drawCentredString(1700, 300, 'PROJETO DE INSTALAÇÕES DE SPDA'); c.drawString(300, 560, 'COBERTURA'); c.save()
c = folha('indicada.pdf'); carimbo(c, 1900, 40, escala='INDICADA', prancha='1/5'); sala(c, 300, 600, 7, 5, 50)
c.setFont('Helvetica', 12); c.drawString(300, 570, 'PLANTA BAIXA'); c.setFont('Helvetica', 9); c.drawString(300, 556, 'ESC. 1:50')
c.setFont('Helvetica', 12); c.drawString(1200, 570, 'DETALHE 1 - ESC.: 1/20'); c.drawString(300, 1300, 'CORTE AA'); c.setFont('Helvetica', 9); c.drawString(300, 1286, 'ESC. 1:50'); c.save()
c = folha('escada.pdf', 842, 595); c.setFont('Helvetica', 12); c.drawString(100, 400, 'ESCADA'); c.drawString(100, 384, '1:20'); c.drawString(300, 300, 'argamassa no traço 1:3'); c.drawString(300, 200, 'Escritório 1:1'); c.save()
c = folha('tabela.pdf', 842, 595); c.setFont('Helvetica-Bold', 7); c.drawString(500, 80, 'ESCALA'); c.drawString(580, 80, 'PRANCHA'); c.setFont('Helvetica', 11); c.drawString(500, 62, '1/75'); c.drawString(580, 62, '1/5'); c.save()
c = folha('vertical.pdf', 1684, 1191); c.saveState(); c.translate(1640, 60); c.rotate(90); carimbo(c, 0, 0, escala='1 : 100'); c.restoreState(); c.save()
c = folha('so_valor.pdf', 842, 595); c.setFont('Helvetica', 9); c.drawString(60, 540, 'Conferir a escala antes de imprimir.'); c.setFont('Helvetica', 14); c.drawString(600, 60, '1:25'); c.setFont('Helvetica', 9); c.drawString(700, 40, 'Folha: 1/3'); c.save()
c = folha('linha.pdf', 842, 595); c.setFont('Helvetica', 10); c.drawString(100, 300, 'PLANTA BAIXA - ESC.: 1/50'); c.drawString(100, 200, 'ESCALA 1:100'); c.drawString(100, 100, '(ESC.:1/50)'); c.save()
c = folha('sem.pdf', 842, 595); c.setFont('Helvetica', 10); c.drawString(100, 300, 'Folha 1/5 - Revisão 2 - 11:30'); c.save()
