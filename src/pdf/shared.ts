import { convert } from "html-to-text";
import { type PDFDocument, type PDFImage, rgb } from "pdf-lib";

import { SignableError } from "../errors.js";
import { sanitizeDocumentHtml } from "../sanitize.js";

export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;
export const MARGIN = 50;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
export const INK = rgb(0.1, 0.1, 0.1);
export const MUTED = rgb(0.35, 0.35, 0.35);

/** The signer's details drawn into a signed PDF. */
export interface Signer {
  /** PNG bytes of the drawn or typed signature. Omit for a checkbox acceptance. */
  signaturePng?: Uint8Array;
  legalName: string;
  /** Human-readable signing time, already formatted for the signer's locale and time zone. */
  signedAtLabel: string;
  /** Extra audit line under the signature, for example `IP 203.0.113.7`. */
  auditLine?: string;
}

/** Decode a `data:image/png;base64,...` URL, such as `SignaturePad` produces, to PNG bytes. */
export function pngFromDataUrl(dataUrl: string): Uint8Array {
  const match = /^data:image\/png;base64,(.+)$/i.exec(dataUrl.trim());
  if (!match?.[1]) throw new SignableError("Expected a data:image/png;base64 URL");
  // atob, not Buffer, so this also runs in the browser.
  return Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0));
}

export async function embedSignature(pdf: PDFDocument, png: Uint8Array | undefined): Promise<PDFImage | null> {
  if (!png) return null;
  try {
    // pdf-lib checks instanceof Uint8Array; a Node Buffer from another realm can fail that.
    return await pdf.embedPng(Uint8Array.from(png));
  } catch (cause) {
    throw new SignableError("The signature image is not a valid PNG.", { cause });
  }
}

/** Sanitize HTML, then flatten it to text with paragraph breaks. Link targets are dropped. */
export function htmlToPlainText(html: string): string {
  return convert(sanitizeDocumentHtml(html), {
    wordwrap: false,
    preserveNewlines: true,
    selectors: [{ selector: "a", options: { ignoreHref: true } }],
  });
}

export function scaleToFit(
  image: { width: number; height: number },
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
  return { width: image.width * scale, height: image.height * scale };
}
