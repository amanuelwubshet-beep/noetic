/**
 * Unit detection helpers shared by the parser and the generator.
 *
 * Textbooks label their sections inconsistently ("Unit 1", "Chapter 3",
 * "Module II", "Section 4.2"). These helpers turn a detected heading into a
 * stable, sortable unit number so the UI can order and label them properly.
 */

export interface UnitMarker {
  /** Heading exactly as it appeared in the document. */
  name: string
  /** Numeric position when the heading carries one, else null. */
  number: number | null
  /** Word introducing the number, lowercased: "unit", "chapter", "module"… */
  kind: string | null
}

const ROMAN: Record<string, number> = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
  xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16, xvii: 17, xviii: 18,
  xix: 19, xx: 20,
}

/** Words that introduce a numbered section. */
const KIND_WORDS = [
  'chapter', 'unit', 'lesson', 'module', 'section', 'part', 'topic',
  'appendix', 'week',
]

const KIND_ALT = KIND_WORDS.join('|')

/**
 * Parse a heading into its unit number.
 *
 * Handles arabic ("Unit 3"), roman ("Unit IV"), decimal ("Section 4.2")
 * and bare numeric ("3 Cell Division").
 */
export function parseUnitMarker(heading: string): UnitMarker {
  const text = heading.trim()

  // "Unit 3: Photosynthesis" / "Chapter IV - The Cell" / "Module 2 Energy"
  const labelled = new RegExp(
    `^(${KIND_ALT})\\s+(\\d+|[ivxlcdm]+)\\b`,
    'i',
  ).exec(text)
  if (labelled) {
    return {
      name: text,
      number: toNumber(labelled[2]),
      kind: labelled[1].toLowerCase(),
    }
  }

  // "3.2 Cell Division" / "4 Cell Division"
  const bare = /^(\d+)(?:\.(\d+))?\s+\S/.exec(text)
  if (bare) {
    return {
      name: text,
      // Prefer the major component: "4.2" belongs to unit 4.
      number: Number(bare[1]),
      kind: null,
    }
  }

  return { name: text, number: null, kind: null }
}

function toNumber(token: string): number {
  if (/^\d+$/.test(token)) return Number(token)
  const lower = token.toLowerCase()
  if (lower in ROMAN) return ROMAN[lower]
  // Multi-letter romans such as "xiv" are handled by the table above.
  return NaN
}

/**
 * Order markers the way a reader would expect: numbered units in numeric
 * order first, then unnumbered headings in document order.
 */
export function sortUnitMarkers(markers: UnitMarker[]): UnitMarker[] {
  return markers
    .map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const an = a.m.number
      const bn = b.m.number
      if (an !== null && bn !== null && an !== bn) return an - bn
      if (an !== null && bn === null) return -1
      if (an === null && bn !== null) return 1
      return a.i - b.i
    })
    .map((x) => x.m)
}

/** Short human label for a unit, e.g. "Unit 3". */
export function unitLabel(marker: UnitMarker): string {
  if (marker.kind && marker.number !== null) {
    return `${marker.kind} ${marker.number}`
  }
  return marker.name
}
