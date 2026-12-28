import { z } from "zod";

import { SignableError } from "./errors.js";
import type { DraftDocument, Section } from "./schema.js";

const text = z.string().trim().min(1);

export const addSectionInput = z.object({
  heading: text,
  body: text,
  required: z.boolean().default(true),
  /** Insert after this section. Omitted, or not found: append at the end. */
  afterSectionId: z.string().optional(),
});

export const updateSectionInput = z.object({
  sectionId: z.string().min(1),
  heading: text.optional(),
  body: text.optional(),
  required: z.boolean().optional(),
});

export const removeSectionInput = z.object({ sectionId: z.string().min(1) });

export const setTitleInput = z.object({ title: text });

/** An edit to a draft. The AI tools in `@prokizzle/signable/ai` produce exactly these. */
export type DraftEdit =
  | { type: "addSection"; input: z.input<typeof addSectionInput> }
  | { type: "updateSection"; input: z.input<typeof updateSectionInput> }
  | { type: "removeSection"; input: z.input<typeof removeSectionInput> }
  | { type: "setTitle"; input: z.input<typeof setTitleInput> };

export type DraftEditType = DraftEdit["type"];

export const DRAFT_EDIT_TYPES: readonly DraftEditType[] = ["addSection", "updateSection", "removeSection", "setTitle"];

export interface ApplyDraftEditOptions {
  /** Id for a new section. Default `crypto.randomUUID()`. */
  newId?: () => string;
}

/**
 * Apply one edit and return a new draft; the input is never changed. Input is validated, so an
 * edit straight from a model is safe to pass. Throws `SignableError` when the edit names a section
 * the draft does not have, and a `ZodError` when the input is malformed.
 */
export function applyDraftEdit<T extends DraftDocument>(
  draft: T,
  edit: DraftEdit,
  options: ApplyDraftEditOptions = {},
): T {
  switch (edit.type) {
    case "addSection": {
      const input = addSectionInput.parse(edit.input);
      const section: Section = {
        id: (options.newId ?? (() => crypto.randomUUID()))(),
        heading: input.heading,
        body: input.body,
        required: input.required,
      };
      const index = input.afterSectionId ? draft.sections.findIndex((s) => s.id === input.afterSectionId) : -1;
      const sections =
        index >= 0
          ? [...draft.sections.slice(0, index + 1), section, ...draft.sections.slice(index + 1)]
          : [...draft.sections, section];
      return { ...draft, sections };
    }
    case "updateSection": {
      const input = updateSectionInput.parse(edit.input);
      assertSection(draft, input.sectionId);
      return {
        ...draft,
        sections: draft.sections.map((s) =>
          s.id === input.sectionId
            ? {
                ...s,
                heading: input.heading ?? s.heading,
                body: input.body ?? s.body,
                required: input.required ?? s.required,
              }
            : s,
        ),
      };
    }
    case "removeSection": {
      const { sectionId } = removeSectionInput.parse(edit.input);
      assertSection(draft, sectionId);
      return { ...draft, sections: draft.sections.filter((s) => s.id !== sectionId) };
    }
    case "setTitle":
      return { ...draft, title: setTitleInput.parse(edit.input).title };
  }
}

/** Narrow an untyped `{ name, input }` pair, such as a model's tool call, to a `DraftEdit`. */
export function toDraftEdit(type: string, input: unknown): DraftEdit | null {
  if (!(DRAFT_EDIT_TYPES as readonly string[]).includes(type)) return null;
  return { type, input: (input ?? {}) as never } as DraftEdit;
}

function assertSection(draft: DraftDocument, sectionId: string): void {
  if (!draft.sections.some((s) => s.id === sectionId)) {
    throw new SignableError(`No section with id "${sectionId}"`);
  }
}
