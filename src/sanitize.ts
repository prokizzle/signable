import sanitizeHtml from "sanitize-html";

const SAFE_RELATIVE_HREF_PREFIXES = ["/", "./", "../", "#", "?"] as const;

// Document bodies are text formatting only: no images, scripts, styles, event handlers, or
// absolute links. Links survive only when they are relative, so a pasted contract cannot send a
// signer to another site.
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "a",
    "blockquote",
    "br",
    "em",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "li",
    "ol",
    "p",
    "strong",
    "table",
    "tbody",
    "td",
    "th",
    "thead",
    "tr",
    "ul",
  ],
  allowedAttributes: {
    a: ["href", "rel"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan"],
  },
  allowedSchemes: [],
  allowProtocolRelative: false,
  transformTags: {
    a: (_tagName, attribs) => {
      const href = attribs.href?.trim();
      const safe: Record<string, string> = {};
      if (href && isSafeRelativeHref(href)) {
        safe.href = href;
        safe.rel = "noopener noreferrer";
      }
      return { tagName: "a", attribs: safe };
    },
  },
};

/** Reduce HTML to the formatting a document body may use. Safe to render with innerHTML. */
export function sanitizeDocumentHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS);
}

/** True for a whole HTML page (DOCTYPE or `<html>` root) rather than a body fragment. */
export function isFullHtmlDocument(html: string): boolean {
  const trimmed = html.trimStart();
  return /^<!DOCTYPE/i.test(trimmed) || /^<\s*html[\s>]/i.test(trimmed);
}

/**
 * Remove the first `<div class="signature-section">` block, nested divs included. Signed PDFs draw
 * the real signature themselves, so the printable placeholder lines would otherwise appear twice.
 * Returns the input unchanged when there is no such block or its divs do not balance.
 */
export function stripSignatureSection(html: string): string {
  const open = /<div[^>]*\bsignature-section\b[^>]*>/i.exec(html);
  if (!open) return html;

  const start = open.index;
  let depth = 1;
  let i = start + open[0].length;
  const divOpen = /<div\b[^>]*>/gi;
  const divClose = /<\/div>/gi;

  while (i < html.length && depth > 0) {
    divOpen.lastIndex = i;
    divClose.lastIndex = i;
    const nextOpen = divOpen.exec(html);
    const nextClose = divClose.exec(html);
    if (!nextClose) return html;
    if (nextOpen && nextOpen.index < nextClose.index) {
      depth++;
      i = nextOpen.index + nextOpen[0].length;
    } else {
      depth--;
      i = nextClose.index + nextClose[0].length;
    }
  }
  return html.slice(0, start) + html.slice(i);
}

function isSafeRelativeHref(href: string): boolean {
  if (href.startsWith("//")) return false;
  return SAFE_RELATIVE_HREF_PREFIXES.some((prefix) => href.startsWith(prefix));
}
