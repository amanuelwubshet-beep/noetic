import json, os
from xml.sax.saxutils import escape

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, PageBreak,
                                Table, TableStyle, KeepTogether)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'extra-curriculum.pdf')

pdfmetrics.registerFont(TTFont('DejaVu', '/usr/share/fonts/dejavu-sans-fonts/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('DejaVu-Bold', '/usr/share/fonts/dejavu-sans-fonts/DejaVuSans-Bold.ttf'))

# The 10 supplementary ("extra curriculum") concepts added to Noetic grade 11.
CONCEPTS = [
    ('grade11/mathematics', 'X1', 'Mathematics'),
    ('grade11/mathematics', 'X2', 'Mathematics'),
    ('grade11/mathematics', 'X3', 'Mathematics'),
    ('grade11/physics', 'X1', 'Physics'),
    ('grade11/physics', 'X2', 'Physics'),
    ('grade11/physics', 'X3', 'Physics'),
    ('grade11/chemistry', 'X1', 'Chemistry'),
    ('grade11/chemistry', 'X2', 'Chemistry'),
    ('grade11/biology', 'X1', 'Biology'),
    ('grade11/biology', 'X2', 'Biology'),
]

def load(book, key):
    base = os.path.join(ROOT, 'curriculum', book)
    content = json.load(open(os.path.join(base, key + '.json'), encoding='utf-8'))
    bookj = json.load(open(os.path.join(base, 'book.json'), encoding='utf-8'))
    title = key
    for u in bookj['units']:
        for s in u['subtopics']:
            if s['key'] == key:
                title = s['title']
    return content, title, bookj.get('grade', '')

styles = getSampleStyleSheet()
def style(name, **kw):
    kw.setdefault('fontName', 'DejaVu')
    return ParagraphStyle(name, parent=styles['Normal'], **kw)

TITLE = style('T', fontName='DejaVu-Bold', fontSize=26, leading=30, spaceAfter=6)
SECTION = style('SEC', fontName='DejaVu-Bold', fontSize=18, leading=22, spaceBefore=4, spaceAfter=10,
                textColor=colors.HexColor('#3b3bb8'))
CONCEPT = style('C', fontName='DejaVu-Bold', fontSize=15, leading=19, spaceBefore=14, spaceAfter=4,
                textColor=colors.HexColor('#222270'))
SUBJECT = style('S', fontName='DejaVu-Bold', fontSize=9, leading=12, spaceAfter=4,
                textColor=colors.HexColor('#5b5bf0'), textTransform='uppercase')
BODY = style('B', fontSize=10.5, leading=15, spaceAfter=4)
BULLET = style('BUL', fontSize=10.5, leading=15, leftIndent=12, bulletIndent=2, spaceAfter=2)
HEAD = style('H', fontName='DejaVu-Bold', fontSize=11.5, leading=15, spaceBefore=8, spaceAfter=3,
             textColor=colors.HexColor('#1f2330'))
SMALL = style('SM', fontSize=9.5, leading=13, spaceAfter=2, textColor=colors.HexColor('#444'))

doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=20*mm, rightMargin=20*mm,
                        topMargin=18*mm, bottomMargin=18*mm,
                        title='extra carriculum', author='Noetic')

story = []
story.append(Paragraph('Noetic', SMALL))
story.append(Spacer(1, 4))
story.append(Paragraph('extra carriculum', TITLE))
story.append(Paragraph(
    'Ten supplementary curriculum concepts across Mathematics, Physics, Chemistry and Biology '
    '(Grade 11). These concepts are supplementary extensions beyond the core textbook topics.',
    BODY))
story.append(Spacer(1, 6))
# table of contents-ish list
toc_rows = []
for i, (book, key, subject) in enumerate(CONCEPTS, 1):
    content, title, grade = load(book, key)
    toc_rows.append([str(i), subject, title])
t = Table(toc_rows, colWidths=[12*mm, 35*mm, 110*mm])
t.setStyle(TableStyle([
    ('FONTNAME', (0,0), (-1,-1), 'DejaVu'),
    ('FONTNAME', (1,0), (1,-1), 'DejaVu-Bold'),
    ('FONTSIZE', (0,0), (-1,-1), 9.5),
    ('TEXTCOLOR', (0,0), (-1,-1), colors.HexColor('#333')),
    ('LINEBELOW', (0,0), (-1,-1), 0.4, colors.HexColor('#dddddd')),
    ('VALIGN', (0,0), (-1,-1), 'TOP'),
    ('TOPPADDING', (0,0), (-1,-1), 3), ('BOTTOMPADDING', (0,0), (-1,-1), 3),
]))
story.append(t)
story.append(PageBreak())

# ------------------------- extra carriculum section -------------------------
story.append(Paragraph('extra carriculum', SECTION))
story.append(Paragraph(
    'Supplementary concepts — not part of the core textbook pagination; page references are marked 0 in the app.',
    SMALL))
story.append(Spacer(1, 4))

for i, (book, key, subject) in enumerate(CONCEPTS, 1):
    content, title, grade = load(book, key)
    block = []
    block.append(Paragraph(f'{i}. {escape(title)}', CONCEPT))
    block.append(Paragraph(escape(f'{subject} · Grade {grade} · extra concept'), SUBJECT))
    block.append(Paragraph(escape(content['summary']), BODY))
    if content.get('keyPoints'):
        block.append(Paragraph('Key points', HEAD))
        for kp in content['keyPoints']:
            block.append(Paragraph(escape(kp), BULLET, bulletText='•'))
    for d in content.get('details', []):
        block.append(Paragraph(escape(d['heading']), HEAD))
        block.append(Paragraph(escape(d['body']), BODY))
    story.append(KeepTogether(block[:3]))
    story.extend(block[3:])

doc.build(story)
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
