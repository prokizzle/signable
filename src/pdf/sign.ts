import { PDFDocument, type PDFFont, type PDFImage, type PDFPage, StandardFonts } from "pdf-lib";

import { SignableError } from "../errors.js";
import { stripSignatureSection } from "../sanitize.js";
import { encodableText, paginateLines, splitBodyIntoLines, wrapWords } from "./layout.js";
import {
  CONTENT_WIDTH,
  embedSignature,
  htmlToPlainText,
  INK,
  MARGIN,
  MUTED,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  type Signer,
  scaleToFit,
} from "./shared.js";

const TITLE_SIZE = 14;
const TITLE_BLOCK = TITLE_SIZE + 16;
const BODY_SIZE = 10;
const LINE_HEIGHT = 13;
const LABEL_SIZE = 10;
const AUDIT_SIZE = 8;
const SIG_GAP = 8;
const SIG_MAX_HEIGHT = 120;
const GAP_BEFORE_SIGNATURE = 16;

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

async function embedFonts(pdf: PDFDocument): Promise<Fonts> {
  return {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };
}

export interface SignHtmlInput extends Signer {
  documentName: string;
  /** Contract HTML. A `signature-section` div is removed; the real signature replaces it. */
  html: string;
}

/**
 * A flattened signed PDF of an HTML contract: the title, the body as text, and the signature block
 * anchored to the bottom of the last page. Pagination reserves the block's height, so the body
 * never runs underneath it.
 */
export async function signHtmlDocument(input: SignHtmlInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const fonts = await embedFonts(pdf);
  const image = await embedSignature(pdf, input.signaturePng);
  const imageSize = image ? scaleToFit(image, CONTENT_WIDTH, SIG_MAX_HEIGHT) : { width: 0, height: 0 };
  const reserved = signatureBlockHeight(imageSize.height, Boolean(input.auditLine)) + GAP_BEFORE_SIGNATURE;

  const usable = PAGE_HEIGHT - 2 * MARGIN;
  const linesIn = (height: number) => Math.max(1, Math.floor(height / LINE_HEIGHT));
  const plain = htmlToPlainText(stripSignatureSection(input.html));
  const lines = splitBodyIntoLines(encodableText(plain, fonts.regular), fonts.regular, BODY_SIZE, CONTENT_WIDTH);
  const pages = paginateLines(lines, {
    first: linesIn(usable - TITLE_BLOCK),
    full: linesIn(usable),
    last: linesIn(usable - reserved),
    only: linesIn(usable - TITLE_BLOCK - reserved),
  });

  const title = encodableText(input.documentName, fonts.bold);
  pages.forEach((pageLines, index) => {
    const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    let y = PAGE_HEIGHT - MARGIN;
    if (index === 0) {
      page.drawText(title, { x: MARGIN, y: y - TITLE_SIZE, size: TITLE_SIZE, font: fonts.bold, color: INK });
      y -= TITLE_BLOCK;
    }
    for (const line of pageLines) {
      if (line) page.drawText(line, { x: MARGIN, y: y - BODY_SIZE, size: BODY_SIZE, font: fonts.regular, color: INK });
      y -= LINE_HEIGHT;
    }
    if (index === pages.length - 1) drawSignatureBlock(page, fonts, image, imageSize, input);
  });

  return pdf.save();
}

export interface AppendSignaturePageInput extends Signer {
  documentName: string;
  /** The uploaded PDF the signature applies to. */
  sourcePdf: Uint8Array;
  /** Line under the heading on the signature page. */
  note?: string;
}

/**
 * The source PDF with its form fields flattened and a signature page appended. Throws
 * `SignableError` for a PDF that cannot be read, including an encrypted one.
 */
export async function appendSignaturePage(input: AppendSignaturePageInput): Promise<Uint8Array> {
  let pdf: PDFDocument;
  try {
    pdf = await PDFDocument.load(Uint8Array.from(input.sourcePdf), { updateMetadata: false });
  } catch (cause) {
    throw new SignableError("The document could not be read as a PDF. It may be encrypted or damaged.", { cause });
  }
  // A PDF without a form has nothing to flatten; that is not an error.
  if (pdf.getForm().getFields().length > 0) pdf.getForm().flatten();

  await addSignaturePage(pdf, {
    ...input,
    note: input.note ?? "The previous pages show the document on file. The signature below applies to that document.",
  });
  return pdf.save();
}

export interface AcknowledgmentInput extends Signer {
  documentName: string;
  /** Where the full document can be read, printed on the record. */
  referenceUrl?: string;
  /** A sentence describing what was accepted. */
  statement?: string;
}

/**
 * A two-page record for a document that has no PDF or HTML to sign, such as an external link: an
 * acknowledgment page, then a signature page.
 */
