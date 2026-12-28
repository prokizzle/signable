import { z } from "zod";

/** One section of a document. `body` is plain text unless `format` is `"html"`. */
export const sectionSchema = z.object({
  id: z.string().min(1),
  heading: z.string().min(1),
  body: z.string().min(1),
  format: z.enum(["html", "text"]).optional(),
  /** Whether the signer must acknowledge this section. */
  required: z.boolean().default(true),
});

/**
 * A signable document: a title and ordered sections. Extend it for your own fields:
 * `documentSchema.extend({ category: z.string() })`.
 */
export const documentSchema = z.object({
  title: z.string().min(1),
  sections: z.array(sectionSchema).min(1, "A document needs at least one section"),
  /** ISO date the document takes effect. */
  effectiveDate: z.string().optional(),
});

export type Section = z.infer<typeof sectionSchema>;
export type SignableDocument = z.infer<typeof documentSchema>;

/** A document being drafted: like a document, but it may have no sections yet. */
export type DraftDocument = Omit<SignableDocument, "sections"> & { sections: Section[] };

export function parseDocument(data: unknown) {
  return documentSchema.safeParse(data);
}

/** How a signer marked the document. Only `drawn` and `typed` produce a signature image. */
export type SignatureType = "checkbox" | "drawn" | "typed";
