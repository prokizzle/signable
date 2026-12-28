import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { SignableError } from "../src/index.js";
import {
  appendSignaturePage,
  encodableText,
  paginateLines,
  pngFromDataUrl,
  renderDocumentPdf,
  signAcknowledgment,
  signHtmlDocument,
  stampSignature,
  wrapWords,
} from "../src/pdf/index.js";

// A 1x1 transparent PNG.
const PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const png = pngFromDataUrl(PNG_DATA_URL);
const signer = {
  signaturePng: png,
  legalName: "Ana Lee",
  signedAtLabel: "August 1, 2026",
  auditLine: "IP 203.0.113.7",
};

const pageCount = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPageCount();

describe("layout", async () => {
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);

  it("wraps words and breaks tokens wider than a line", () => {
    const lines = wrapWords(`short ${"x".repeat(200)} end`, font, 10, 100);
    expect(lines.length).toBeGreaterThan(3);
    for (const line of lines) expect(font.widthOfTextAtSize(line, 10)).toBeLessThanOrEqual(100);
  });

  it("replaces characters a standard font cannot encode", () => {
    expect(encodableText("ok 🔥 漢", font)).toBe("ok ? ?");
  });

  it("paginates with room for the title and the signature", () => {
    const lines = Array.from({ length: 25 }, (_, i) => String(i));
    const pages = paginateLines(lines, { first: 8, full: 10, last: 6, only: 4 });
    expect(pages.flat()).toEqual(lines);
    expect(pages[0]).toHaveLength(8);
    expect(pages.at(-1)?.length).toBeLessThanOrEqual(6);
    expect(paginateLines([], { first: 1, full: 1, last: 1, only: 1 })).toEqual([[]]);
  });
});

describe("pngFromDataUrl", () => {
  it("rejects other URLs", () => {
    expect(() => pngFromDataUrl("data:image/jpeg;base64,AAAA")).toThrow(SignableError);
  });
});

describe("renderDocumentPdf", () => {
  it("renders text and HTML sections, spilling onto more pages", async () => {
    const bytes = await renderDocumentPdf({
      title: "Waiver 🔥",
      sections: [
        { id: "1", heading: "Text", body: "Line one.\n\nLine two. ".repeat(200), required: true },
        { id: "2", heading: "HTML", body: "<p>Para</p><ul><li>item</li></ul>", format: "html", required: true },
      ],
    });
    expect(await pageCount(bytes)).toBeGreaterThan(1);
  });
});

describe("signing", () => {
  it("signs an HTML contract on the last content page", async () => {
    const short = await signHtmlDocument({ ...signer, documentName: "Agreement", html: "<p>Short.</p>" });
    expect(await pageCount(short)).toBe(1);
    const long = await signHtmlDocument({
      ...signer,
      documentName: "Agreement",
      html: "<p>Long text.</p>".repeat(400),
    });
    expect(await pageCount(long)).toBeGreaterThan(1);
  });

  it("appends a signature page to an uploaded PDF", async () => {
    const source = await PDFDocument.create();
    source.addPage();
    source.addPage();
    const out = await appendSignaturePage({ ...signer, documentName: "Upload", sourcePdf: await source.save() });
    expect(await pageCount(out)).toBe(3);
  });

  it("refuses a file that is not a PDF", async () => {
    await expect(
      appendSignaturePage({ ...signer, documentName: "x", sourcePdf: new TextEncoder().encode("nope") }),
    ).rejects.toThrow(SignableError);
  });

  it("refuses a signature that is not a PNG", async () => {
    await expect(
      signHtmlDocument({ ...signer, signaturePng: new Uint8Array([1, 2, 3]), documentName: "x", html: "<p>x</p>" }),
    ).rejects.toThrow(SignableError);
  });

  it("builds an acknowledgment record and stamps an existing PDF, with or without an image", async () => {
    const ack = await signAcknowledgment({ ...signer, documentName: "Link", referenceUrl: "https://example.com/doc" });
    expect(await pageCount(ack)).toBe(2);
    const rendered = await renderDocumentPdf({
      title: "T",
      sections: [{ id: "1", heading: "H", body: "b", required: true }],
    });
    const stamped = await stampSignature({ legalName: "Ana", signedAtLabel: "today", sourcePdf: rendered });
    expect(await pageCount(stamped)).toBe(1);
  });
});
