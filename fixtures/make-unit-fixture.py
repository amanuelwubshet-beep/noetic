"""
Generates a fixture that labels its sections exactly the way many textbooks
do: "Unit 1: ...", "Unit 2: ...", "Unit 3: ...".

Used to verify unit detection, numbering and ordering against the heading
wording students actually encounter.

Usage: python3 make-unit-fixture.py [outfile]
"""
import zlib
import sys

UNITS = {
    1: ("Unit 1: The Scientific Method", [
        "Science is a systematic method for building reliable knowledge about the world.",
        "Observation begins the process and must be described with measurable quantities.",
        "A hypothesis is a testable statement that predicts an outcome.",
        "Experiments are designed so that a single variable changes at a time.",
        "Controls provide a baseline against which the effect can be judged.",
        "Results are analysed with statistics before any conclusion is drawn.",
        "A conclusion must follow from the data and not exceed what was measured.",
        "Peer review and replication are what make a finding trustworthy.",
    ]),
    2: ("Unit 2: Cell Structure", [
        "Cells are the basic structural and functional unit of all living things.",
        "The cell membrane is a phospholipid bilayer that is selectively permeable.",
        "Nuclei contain the genetic material that directs cell activities.",
        "Mitochondria carry out aerobic respiration and produce most cellular ATP.",
        "Ribosomes assemble proteins from messenger RNA.",
        "Chloroplasts capture light energy for photosynthesis in plant cells.",
        "The endoplasmic reticulum and Golgi apparatus process and transport proteins.",
        "Lysosomes contain enzymes that break down waste inside the cell.",
    ]),
    3: ("Unit 3: Genetics", [
        "Genes are segments of DNA that carry the instructions for a trait.",
        "Alleles are the different versions of a gene found in an organism.",
        "An organism's genotype is its allele pair and its phenotype is the trait.",
        "Dominant alleles mask recessive alleles in a heterozygous genotype.",
        "Mendel established inheritance patterns using controlled pea plant crosses.",
        "Meiosis produces gametes that carry a single allele for each gene.",
        "Independent assortment applies to genes on separate chromosomes.",
        "Some traits are polygenic and are influenced by several genes at once.",
    ]),
}

REPEATS = 4


def unit_lines(n):
    out = []
    for _ in range(REPEATS):
        for i, line in enumerate(UNITS[n][1]):
            out.append(f"{line} This elaborates on point {i + 1} of unit {n}.")
    return out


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


def build_pages():
    # Each unit spans two pages so chunking is exercised across boundaries.
    pages = []
    for n in (1, 2, 3):
        heading, _ = UNITS[n]
        half = len(unit_lines(n)) // 2
        body = unit_lines(n)
        pages.append([heading] + body[:half])
        pages.append(body[half:])
    return pages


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
        pnum, cnum = page_objs[i], page_objs[i] + 1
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


target = sys.argv[1] if len(sys.argv) > 1 else 'test-units.pdf'
pages = [wrap(p) for p in build_pages()]
print(f'wrote {target}: {make_pdf(target, pages)} bytes, {len(pages)} pages')
