import DOMPurify from "dompurify";
import { marked } from "marked";
import { useMemo } from "react";
import { DOCUMENT_PROSE } from "@/documents/document-prose";
import "@/documents/documents.css";

export function DocumentReader({
  markdown,
  omitTitle,
}: {
  readonly markdown: string;
  readonly omitTitle?: string;
}) {
  const html = useMemo(() => {
    if (typeof window === "undefined") {
      return null;
    }
    const fragment = DOMPurify.sanitize(
      marked.parse(markdown, { async: false }),
      {
        FORBID_TAGS: ["iframe", "style", "form", "script"],
        FORBID_ATTR: ["style"],
        RETURN_DOM_FRAGMENT: true,
      }
    );
    const first = fragment.firstElementChild;
    if (
      omitTitle !== undefined &&
      first?.tagName === "H1" &&
      first.textContent.trim() === omitTitle.trim()
    ) {
      first.remove();
    }
    return fragment;
  }, [markdown, omitTitle]);
  return (
    <div
      className={DOCUMENT_PROSE}
      ref={(node) => {
        node?.replaceChildren(html?.cloneNode(true) ?? "");
      }}
    />
  );
}