export async function signAcknowledgment(input: AcknowledgmentInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const fonts = await embedFonts(pdf);
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const text = (value: string, size: number, font: PDFFont, gap: number) => {
    for (const line of wrapWords(encodableText(value, font), font, size, CONTENT_WIDTH)) {
      page.drawText(line, { x: MARGIN, y: y - size, size, font, color: INK });
      y -= size + 4;
    }
    y -= gap;
  };

  text("Signed document acknowledgment", TITLE_SIZE, fonts.bold, 12);
  text(`Document: ${input.documentName}`, 11, fonts.regular, 12);
  if (input.statement) text(input.statement, 10, fonts.regular, 12);
  if (input.referenceUrl) {
    text("Full document:", 10, fonts.regular, 0);
    text(input.referenceUrl, 9, fonts.regular, 12);
  }

  await addSignaturePage(pdf, input);
  return pdf.save();
}

export interface StampSignatureInput extends Signer {
  sourcePdf: Uint8Array;
}

/**
 * Draw the signature, a signature line, the name, and the audit line in the bottom-left of the
 * last page of an existing PDF, such as one from `renderDocumentPdf`. Nothing is moved, so leave
 * about 180pt free at the bottom of the last page.
 */
export async function stampSignature(input: StampSignatureInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(Uint8Array.from(input.sourcePdf));
  const pages = pdf.getPages();
  const page = pages.at(-1);
  if (!page) throw new SignableError("The PDF has no pages to sign.");

  const fonts = await embedFonts(pdf);
  const image = await embedSignature(pdf, input.signaturePng);
  const imageSize = image ? scaleToFit(image, 200, 60) : { width: 0, height: 0 };
  drawSignatureBlock(page, fonts, image, imageSize, input);
  return pdf.save();
}

/** Height of the block `drawSignatureBlock` draws, from the bottom margin up. */
function signatureBlockHeight(imageHeight: number, hasAudit: boolean): number {
  const audit = hasAudit ? AUDIT_SIZE + 6 : 0;
  return audit + LABEL_SIZE + SIG_GAP + 4 + imageHeight + SIG_GAP + LABEL_SIZE + 6;
}

/** Bottom-up: audit line, date, signature image, legal name. Anchored to the bottom margin. */
function drawSignatureBlock(
  page: PDFPage,
  fonts: Fonts,
  image: PDFImage | null,
  size: { width: number; height: number },
  signer: Signer,
): void {
  let y = MARGIN;
  if (signer.auditLine) {
    const audit = encodableText(signer.auditLine, fonts.regular);
    page.drawText(audit, { x: MARGIN, y, size: AUDIT_SIZE, font: fonts.regular, color: MUTED });
    y += AUDIT_SIZE + 6;
  }
  const date = encodableText(`Date: ${signer.signedAtLabel}`, fonts.regular);
  page.drawText(date, { x: MARGIN, y, size: LABEL_SIZE, font: fonts.regular, color: INK });
  y += LABEL_SIZE + SIG_GAP;

  page.drawLine({
    start: { x: MARGIN, y: y - 2 },
    end: { x: MARGIN + 250, y: y - 2 },
    thickness: 0.75,
    color: INK,
  });
  y += 4;
  if (image) page.drawImage(image, { x: MARGIN, y, width: size.width, height: size.height });
  y += size.height + SIG_GAP;

  const name = encodableText(`Legal name: ${signer.legalName}`, fonts.bold);
  page.drawText(name, { x: MARGIN, y, size: LABEL_SIZE, font: fonts.bold, color: INK });
}

async function addSignaturePage(
  pdf: PDFDocument,
  input: Signer & { documentName: string; note?: string },
): Promise<void> {
  const fonts = await embedFonts(pdf);
  const image = await embedSignature(pdf, input.signaturePng);
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const line = (value: string, size: number, font: PDFFont, color = INK, gap = 8) => {
    for (const wrapped of wrapWords(encodableText(value, font), font, size, CONTENT_WIDTH)) {
      page.drawText(wrapped, { x: MARGIN, y: y - size, size, font, color });
      y -= size + 4;
    }
    y -= gap;
  };

  line("Electronic signature", TITLE_SIZE, fonts.bold);
  if (input.note) line(input.note, 9, fonts.regular, MUTED, 10);
  line(`Document: ${input.documentName}`, 10, fonts.regular);
  line(`Legal name: ${input.legalName}`, 10, fonts.regular);
  line(`Date: ${input.signedAtLabel}`, 10, fonts.regular);
  if (input.auditLine) line(input.auditLine, AUDIT_SIZE, fonts.regular, MUTED);
  y -= 8;
  if (image) {
    const size = scaleToFit(image, CONTENT_WIDTH, SIG_MAX_HEIGHT);
    page.drawImage(image, { x: MARGIN, y: y - size.height, width: size.width, height: size.height });
  }
}
