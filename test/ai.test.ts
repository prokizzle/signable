import { type ToolSet, tool } from "ai";
import { describe, expect, it } from "vitest";
import { describeDraft, documentBuilderPrompt, documentToolDefinitions, toDraftEdit } from "../src/ai/index.js";
import { applyDraftEdit, type DraftDocument } from "../src/index.js";

describe("documentToolDefinitions", () => {
  it("is a valid AI SDK ToolSet as-is and through tool()", () => {
    const tools: ToolSet = documentToolDefinitions(["campName"]);
    expect(Object.keys(tools)).toEqual(["addSection", "updateSection", "removeSection", "setTitle"]);
    expect(tool(documentToolDefinitions().setTitle).description).toBe("Set the document title.");
    expect(documentToolDefinitions(["campName"]).addSection.inputSchema.shape.body.description).toContain(
      "{{campName}}",
    );
  });

  it("produces input that applyDraftEdit accepts", () => {
    const draft: DraftDocument = { title: "T", sections: [] };
    const edit = toDraftEdit("addSection", { heading: "H", body: "B" });
    if (!edit) throw new Error("expected an edit");
    expect(applyDraftEdit(draft, edit).sections).toHaveLength(1);
  });
});

describe("prompts", () => {
  it("names placeholders and context", () => {
    const prompt = documentBuilderPrompt({ placeholderKeys: ["campName", "eventYear"], context: "Theme camps." });
    expect(prompt).toContain("`{{campName}}`, `{{eventYear}}`");
    expect(prompt).toContain("Theme camps.");
    expect(prompt).toContain("Never give legal advice");
  });

  it("describes empty and populated drafts", () => {
    expect(describeDraft(null)).toContain("no sections yet");
    const text = describeDraft({
      title: "T",
      sections: [{ id: "s1", heading: "H", body: 'say "hi"', required: false }],
    });
    expect(text).toContain("sectionId: s1");
    expect(text).toContain('"say \\"hi\\""');
    expect(text).toContain("required: no");
  });
});
