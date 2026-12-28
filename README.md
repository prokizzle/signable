# @prokizzle/signable

Build, render, and e-sign documents in TypeScript:

- **A document schema** of titled sections, with `{{placeholder}}` values filled in when it is shown.
- **Signed PDFs** with [pdf-lib](https://pdf-lib.js.org): HTML contracts, uploaded PDFs, and acknowledgments, flattened with the signature drawn in. Pure JavaScript, so it runs on serverless platforms.
- **An unstyled React signature pad** (draw or type) and a document renderer.
- **AI drafting tools** for the [AI SDK](https://ai-sdk.dev): a model edits the draft through four tool calls, and a pure reducer applies them.

```sh
npm install @prokizzle/signable
```

> **This is not legal advice, and this library is not a compliance product.** It renders documents and records a signature image, a name, and a time. Whether an electronic signature is valid for your document, your signers, and your jurisdiction (ESIGN, UETA, eIDAS, or others) is a question for a lawyer. Keep your own audit trail: who signed, when, from where, and which version of the document.

## Documents and placeholders

```ts
import { documentSchema, interpolateDocument, sanitizeDocumentHtml } from "@prokizzle/signable";

const waiver = documentSchema.parse({
  title: "{{campName}} {{eventYear}} release",
  sections: [
    { id: "risk", heading: "Assumption of risk", body: "I understand that {{campName}} ..." },
    { id: "rules", heading: "Camp rules", body: "<p>Leave no trace.</p>", format: "html" },
  ],
});

const shown = interpolateDocument(waiver, { campName: "Waffle Camp", eventYear: 2026 });
```

An unknown `{{key}}` is kept as written so a typo stays visible. Pass `{ onMissing: "empty" }` or `{ onMissing: "throw" }` to change that. Extend the schema for your own fields: `documentSchema.extend({ category: z.string() })`.

`sanitizeDocumentHtml` keeps text formatting, lists, tables, and relative links. It removes scripts, event handlers, images, styles, and absolute links. `DocumentRenderer` and the PDF functions call it for you.

`renderLetterheadHtml` builds a self-contained HTML contract with a letterhead, sorted sections, and printable signature lines.

## PDFs

```ts
import { pngFromDataUrl, renderDocumentPdf, signHtmlDocument, appendSignaturePage } from "@prokizzle/signable/pdf";

const signer = {
  signaturePng: pngFromDataUrl(dataUrlFromTheSignaturePad),
  legalName: "Ana Lee",
  signedAtLabel: "August 1, 2026, 3:04 PM PDT",
  auditLine: "IP 203.0.113.7",
};

await renderDocumentPdf(shown); // unsigned
await signHtmlDocument({ ...signer, documentName: "Agreement", html: contractHtml });
await appendSignaturePage({ ...signer, documentName: "Lease", sourcePdf: uploadedBytes });
```

| Function | Output |
| --- | --- |
| `renderDocumentPdf(document)` | An unsigned PDF of a document. |
| `signHtmlDocument(input)` | The contract text with the signature block at the bottom of the last page. Pagination leaves room for it. |
| `appendSignaturePage(input)` | An uploaded PDF, form fields flattened, plus a signature page. |
| `signAcknowledgment(input)` | An acknowledgment page and a signature page, for a document that only exists as a link. |
| `stampSignature(input)` | An existing PDF with the signature drawn in the bottom-left of its last page. |

The standard PDF fonts only cover Western European characters. Others, such as emoji, become `?` rather than crashing the render. Format `signedAtLabel` yourself, in the signer's time zone. Bad input throws `SignableError`.

## React

```tsx
import { DocumentRenderer, SignaturePad } from "@prokizzle/signable/react";

<DocumentRenderer document={waiver} values={{ campName: "Waffle Camp", eventYear: 2026 }} />
<SignaturePad defaultName="Ana Lee" onChange={(signature) => setSignature(signature)} />
```

Both components are unstyled. Pass `classNames` to style each element; the active mode button carries `data-active`. `SignaturePad` gives you a PNG data URL and whether it was drawn or typed. `DocumentRenderer` has no state, so it works as a server component.

## AI drafting

The model edits the draft through four tools: `addSection`, `updateSection`, `removeSection`, and `setTitle`. The tools have no `execute`: the client applies each call to its draft with a pure reducer, so the draft never leaves your control.

```ts
// Server route
import { streamText } from "ai";
import { describeDraft, documentBuilderPrompt, documentToolDefinitions } from "@prokizzle/signable/ai";

const keys = ["campName", "eventYear"];
const result = streamText({
  model,
  system: `${documentBuilderPrompt({ documentKind: "waivers", placeholderKeys: keys })}\n\n${describeDraft(draft)}`,
  messages,
  tools: documentToolDefinitions(keys),
});
```

```ts
// Client, in useChat's onToolCall
import { applyDraftEdit, toDraftEdit } from "@prokizzle/signable";

const edit = toDraftEdit(toolCall.toolName, toolCall.input);
if (edit) setDraft((draft) => applyDraftEdit(draft, edit));
```

`applyDraftEdit` validates its input and throws `SignableError` for a section id the draft does not have. Return that as the tool's error output so the model can correct itself.

The tool definitions are plain `{ description, inputSchema }` objects, so this package does not depend on a particular `ai` version.

## License

MIT
