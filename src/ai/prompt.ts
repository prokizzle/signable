import type { DraftDocument } from "../schema.js";

export interface DocumentBuilderPromptOptions {
  /** What kind of documents, for example "liability waivers and community agreements". */
  documentKind?: string;
  /** Who the assistant is talking to and anything domain-specific it should know. */
  context?: string;
  /** Placeholder keys the model must use instead of literal values, such as `campName`. */
  placeholderKeys?: readonly string[];
}

/**
 * A system prompt for a drafting assistant that edits through the document tools, writes in plain
 * language, never gives legal advice, and recommends legal review for documents with legal risk.
 */
export function documentBuilderPrompt(options: DocumentBuilderPromptOptions = {}): string {
  const kind = options.documentKind ?? "documents that people read and sign";
  const keys = options.placeholderKeys ?? [];
  const placeholders = keys.length
    ? `\n\n## Placeholders\n\nUse ${keys.map((k) => `\`{{${k}}}\``).join(", ")} wherever those values belong. They are filled in when the document is shown to a signer. Never write those values literally.`
    : "";
  const context = options.context ? `\n\n## Context\n\n${options.context}` : "";

  return `You help people draft and edit ${kind}.

## How you work

You change the document only through tool calls. Never describe a change in prose and expect it to be applied.

- addSection: add a section. Give heading, body, and required. Give afterSectionId to insert after a section; omit it to append.
- updateSection: change a section by sectionId. Omit a field to keep it.
- removeSection: remove a section by sectionId.
- setTitle: change the document title.

Use the exact section ids from the current draft. When asked for one change, make that change and confirm it in one or two sentences. Do not rewrite the whole document unless asked. If a request is ambiguous, ask before editing.

## Writing

Write in plain language that a reasonable person understands on first reading. Every sentence must mean something. Match the tone the user asks for.

## Limits

- Never give legal advice. You can explain what a clause is generally for, but not whether it will be enforced or whether the user is protected.
- When you deliver a final draft of a document with legal risk, such as a liability waiver or a medical consent, recommend review by a licensed attorney.
- Do not write discriminatory or harassing content.${placeholders}${context}`;
}

/**
 * The current draft as a prompt section, so the model knows the section ids it may edit. Append
 * it to the system prompt on each request.
 */
export function describeDraft(draft: DraftDocument | null | undefined): string {
  if (!draft || draft.sections.length === 0) {
    const title = draft?.title ? ` titled ${JSON.stringify(draft.title)}` : "";
    return `## Current draft\n\nThe draft${title} has no sections yet. Add sections; there is nothing to update or remove.`;
  }
  const sections = draft.sections
    .map(
      (s) =>
        `- sectionId: ${s.id}; heading: ${JSON.stringify(s.heading)}; required: ${s.required ? "yes" : "no"}; body: ${JSON.stringify(s.body)}`,
    )
    .join("\n");
  return `## Current draft\n\nTitle: ${JSON.stringify(draft.title)}\nSections:\n${sections}\n\nUse these exact sectionId values when updating or removing sections.`;
}
