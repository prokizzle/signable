import type { PDFFont } from "pdf-lib";

/**
 * Replace characters the font cannot encode. The 14 standard PDF fonts only cover WinAnsi, so an
 * emoji or a CJK character in a document body would otherwise make pdf-lib throw mid-render.
 */
export function encodableText(text: string, font: PDFFont, replacement = "?"): string {
  const supported = new Set(font.getCharacterSet());
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const code = ch.codePointAt(0) as number;
    out += supported.has(code) || ch === "\n" ? ch : replacement;
  }
  return out;
}

/** Split one token wider than `maxWidth` into pieces that fit, by character (long URLs, ids). */
export function splitLongWord(word: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const out: string[] = [];
  let chunk = "";
  for (const ch of word) {
    const next = chunk + ch;
    if (font.widthOfTextAtSize(next, fontSize) <= maxWidth || !chunk) {
      chunk = next;
    } else {
      out.push(chunk);
      chunk = ch;
    }
  }
  if (chunk) out.push(chunk);
  return out.length > 0 ? out : [""];
}

/** Greedy word wrap to `maxWidth`, breaking words that cannot fit on a line of their own. */
export function wrapWords(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const test = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
      current = test;
      continue;
    }
    if (current) lines.push(current);
    current = "";
    if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
      current = word;
    } else {
      const pieces = splitLongWord(word, font, fontSize, maxWidth);
      lines.push(...pieces.slice(0, -1));
      current = pieces.at(-1) ?? "";
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

/**
 * Wrap plain text into lines, keeping its line breaks. A blank line between paragraphs becomes
 * one empty line in the output.
 */
export function splitBodyIntoLines(plainText: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const block of plainText.split(/\n\s*\n+/)) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    if (lines.length > 0) lines.push("");
    for (const line of trimmed.split("\n")) {
      const sub = line.trim();
      lines.push(...(sub ? wrapWords(sub, font, fontSize, maxWidth) : [""]));
    }
  }
  return lines;
}

export interface PageCapacity {
  /** Lines on page 1 when more pages follow (page 1 also holds the title). */
  first: number;
  /** Lines on a middle page. */
  full: number;
  /** Lines on the last page (it also holds the signature block). */
  last: number;
  /** Lines when one page holds the title, the body, and the signature. */
  only: number;
}

/**
 * Split lines into pages so page 1 leaves room for the title and the last page leaves room for
 * the signature block. Always returns at least one page.
 */
export function paginateLines(lines: readonly string[], capacity: PageCapacity): string[][] {
  const n = lines.length;
  if (n <= capacity.only) return [[...lines]];

  const pages: string[][] = [];
  const firstTake = Math.min(capacity.first, Math.max(1, n - capacity.last));
  pages.push(lines.slice(0, firstTake));
  let i = firstTake;

  while (i < n) {
    const remaining = n - i;
    const chunk = Math.min(capacity.full, remaining - capacity.last);
    if (remaining <= capacity.last || chunk <= 0) {
      pages.push(lines.slice(i));
      break;
    }
    pages.push(lines.slice(i, i + chunk));
    i += chunk;
  }
  return pages;
}
