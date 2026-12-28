import { interpolateDocument, type PlaceholderValues } from "../placeholders.js";
import { sanitizeDocumentHtml } from "../sanitize.js";
import type { Section } from "../schema.js";

export interface DocumentRendererClassNames {
  root?: string;
  title?: string;
  effectiveDate?: string;
  sections?: string;
  section?: string;
  heading?: string;
  body?: string;
}

export interface DocumentRendererProps {
  document: { title: string; sections: readonly Section[]; effectiveDate?: string };
  /** Values for `{{key}}` placeholders. Omit to render them as written. */
  values?: PlaceholderValues;
  /** Number section headings. Default true, matching `renderDocumentPdf`. */
  numberSections?: boolean;
  /** Formats `effectiveDate`. Default a long US English date. Return null to hide it. */
  formatEffectiveDate?: (date: Date) => string | null;
  classNames?: DocumentRendererClassNames;
}

const defaultFormat = (date: Date) => date.toLocaleDateString("en-US", { dateStyle: "long" });

/**
 * Semantic, unstyled markup for a document: `article > h1, section > h2`. HTML bodies are
 * sanitized before rendering; text bodies keep their line breaks via `white-space: pre-wrap`.
 * A server component: it has no state or effects.
 */
export function DocumentRenderer({
  document,
  values,
  numberSections = true,
  formatEffectiveDate = defaultFormat,
  classNames = {},
}: DocumentRendererProps) {
  const doc = values ? interpolateDocument(document, values) : document;
  const effective = doc.effectiveDate ? new Date(doc.effectiveDate) : null;
  const effectiveLabel = effective && !Number.isNaN(effective.getTime()) ? formatEffectiveDate(effective) : null;

  return (
    <article className={classNames.root}>
      <h1 className={classNames.title}>{doc.title}</h1>
      {effectiveLabel && <p className={classNames.effectiveDate}>Effective: {effectiveLabel}</p>}
      <div className={classNames.sections}>
        {doc.sections.map((section, index) => (
          <section key={section.id} className={classNames.section}>
            <h2 className={classNames.heading}>
              {numberSections ? `${index + 1}. ${section.heading}` : section.heading}
            </h2>
            {section.format === "html" ? (
              <div
                className={classNames.body}
                // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitizeDocumentHtml strips scripts, handlers and absolute links.
                dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(section.body) }}
              />
            ) : (
              <div className={classNames.body} style={{ whiteSpace: "pre-wrap" }}>
                {section.body}
              </div>
            )}
          </section>
        ))}
      </div>
    </article>
  );
}
