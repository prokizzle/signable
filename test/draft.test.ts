import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import { applyDraftEdit, type DraftDocument, SignableError, toDraftEdit } from "../src/index.js";

const draft: DraftDocument = {
  title: "Waiver",
  sections: [
    { id: "a", heading: "A", body: "a", required: true },
    { id: "b", heading: "B", body: "b", required: true },
  ],
};
let n = 0;
const newId = () => `new-${++n}`;

describe("applyDraftEdit", () => {
  it("inserts after a section, or appends when the anchor is missing", () => {
    const after = applyDraftEdit(
      draft,
      { type: "addSection", input: { heading: "X", body: "x", afterSectionId: "a" } },
      { newId },
    );
    expect(after.sections.map((s) => s.id)).toEqual(["a", "new-1", "b"]);
    const appended = applyDraftEdit(
      draft,
      { type: "addSection", input: { heading: "Y", body: "y", afterSectionId: "zz" } },
      { newId },
    );
    expect(appended.sections.map((s) => s.id)).toEqual(["a", "b", "new-2"]);
    expect(appended.sections[2]?.required).toBe(true);
  });

  it("updates only the given fields and never mutates the input", () => {
    const out = applyDraftEdit(draft, { type: "updateSection", input: { sectionId: "b", body: "changed" } });
    expect(out.sections[1]).toEqual({ id: "b", heading: "B", body: "changed", required: true });
    expect(draft.sections[1]?.body).toBe("b");
  });

  it("removes a section and sets the title", () => {
    expect(applyDraftEdit(draft, { type: "removeSection", input: { sectionId: "a" } }).sections).toHaveLength(1);
    expect(applyDraftEdit(draft, { type: "setTitle", input: { title: "  New  " } }).title).toBe("New");
  });

  it("throws SignableError for a missing section and ZodError for blank input", () => {
    expect(() => applyDraftEdit(draft, { type: "removeSection", input: { sectionId: "nope" } })).toThrow(SignableError);
    expect(() => applyDraftEdit(draft, { type: "setTitle", input: { title: "   " } })).toThrow(ZodError);
  });
});

describe("toDraftEdit", () => {
  it("accepts known tool names and rejects others", () => {
    expect(toDraftEdit("setTitle", { title: "T" })).toEqual({ type: "setTitle", input: { title: "T" } });
    expect(toDraftEdit("deleteEverything", {})).toBeNull();
  });
});
