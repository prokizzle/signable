import { sanitizeDocumentHtml } from "./sanitize.js";

export interface Letterhead {
  readonly name: string;
  readonly legalEntity?: string | null;
  readonly logoUrl?: string | null;
  readonly addressLines?: readonly string[];
  readonly footerText?: string | null;
}

export interface LetterheadSection {
  readonly title: string;
  readonly bodyHtml: string;
  readonly sortOrder: number;
}

export interface RenderLetterheadInput {
  readonly letterhead: Letterhead;
  readonly documentName: string;
  readonly sections: readonly LetterheadSection[];
  /** Include printable signature, name, and date lines. Default true. */
  readonly signatureLines?: boolean;
}

/**
 * A self-contained HTML contract with inline styles: letterhead, title, sorted sections, and
 * printable signature lines in a `signature-section` div (which `stripSignatureSection` removes
 * before a signed PDF is drawn). Section bodies are sanitized; every other value is escaped.
 */
export function renderLetterheadHtml(input: RenderLetterheadInput): string {
  const { letterhead, documentName, sections } = input;
  const sorted = [...sections].sort((a, b) => a.sortOrder - b.sortOrder);
  const addressHtml = (letterhead.addressLines ?? []).map(escapeHtml).join("<br />");

  const logoHtml = letterhead.logoUrl
    ? `<img src="${escapeHtml(letterhead.logoUrl)}" alt="${escapeHtml(letterhead.name)} logo" style="max-height:60px;max-width:200px;margin-bottom:8px;" />`
    : "";

  const sectionsHtml = sorted
    .map(
      (section) => `
      <div style="margin-bottom:24px;">
        <h2 style="font-size:18px;font-weight:700;color:#1a1a1a;margin:0 0 12px 0;padding-bottom:8px;border-bottom:1px solid #e5e5e5;">
          ${escapeHtml(section.title)}
        </h2>
        <div style="font-size:14px;line-height:1.7;color:#333;">
          ${sanitizeDocumentHtml(section.bodyHtml)}
        </div>
      </div>`,
    )
    .join("\n");

  const signatureHtml =
    input.signatureLines === false
      ? ""
      : `<div class="signature-section" style="margin-top:40px;padding-top:24px;border-top:2px solid #333;">
    ${signatureLine("Signature:", 300, 40)}
    ${signatureLine("Legal Name:", 300, 24)}
    ${signatureLine("Date:", 200, 24)}
  </div>`;

  const footerHtml = letterhead.footerText
    ? `<div class="contract-footer" style="margin-top:32px;padding-top:16px;border-top:1px solid #ccc;font-size:12px;color:#666;text-align:center;">${escapeHtml(letterhead.footerText)}</div>`
    : "";

  return `<div style="max-width:800px;margin:0 auto;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#333;line-height:1.6;padding:32px;">
  <div style="margin-bottom:24px;padding-bottom:16px;border-bottom:2px solid #333;">
    ${logoHtml}
    <div style="font-size:20px;font-weight:700;color:#1a1a1a;">${escapeHtml(letterhead.name)}</div>
    ${letterhead.legalEntity ? `<div style="font-size:13px;color:#555;">${escapeHtml(letterhead.legalEntity)}</div>` : ""}
    ${addressHtml ? `<div style="font-size:12px;color:#777;margin-top:4px;">${addressHtml}</div>` : ""}
  </div>
  <h1 style="font-size:24px;font-weight:700;color:#1a1a1a;margin:0 0 24px 0;text-align:center;">
    ${escapeHtml(documentName)}
  </h1>
  ${sectionsHtml}
  ${signatureHtml}
  ${footerHtml}
</div>`;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function signatureLine(label: string, width: number, height: number): string {
  return `<div style="margin-bottom:20px;">
      <div style="font-size:13px;color:#555;margin-bottom:4px;">${label}</div>
      <div style="border-bottom:1px solid #333;width:${width}px;height:${height}px;"></div>
    </div>`;
}
