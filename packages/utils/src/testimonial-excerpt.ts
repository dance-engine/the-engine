// Finding a testimonial's highlighted excerpt inside its full text. Shared by the Studio (the excerpt
// picker in apps/core) and the site (apps/clients/solo themes), so both agree on what counts as a match.

/** Portable Text decorator added to the part of a testimonial that matches its highlighted excerpt. */
export const EXCERPT_HIGHLIGHT_MARK = "excerptHighlight";

/** The parts of a Portable Text block this module reads and writes. Other fields are passed through unchanged. */
export type ExcerptTextBlock = {
  _type: string;
  children?: Array<{ _key: string; text?: string; marks?: string[] }>;
};

/** Part of one paragraph that matches the excerpt, as a [start, end) range of UTF-16 offsets (as String#slice uses). */
export type ExcerptRange = { paragraph: number; start: number; end: number };

// Invisible characters Sanity's preview (stega) mixes into text to link it back to the Studio.
const STEGA_CHARACTERS = /[​-‍⁠-⁤﻿]/;
// Where an excerpt leaves words out: "…" or three or more full stops.
const ELLIPSIS = /…|\.{3,}/;

/**
 * One character in the form used for matching: letters and numbers in lower case, whitespace and dashes as a
 * space, and "" for everything else (punctuation, quote marks, emoji, stega characters), which is ignored.
 */
function matchCharacter(character: string) {
  if (STEGA_CHARACTERS.test(character)) return "";
  if (/\s/.test(character) || /[-‐‑‒–—―/]/.test(character)) return " ";
  if (/[\p{L}\p{N}]/u.test(character)) return character.toLowerCase();
  return "";
}

/**
 * Paragraphs in matching form, joined by a space, with each matching character's paragraph and position in
 * that paragraph's text (null for the space joining two paragraphs). Runs of spaces count as one.
 */
function toMatchForm(paragraphs: string[]) {
  let normalised = "";
  const positions: Array<{ paragraph: number; index: number } | null> = [];
  const addSpace = (position: { paragraph: number; index: number } | null) => {
    if (normalised === "" || normalised.endsWith(" ")) return;
    normalised += " ";
    positions.push(position);
  };

  paragraphs.forEach((text, paragraph) => {
    if (paragraph > 0) addSpace(null);
    let index = 0;
    for (const character of text) {
      const plain = matchCharacter(character);
      if (plain === " ") addSpace({ paragraph, index });
      else if (plain) {
        normalised += plain;
        // One position per UTF-16 unit added, so positions stays in step with normalised.
        for (let unit = 0; unit < plain.length; unit += 1) positions.push({ paragraph, index });
      }
      index += character.length;
    }
  });
  return { normalised, positions };
}

/** The excerpt's parts (split at any "…") in matching form, without surrounding spaces. */
function excerptParts(excerpt: string) {
  return excerpt
    .split(ELLIPSIS)
    .map((part) => toMatchForm([part]).normalised.trim())
    .filter(Boolean);
}

/** The first place `target` appears in `text` from `from`, starting and ending on word boundaries, or -1. */
function indexOfWords(text: string, target: string, from: number) {
  for (let at = text.indexOf(target, from); at !== -1; at = text.indexOf(target, at + 1)) {
    const before = at === 0 || text[at - 1] === " ";
    const after = at + target.length === text.length || text[at + target.length] === " ";
    if (before && after) return at;
  }
  return -1;
}

/**
 * Where the excerpt appears in the testimonial's paragraphs, as one range per paragraph it touches, or null when
 * it isn't there. The match ignores capitals, punctuation and quote marks, dash styles, extra whitespace and
 * Sanity's invisible preview characters. It can run across paragraphs, and an excerpt that leaves words out
 * with "…" matches each part in turn, so the parts are highlighted and the words between them aren't.
 */
export function findExcerptRanges(paragraphs: string[], excerpt: string | undefined): ExcerptRange[] | null {
  const parts = excerptParts(excerpt || "");
  if (parts.length === 0) return null;

  const { normalised, positions } = toMatchForm(paragraphs);
  const ranges: ExcerptRange[] = [];
  let from = 0;
  for (const part of parts) {
    const at = indexOfWords(normalised, part, from);
    if (at === -1) return null;
    from = at + part.length;

    // The part's letters and numbers, as one range per paragraph from its first to its last (so punctuation
    // between words is highlighted too). Spaces aren't used, so a range never starts or ends on one.
    let current: ExcerptRange | null = null;
    for (let k = at; k < at + part.length; k += 1) {
      const position = positions[k];
      if (!position || normalised[k] === " ") continue;
      const text = paragraphs[position.paragraph] ?? "";
      const end = position.index + ((text.codePointAt(position.index) ?? 0) > 0xffff ? 2 : 1);
      if (current && current.paragraph === position.paragraph) current.end = Math.max(current.end, end);
      else {
        current = { paragraph: position.paragraph, start: position.index, end };
        ranges.push(current);
      }
    }
  }
  return ranges;
}

/** A Portable Text block's text, all spans joined. */
export function blockText(block: ExcerptTextBlock) {
  return (block.children || []).map((child) => child.text || "").join("");
}

/**
 * Finds a testimonial's highlighted excerpt inside its full text and marks it with EXCERPT_HIGHLIGHT_MARK,
 * so a theme can show the testimonial in full with the excerpt highlighted in place. Works across bold or
 * italic text and across paragraphs (see findExcerptRanges for what else the match ignores). Returns
 * found: false, with the text unchanged, when the excerpt's words aren't in the full text, e.g. after one of
 * them was reworded; themes should then show the excerpt separately so it isn't lost.
 */
export function highlightExcerpt<Block extends ExcerptTextBlock>(
  quote: Block[] | undefined,
  excerpt: string | undefined,
): { blocks: Block[]; found: boolean } {
  const blocks = quote || [];
  const isText = (block: Block) => block._type === "block" && Boolean(block.children?.length);
  const ranges = findExcerptRanges(blocks.map((block) => (isText(block) ? blockText(block) : "")), excerpt);
  if (!ranges) return { blocks, found: false };

  const highlighted = blocks.map((block, blockIndex) => {
    const blockRanges = ranges.filter((range) => range.paragraph === blockIndex);
    if (blockRanges.length === 0 || !isText(block)) return block;

    // Split each span where a range starts or ends, adding the highlight mark to the parts inside a range.
    let offset = 0;
    const children = (block.children || []).flatMap((child) => {
      const text = child.text || "";
      const from = offset;
      offset += text.length;
      const cuts = new Set([0, text.length]);
      for (const range of blockRanges) {
        if (range.start > from && range.start < offset) cuts.add(range.start - from);
        if (range.end > from && range.end < offset) cuts.add(range.end - from);
      }
      const points = [...cuts].sort((a, b) => a - b);
      if (points.length === 2 && !blockRanges.some((range) => range.start <= from && range.end >= offset)) return [child];

      const marks = child.marks || [];
      return points.slice(0, -1).flatMap((start, part) => {
        const end = points[part + 1]!;
        const inside = blockRanges.some((range) => range.start <= from + start && range.end >= from + end);
        const piece = text.slice(start, end);
        if (!piece) return [];
        return [{ ...child, _key: `${child._key}-${part}`, text: piece, marks: inside ? [...marks, EXCERPT_HIGHLIGHT_MARK] : marks }];
      });
    });
    return { ...block, children };
  });

  return { blocks: highlighted, found: true };
}
