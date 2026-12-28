import { PDFDocument, StandardFonts } from "pdf-lib";

import type { Section } from "../schema.js";
import { encodableText, splitBodyIntoLines, wrapWords } from "./layout.js";
import { CONTENT_WIDTH, htmlToPlainText, INK, MARGIN, PAGE_HEIGHT, PAGE_WIDTH } from "./shared.js";

const TITLE_SIZE = 20;
const HEADING_SIZE = 13;
const BODY_SIZE = 11;
const LINE_HEIGHT = 15;

export interface RenderDocumentOptions {
  /** Number section headings `1.`, `2.`, ... Default true, matching `DocumentRenderer`. */
  numberSections?: boolean;
}

/**
 * Render a document to an unsigned US Letter PDF: the title, then each section's heading and body.
 * HTML bodies are sanitized and flattened to text. Interpolate placeholders before calling.
 */
export async function renderDocumentPdf(
  document: { title: string; sections: readonly Section[] },
  options: RenderDocumentOptions = {},
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;
  const ensureRoom = (height: number) => {
    if (y - height < MARGIN) {
      page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
    }
  };

  for (const line of wrapWords(encodableText(document.title, bold), bold, TITLE_SIZE, CONTENT_WIDTH)) {
    ensureRoom(TITLE_SIZE + 6);
    page.drawText(line, { x: MARGIN, y: y - TITLE_SIZE, size: TITLE_SIZE, font: bold, color: INK });
    y -= TITLE_SIZE + 6;
  }
  y -= 14;

  document.sections.forEach((section, index) => {
    const heading = options.numberSections === false ? section.heading : `${index + 1}. ${section.heading}`;
    const headingLines = wrapWords(encodableText(heading, bold), bold, HEADING_SIZE, CONTENT_WIDTH);
    // Keep a heading with at least two lines of its body.
    ensureRoom(headingLines.length * (HEADING_SIZE + 5) + 2 * LINE_HEIGHT);
    for (const line of headingLines) {
      page.drawText(line, { x: MARGIN, y: y - HEADING_SIZE, size: HEADING_SIZE, font: bold, color: INK });
      y -= HEADING_SIZE + 5;
    }
    y -= 4;

    const plain = section.format === "html" ? htmlToPlainText(section.body) : section.body;
    for (const line of splitBodyIntoLines(encodableText(plain, font), font, BODY_SIZE, CONTENT_WIDTH)) {
      ensureRoom(LINE_HEIGHT);
      if (line) page.drawText(line, { x: MARGIN, y: y - BODY_SIZE, size: BODY_SIZE, font, color: INK });
      y -= LINE_HEIGHT;
    }
    y -= 14;
  });

  return pdf.save();
}
