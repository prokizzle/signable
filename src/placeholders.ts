import type { Section } from "./schema.js";

export type PlaceholderValues = Readonly<Record<string, string | number>>;

/**
 * What to do with a `{{key}}` that has no value: keep it as written, replace it with an empty
 * string, or throw. Keeping is the default so a typo stays visible instead of silently vanishing.
 */
export type MissingPlaceholder = "keep" | "empty" | "throw";

export interface InterpolateOptions {
  onMissing?: MissingPlaceholder;
}

// {{key}} or {{ key }}; keys are identifiers, optionally dotted (`{{org.name}}`).
const PLACEHOLDER = /\{\{\s*([A-Za-z_][\w.]*)\s*\}\}/g;

export function interpolateString(text: string, values: PlaceholderValues, options: InterpolateOptions = {}): string {
  const onMissing = options.onMissing ?? "keep";
  return text.replace(PLACEHOLDER, (match, key: string) => {
    const value = Object.hasOwn(values, key) ? values[key] : undefined;
    if (value !== undefined) return String(value);
    if (onMissing === "throw") throw new Error(`No value for placeholder {{${key}}}`);
    return onMissing === "empty" ? "" : match;
  });
}

/** Every placeholder key used in `text`, once each, in order of first use. */
export function findPlaceholders(text: string): string[] {
  return [...new Set(Array.from(text.matchAll(PLACEHOLDER), (m) => m[1] as string))];
}

/**
 * A copy of the document with placeholders replaced in the title and every section heading and
 * body. Other fields pass through unchanged, so it works on extended schemas too.
 */
export function interpolateDocument<T extends { title: string; sections: readonly Section[] }>(
  document: T,
  values: PlaceholderValues,
  options: InterpolateOptions = {},
): T {
  return {
    ...document,
    title: interpolateString(document.title, values, options),
    sections: document.sections.map((section) => ({
      ...section,
      heading: interpolateString(section.heading, values, options),
      body: interpolateString(section.body, values, options),
    })),
  };
}
