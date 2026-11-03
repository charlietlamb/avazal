import { highlightCodeIn } from "@avazal/ui/lib/code-highlight";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { useMemo } from "react";
import { DOCUMENT_PROSE } from "@/documents/document-prose";
import {
  openObjectOnClick,
  useOpenObjectLink,
} from "@/objects/use-open-object-link";
import "@/documents/documents.css";

export function DocumentReader({ markdown }: { readonly markdown: string }) {
  const openObject = useOpenObjectLink();
  const html = useMemo(() => {
    if (typeof window === "undefined") {
      return null;
    }
    return DOMPurify.sanitize(marked.parse(markdown, { async: false }), {
      FORBID_TAGS: ["iframe", "style", "form", "script"],
      FORBID_ATTR: ["style"],
      RETURN_DOM_FRAGMENT: true,
    });
  }, [markdown]);
  return (
    <div
      className={DOCUMENT_PROSE}
      ref={(node) => {
        if (node === null) {
          return;
        }
        node.replaceChildren(html?.cloneNode(true) ?? "");
        highlightCodeIn(node);
        const openLink = openObjectOnClick(openObject);
        node.addEventListener("click", openLink);
        return () => node.removeEventListener("click", openLink);
      }}
    />
  );
}
