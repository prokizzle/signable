import { describe, expect, it } from "vitest";

import { findPlaceholders, interpolateDocument, interpolateString } from "../src/index.js";

describe("interpolateString", () => {
  it("replaces keys and tolerates inner whitespace", () => {
    expect(interpolateString("{{camp}} in {{ year }}", { camp: "Waffles", year: 2026 })).toBe("Waffles in 2026");
  });

  it("supports dotted keys", () => {
    expect(interpolateString("{{org.name}}", { "org.name": "Acme" })).toBe("Acme");
  });

  it("keeps unknown placeholders by default so typos stay visible", () => {
    expect(interpolateString("Hi {{nmae}}", { name: "Ana" })).toBe("Hi {{nmae}}");
  });

  it("can blank or throw on unknown placeholders", () => {
    expect(interpolateString("Hi {{x}}!", {}, { onMissing: "empty" })).toBe("Hi !");
    expect(() => interpolateString("Hi {{x}}", {}, { onMissing: "throw" })).toThrow("{{x}}");
  });

  it("ignores inherited object keys", () => {
    expect(interpolateString("{{toString}}", {})).toBe("{{toString}}");
  });
});

describe("findPlaceholders", () => {
  it("lists each key once in order of first use", () => {
    expect(findPlaceholders("{{b}} {{a}} {{ b }}")).toEqual(["b", "a"]);
  });
});

describe("interpolateDocument", () => {
  it("replaces in title, headings and bodies, keeps other fields, and does not mutate", () => {
    const doc = {
      title: "{{camp}} waiver",
      category: "liability",
      sections: [{ id: "1", heading: "{{year}}", body: "Join {{camp}}", required: true }],
    };
    const out = interpolateDocument(doc, { camp: "Waffles", year: 2026 });
    expect(out).toEqual({
      title: "Waffles waiver",
      category: "liability",
      sections: [{ id: "1", heading: "2026", body: "Join Waffles", required: true }],
    });
    expect(doc.title).toBe("{{camp}} waiver");
  });
});
