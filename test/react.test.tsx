import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DocumentRenderer, SignaturePad } from "../src/react/index.js";

describe("DocumentRenderer", () => {
  const document = {
    title: "{{camp}} waiver",
    effectiveDate: "2026-08-01T12:00:00Z",
    sections: [
      { id: "1", heading: "Risk", body: "Line 1\nLine 2", required: true },
      { id: "2", heading: "Rules", body: "<p>Ok</p><script>x</script>", format: "html" as const, required: true },
    ],
  };

  it("interpolates, numbers sections and sanitizes HTML", () => {
    const html = renderToStaticMarkup(<DocumentRenderer document={document} values={{ camp: "Waffles" }} />);
    expect(html).toContain("<h1>Waffles waiver</h1>");
    expect(html).toContain("<h2>1. Risk</h2>");
    expect(html).toContain("Effective: August 1, 2026");
    expect(html).toContain("<p>Ok</p>");
    expect(html).not.toContain("<script>");
  });

  it("can hide numbering and the effective date", () => {
    const html = renderToStaticMarkup(
      <DocumentRenderer document={document} numberSections={false} formatEffectiveDate={() => null} />,
    );
    expect(html).toContain("<h2>Risk</h2>");
    expect(html).not.toContain("Effective");
  });
});

describe("SignaturePad", () => {
  it("renders mode buttons, a labelled canvas and a disabled clear button", () => {
    const html = renderToStaticMarkup(<SignaturePad onChange={() => undefined} labels={{ clear: "Reset" }} />);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-label="Signature area"');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Reset<\/button>/);
  });

  it("hides the mode switch when only one mode is offered", () => {
    const html = renderToStaticMarkup(<SignaturePad onChange={() => undefined} modes={["type"]} />);
    expect(html).not.toContain("aria-pressed");
  });
});
