// Finding a testimonial's highlighted excerpt inside its full text. Shared by the Studio (the excerpt
// picker in apps/core) and the site (apps/clients/solo themes), so both agree on what counts as a match.

/** Portable Text decorator added to the part of a testimonial that matches its highlighted excerpt. */
export const EXCERPT_HIGHLIGHT_MARK = "excerptHighlight";

/** The parts of a Portable Text block this module reads and writes. Other fields are passed through unchanged. */
export type ExcerptTextBlock = {
  _type: string;
  children?: Array<{ _key: string; text?: string; marks?: string[] }>;
};

// Invisible characters Sanity's preview (stega) mixes into text to link it back to the Studio.
const STEGA_CHARACTERS = /[​-‍⁠-⁤﻿]/;

/**
 * One character in the form used for matching: lower case, with curly quotes and dashes made plain.
 * Returns "" for characters that should be ignored entirely (stega characters).
 */
function matchCharacter(character: string) {
  if (STEGA_CHARACTERS.test(character)) return "";
  if (/\s/.test(character)) return " ";
  if (/[‘’‚‛′`]/.test(character)) return "'";
  if (/[“”„‟″]/.test(character)) return '"';
  if (/[‐‑‒–—―]/.test(character)) return "-";
  return character.toLowerCase();
}

/**
 * Text in matching form, with each matching character's position in the original text.
 * Runs of whitespace count as one space, so line breaks and double spaces don't stop a match.
 */
function toMatchForm(text: string) {
  let normalised = "";
  const positions: number[] = [];
  Array.from(text).reduce((index, character) => {
    const plain = matchCharacter(character);
    if (plain && !(plain === " " && normalised.endsWith(" "))) {
      normalised += plain;
      // One position per UTF-16 unit added, so positions stays in step with normalised (emoji are two units).
      for (let unit = 0; unit < plain.length; unit += 1) positions.push(index + Math.min(unit, character.length - 1));
    }
    return index + character.length;
  }, 0);
  return { normalised, positions };
}

/** The excerpt in matching form, without surrounding whitespace or quote marks. */
function excerptMatchForm(excerpt: string) {
  return toMatchForm(excerpt).normalised.trim().replace(/^["']+|["']+$/g, "").trim();
}

/**
 * Where the excerpt appears in one piece of text, as a [start, end) range of UTF-16 offsets (as String#slice uses),
 * or null. The match ignores capitals, curly versus straight quotes, dash styles, extra whitespace,
 * quote marks round the excerpt and Sanity's invisible preview characters.
 */
export function findExcerptRange(text: string, excerpt: string | undefined): { start: number; end: number } | null {
  const target = excerptMatchForm(excerpt || "");
  if (!target) return null;

  const { normalised, positions } = toMatchForm(text);
  const matchAt = normalised.indexOf(target);
  if (matchAt === -1) return null;

  const start = positions[matchAt];
  const lastIndex = positions[matchAt + target.length - 1];
  if (start === undefined || lastIndex === undefined) return null;
  const end = lastIndex + ((text.codePointAt(lastIndex) ?? 0) > 0xffff ? 2 : 1);
  return { start, end };
}

/** A Portable Text block's text, all spans joined. */
export function blockText(block: ExcerptTextBlock) {
  return (block.children || []).map((child) => child.text || "").join("");
}

/**
 * Finds a testimonial's highlighted excerpt inside its full text and marks it with EXCERPT_HIGHLIGHT_MARK,
 * so a theme can show the testimonial in full with the excerpt highlighted in place. Works across bold or
 * italic text within one paragraph (see findExcerptRange for what else the match ignores). Returns found: false,
 * with the text unchanged, when the excerpt isn't in the full text word for word, e.g. after one of them was
 * edited; themes should then show the excerpt separately so it isn't lost.
 */
export function highlightExcerpt<Block extends ExcerptTextBlock>(
  quote: Block[] | undefined,
  excerpt: string | undefined,
): { blocks: Block[]; found: boolean } {
  const blocks = quote || [];

  for (const [blockIndex, block] of blocks.entries()) {
    if (block._type !== "block" || !block.children?.length) continue;

    const range = findExcerptRange(blockText(block), excerpt);
    if (!range) continue;

    // Split the spans the range touches, adding the highlight mark to the parts inside it.
    let offset = 0;
    const children = block.children.flatMap((child) => {
      const text = child.text || "";
      const from = offset;
      offset += text.length;
      const overlapStart = Math.max(range.start, from) - from;
      const overlapEnd = Math.min(range.end, offset) - from;
      if (overlapStart >= overlapEnd) return [child];

      const marks = child.marks || [];
      return [
        { ...child, _key: `${child._key}-before`, text: text.slice(0, overlapStart) },
        { ...child, _key: `${child._key}-excerpt`, text: text.slice(overlapStart, overlapEnd), marks: [...marks, EXCERPT_HIGHLIGHT_MARK] },
        { ...child, _key: `${child._key}-after`, text: text.slice(overlapEnd) },
      ].filter((part) => part.text);
    });

    return { blocks: blocks.map((other, index) => (index === blockIndex ? { ...block, children } : other)), found: true };
  }

  return { blocks, found: false };
}
