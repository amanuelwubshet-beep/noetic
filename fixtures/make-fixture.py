"""
Generates a realistic multi-chapter textbook fixture.

Unlike the minimal fixture, each chapter has enough body text to be split
across several chunks, so we can verify that continuation chunks keep their
chapter label instead of falling into the unlabelled bucket.

Usage: python3 make-fixture.py [outfile]
"""
import zlib
import sys

# Long, varied sentences so text does not collapse into one repeated token.
PARAGRAPHS = {
    1: [
        "Photosynthesis converts light energy into chemical energy stored as glucose.",
        "The light dependent reactions take place in the thylakoid membrane of the chloroplast.",
        "Photosystem II splits water molecules and releases oxygen as a by product.",
        "Electrons travel along the electron transport chain pumping protons into the lumen.",
        "The proton gradient drives ATP synthase to produce adenosine triphosphate.",
        "The Calvin cycle takes place in the stroma and does not require light directly.",
        "RuBisCO catalyses the fixation of carbon dioxide onto ribulose bisphosphate.",
        "Three carbon molecules of G3P exit the cycle for every carbon dioxide fixed.",
        "Two of those G3P are used to regenerate the five carbon acceptor RuBP.",
        "The remaining G3P is used to build glucose and other organic molecules.",
    ],
    2: [
        "Mitosis produces two genetically identical daughter cells from one parent cell.",
        "During prophase the chromosomes condense and the nuclear envelope breaks down.",
        "Metaphase aligns the chromosomes along the metaphase plate of the cell.",
        "Anaphase separates sister chromatids and pulls them to opposite poles.",
        "Telophase reforms the nuclear envelope around each set of chromosomes.",
        "Meiosis halves the chromosome number and generates genetic variation.",
        "Crossing over during prophase I exchanges segments between homologous chromosomes.",
        "Meiosis I separates homologous chromosomes while meiosis II separates chromatids.",
        "Gametes produced by meiosis are genetically distinct from one another.",
        "Mitosis supports growth and tissue repair whereas meiosis supports sexual reproduction.",
    ],
    3: [
        "The water cycle describes movement of water across the surface of the Earth.",
        "Evaporation converts liquid water into water vapour using solar energy.",
        "Transpiration releases water vapour from plants through leaf stomata.",
        "Condensation forms clouds when water vapour cools to its dew point.",
        "Precipitation returns water to the surface as rain snow or hail.",
        "Infiltration moves water into the soil and percolation carries it deeper.",
        "Groundwater flow moves water slowly through aquifers over long distances.",
        "Runoff carries surface water back to rivers lakes and ultimately the ocean.",
        "The ocean stores about ninety seven percent of the planet's water.",
        "Reservoirs and human extraction alter the natural timing of the cycle.",
    ],
}


def chapter_text(n, repeats=6):
    """Build enough prose to force a chapter across several chunks."""
    out = []
    for r in range(repeats):
        for i, p in enumerate(PARAGRAPHS[n]):
            out.append(f"{p} This section elaborates on point {i + 1} of unit {n}.")
    return out


def build_pages():
    # Unit 1 spans pages 1-2, unit 2 page 3, unit 3 pages 4-5, then a
    # front-matter-style trailing page with no heading at all.
    return [
        ["Chapter 1: Photosynthesis"] + chapter_text(1, 4),
        chapter_text(1, 2),
        ["Chapter 2: Cell Division"] + chapter_text(2, 6),
        ["Chapter 3: The Water Cycle"] + chapter_text(3, 3),
        chapter_text(3, 3),
    ]


def wrap(lines, width=95):
    wrapped = []
    for ln in lines:
        while len(ln) > width:
            cut = ln.rfind(" ", 0, width)
            if cut <= 0:
                break
            wrapped.append(ln[:cut])
            ln = ln[cut + 1:]
        wrapped.append(ln)
    return wrapped


def make_pdf(path, pages):
    objs = {}
    objs[1] = b'<< /Type /Catalog /Pages 2 0 R >>'

    n = len(pages)
    first_page = 4
    page_objs = [first_page + i * 2 for i in range(n)]
    kids = ' '.join(f'{p} 0 R' for p in page_objs)
    objs[2] = f'<< /Type /Pages /Kids [{kids}] /Count {n} >>'.encode()
    objs[3] = b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'

    for i, lines in enumerate(pages):
        pnum = page_objs[i]
        cnum = pnum + 1
        content = 'BT /F1 9 Tf 45 755 Td 11 TL\n'
        for ln in lines:
            esc = ln.replace('\\', r'\\').replace('(', r'\(').replace(')', r'\)')
            content += f'({esc}) Tj T*\n'
        content += 'ET'
        comp = zlib.compress(content.encode('latin-1'))
        objs[pnum] = (f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] '
                      f'/Resources << /Font << /F1 3 0 R >> >> /Contents {cnum} 0 R >>').encode()
        objs[cnum] = (b'<< /Length ' + str(len(comp)).encode() +
                      b' /Filter /FlateDecode >>\nstream\n' + comp + b'\nendstream')

    out = bytearray(b'%PDF-1.4\n')
    offsets = {}
    for num in sorted(objs):
        offsets[num] = len(out)
        out += f'{num} 0 obj\n'.encode() + objs[num] + b'\nendobj\n'

    mx = max(objs)
    xref = len(out)
    out += f'xref\n0 {mx + 1}\n'.encode()
    out += b'0000000000 65535 f \n'
    for num in range(1, mx + 1):
        out += f'{offsets[num]:010d} 00000 n \n'.encode()
    out += (f'trailer\n<< /Size {mx + 1} /Root 1 0 R >>\n'
            f'startxref\n{xref}\n%%EOF\n').encode()

    with open(path, 'wb') as f:
        f.write(bytes(out))
    return len(out)


target = sys.argv[1] if len(sys.argv) > 1 else 'test-textbook.pdf'
pages = [wrap(p) for p in build_pages()]
size = make_pdf(target, pages)
print(f'wrote {target}: {size} bytes, {len(pages)} pages')
