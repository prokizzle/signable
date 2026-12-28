import { describe, expect, it } from "vitest";

import { isFullHtmlDocument, renderLetterheadHtml, sanitizeDocumentHtml, stripSignatureSection } from "../src/index.js";

describe("sanitizeDocumentHtml", () => {
  it("removes scripts, handlers, images and styles", () => {
    const out = sanitizeDocumentHtml(
      '<p onclick="x()" style="color:red">Hi<script>alert(1)</script><img src="x" onerror="y()"></p>',
    );
    expect(out).toBe("<p>Hi</p>");
  });

  it("keeps relative links and drops absolute and protocol-relative ones", () => {
    expect(sanitizeDocumentHtml('<a href="/terms">t</a>')).toBe('<a href="/terms" rel="noopener noreferrer">t</a>');
    expect(sanitizeDocumentHtml('<a href="https://evil.example">t</a>')).toBe("<a>t</a>");
    expect(sanitizeDocumentHtml('<a href="//evil.example">t</a>')).toBe("<a>t</a>");
    expect(sanitizeDocumentHtml('<a href="javascript:alert(1)">t</a>')).toBe("<a>t</a>");
  });
});

describe("isFullHtmlDocument", () => {
  it("detects whole pages", () => {
    expect(isFullHtmlDocument("  <!doctype html><html></html>")).toBe(true);
    expect(isFullHtmlDocument("<html lang='en'>")).toBe(true);
    expect(isFullHtmlDocument("<p>fragment</p>")).toBe(false);
  });
});

describe("stripSignatureSection", () => {
  it("removes the block including nested divs", () => {
    const html = '<p>a</p><div class="x signature-section"><div><div>sig</div></div></div><p>b</p>';
    expect(stripSignatureSection(html)).toBe("<p>a</p><p>b</p>");
  });

  it("returns unbalanced or absent blocks unchanged", () => {
    expect(stripSignatureSection("<p>a</p>")).toBe("<p>a</p>");
    const broken = '<div class="signature-section"><div>';
    expect(stripSignatureSection(broken)).toBe(broken);
  });
});

describe("renderLetterheadHtml", () => {
  const html = renderLetterheadHtml({
    letterhead: { name: "A&B <Camp>", addressLines: ["1 Main St"], footerText: "Thanks" },
    documentName: "Agreement",
    sections: [
      { title: "Second", bodyHtml: "<p>two</p>", sortOrder: 2 },
      { title: "First", bodyHtml: "<p>one</p><script>x</script>", sortOrder: 1 },
    ],
  });

  it("escapes letterhead values and sanitizes bodies", () => {
    expect(html).toContain("A&amp;B &lt;Camp&gt;");
    expect(html).not.toContain("<script>");
  });

  it("sorts sections and includes printable signature lines that strip cleanly", () => {
    expect(html.indexOf("First")).toBeLessThan(html.indexOf("Second"));
    expect(html).toContain("signature-section");
    expect(stripSignatureSection(html)).not.toContain("Legal Name:");
  });
});
