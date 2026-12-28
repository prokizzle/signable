import { z } from "zod";

import type { DraftEditType } from "../draft.js";

/**
 * The model-facing tools that edit a draft: one per `DraftEdit` type. Each is a plain
 * `{ description, inputSchema }`, which is what the AI SDK's `tool()` returns, so pass them
 * straight in: `streamText({ tools: documentToolDefinitions(["campName"]) })`. No `ai` version is
 * pinned. The tools have no `execute`; apply each call on the client with
 * `applyDraftEdit(draft, toDraftEdit(name, input))`.
 *
 * Schemas are loose on purpose (no `.min(1)`), because the model sees them; `applyDraftEdit` does
 * the strict validation.
 */
export function documentToolDefinitions(placeholderKeys: readonly string[] = []) {
  const placeholderHint = placeholderKeys.length
    ? ` Use ${placeholderKeys.map((k) => `{{${k}}}`).join(", ")} for values filled in later.`
    : "";
  return {
    addSection: {
      description: "Add a new section to the document draft.",
      inputSchema: z.object({
        afterSectionId: z.string().optional().describe("Insert after this section id. Omit to append at the end."),
        heading: z.string().describe("Section heading."),
        body: z.string().describe(`Section body as plain text.${placeholderHint}`),
        required: z.boolean().default(true).describe("Whether the signer must acknowledge this section."),
      }),
    },
    updateSection: {
      description: "Change an existing section. Omit a field to keep it.",
      inputSchema: z.object({
        sectionId: z.string().describe("Id of the section to change."),
        heading: z.string().optional().describe("New heading."),
        body: z.string().optional().describe(`New body.${placeholderHint}`),
        required: z.boolean().optional().describe("New required flag."),
      }),
    },
    removeSection: {
      description: "Remove a section from the document draft.",
      inputSchema: z.object({ sectionId: z.string().describe("Id of the section to remove.") }),
    },
    setTitle: {
      description: "Set the document title.",
      inputSchema: z.object({ title: z.string().describe("The new title.") }),
    },
  } satisfies Record<DraftEditType, { description: string; inputSchema: z.ZodType }>;
}

export type DocumentToolDefinitions = ReturnType<typeof documentToolDefinitions>;
