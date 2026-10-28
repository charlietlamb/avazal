import DOMPurify from "dompurify";
import { marked } from "marked";
import { useMemo } from "react";
import { DOCUMENT_PROSE } from "@/documents/document-prose";
import "@/documents/documents.css";

export function DocumentReader({ markdown }: { readonly markdown: string }) {
  const html = useMemo(
    () =>
      typeof window === "undefined"
        ? null
        : DOMPurify.sanitize(marked.parse(markdown, { async: false }), {
            FORBID_TAGS: ["iframe", "style", "form", "script"],
            FORBID_ATTR: ["style"],
            RETURN_DOM_FRAGMENT: true,
          }),
    [markdown]
  );
  return (
    <div
      className={DOCUMENT_PROSE}
      ref={(node) => {
        node?.replaceChildren(html?.cloneNode(true) ?? "");
      }}
    />
  );
}
