"""Generates realistic study-material fixtures (pt-BR) for ingest tests.
Run: python3 make_fixtures.py  (requires reportlab, python-docx, python-pptx, Pillow)"""
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from docx import Document
from pptx import Presentation
from pptx.util import Inches
from PIL import Image, ImageDraw, ImageFont
import io, os

CHAPTERS = [
  ("Capítulo 1 — Citologia", [
    ("1.1 A célula", [
      "A célula é a menor unidade estrutural e funcional dos seres vivos.",
      "Todos os organismos conhecidos são formados por células, conforme a teoria celular.",
      "Células procariontes não possuem núcleo organizado, enquanto células eucariontes possuem.",
    ]),
    ("1.2 Organelas", [
      "Mitocôndria é a organela responsável pela respiração celular e pela produção de ATP.",
      "Ribossomos são estruturas responsáveis pela síntese de proteínas.",
      "O complexo golgiense modifica, empacota e secreta substâncias produzidas pela célula.",
    ]),
  ]),
  ("Capítulo 2 — Membrana plasmática", [
    ("2.1 Estrutura", [
      "Membrana plasmática é o envoltório que delimita a célula e controla a entrada e saída de substâncias.",
      "Ela é formada por uma bicamada de fosfolipídios com proteínas inseridas.",
    ]),
    ("2.2 Transporte", [
      "Difusão é o movimento de partículas de uma região mais concentrada para uma menos concentrada.",
      "Osmose é a passagem de água através de uma membrana semipermeável.",
      "A taxa de difusão pode ser estimada pela Lei de Fick:",
      "J = -D · ΔC / Δx",
    ]),
  ]),
  ("Capítulo 3 — Energia", [
    ("3.1 Fotossíntese", [
      "Fotossíntese é o processo pelo qual organismos clorofilados produzem glicose a partir de luz, água e gás carbônico.",
      "6 CO2 + 6 H2O = C6H12O6 + 6 O2",
    ]),
    ("Exercícios", [
      "1. Qual organela é responsável pela respiração celular?",
      "2. Explique a diferença entre difusão e osmose.",
      "3. Escreva a equação geral da fotossíntese.",
    ]),
  ]),
]

def make_pdf(path):
  c = canvas.Canvas(path, pagesize=A4)
  w, h = A4
  page = 1
  def header_footer():
    c.setFont("Helvetica", 8)
    c.drawString(40, h - 30, "Apostila de Biologia — Ensino Médio")
    c.drawString(w / 2, 25, str(page))
  for chap, sections in CHAPTERS:
    header_footer()
    y = h - 80
    c.setFont("Helvetica-Bold", 20)
    c.drawString(40, y, chap)
    y -= 40
    for title, paras in sections:
      c.setFont("Helvetica-Bold", 14)
      c.drawString(40, y, title)
      y -= 24
      c.setFont("Helvetica", 11)
      for p in paras:
        # naive wrap at ~95 chars
        words, line = p.split(), ""
        for wd in words:
          if len(line) + len(wd) > 90:
            c.drawString(40, y, line); y -= 15; line = ""
          line += ("" if not line else " ") + wd
        if line:
          c.drawString(40, y, line); y -= 15
        y -= 6
      y -= 10
    c.showPage()
    page += 1
  c.save()

def make_docx(path):
  d = Document()
  d.core_properties.title = "Apostila de Biologia"
  for chap, sections in CHAPTERS:
    d.add_heading(chap, level=1)
    for title, paras in sections:
      d.add_heading(title, level=2)
      for p in paras:
        d.add_paragraph(p)
  d.save(path)

def make_pptx(path):
  prs = Presentation()
  for chap, sections in CHAPTERS:
    s = prs.slides.add_slide(prs.slide_layouts[0])
    s.shapes.title.text = chap
    s.placeholders[1].text = "Biologia"
    for title, paras in sections:
      s = prs.slides.add_slide(prs.slide_layouts[1])
      s.shapes.title.text = title
      tf = s.placeholders[1].text_frame
      tf.text = paras[0]
      for p in paras[1:]:
        tf.add_paragraph().text = p
      s.notes_slide.notes_text_frame.text = "Reforçar com exemplos do cotidiano."
  prs.save(path)

def make_scanned_pdf(path):
  img = Image.new("L", (1240, 1754), 255)
  dr = ImageDraw.Draw(img)
  try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
  except Exception:
    font = ImageFont.load_default()
  y = 120
  for line in ["Capítulo 1 — Citologia", "", "A célula é a menor unidade dos seres vivos.", "Mitocôndria é a organela da respiração celular."]:
    dr.text((100, y), line, fill=0, font=font); y += 60
  buf = io.BytesIO(); img.save(buf, format="PNG"); buf.seek(0)
  img.save(os.path.join(os.path.dirname(path), "scanned-page.png"))
  from reportlab.lib.utils import ImageReader
  c = canvas.Canvas(path, pagesize=A4)
  c.drawImage(ImageReader(buf), 0, 0, width=A4[0], height=A4[1])
  c.showPage(); c.save()

here = os.path.dirname(os.path.abspath(__file__))
make_pdf(os.path.join(here, "apostila.pdf"))
make_docx(os.path.join(here, "apostila.docx"))
make_pptx(os.path.join(here, "slides.pptx"))
make_scanned_pdf(os.path.join(here, "scanned.pdf"))
with open(os.path.join(here, "notas.md"), "w", encoding="utf-8") as f:
  for chap, sections in CHAPTERS:
    f.write(f"# {chap}\n\n")
    for title, paras in sections:
      f.write(f"## {title}\n\n" + "\n\n".join(paras) + "\n\n")
print("ok")
