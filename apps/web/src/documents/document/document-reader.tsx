import { highlightCodeIn } from "@avazal/ui/lib/text/code-highlight";
import { useMemo } from "react";
import { renderDocument } from "@/documents/document/document-html";
import { DOCUMENT_PROSE } from "@/documents/document/document-prose";
import { mountReaderCodeCopies } from "@/documents/editor/code/code-copy";
import { openLinkAt } from "@/documents/editor/editor-links";
import { useDocumentFileHref } from "@/documents/files/use-document-file-href";
import { openSlackTokenOnClick } from "@/documents/slack/slack-token-click";
import { useOpenSlackToken } from "@/documents/slack/use-open-slack-token";
import { useSlackTokenLabels } from "@/documents/slack/use-slack-token-labels";
import {
  openObjectOnClick,
  useOpenObjectLink,
} from "@/objects/use-open-object-link";
import "@/documents/documents.css";

export function DocumentReader({ markdown }: { readonly markdown: string }) {
  const openObject = useOpenObjectLink();
  const openToken = useOpenSlackToken();
  const labels = useSlackTokenLabels();
  const fileHref = useDocumentFileHref();
  const html = useMemo(() => {
    if (typeof window === "undefined") {
      return null;
    }
    return renderDocument(markdown, { fileHref, labels, now: new Date() });
  }, [markdown, labels, fileHref]);
  return (
    <div
      className={DOCUMENT_PROSE}
      ref={(node) => {
        if (node === null) {
          return;
        }
        node.replaceChildren(html?.cloneNode(true) ?? "");
        const unmountCodeCopies = mountReaderCodeCopies(node);
        highlightCodeIn(node);
        const openLink = openObjectOnClick(openObject);
        const clickToken = openSlackTokenOnClick(openToken);
        const click = (event: MouseEvent) => {
          if (clickToken(event) || openLink(event)) {
            return;
          }
          if (openLinkAt(event)) {
            event.preventDefault();
          }
        };
        const key = (event: KeyboardEvent) => {
          if (event.key === "Enter") {
            clickToken({
              altKey: event.altKey,
              button: 0,
              ctrlKey: event.ctrlKey,
              metaKey: event.metaKey,
              shiftKey: event.shiftKey,
              target: event.target,
              preventDefault: () => event.preventDefault(),
            });
          }
        };
        node.addEventListener("click", click);
        node.addEventListener("keydown", key);
        return () => {
          node.removeEventListener("click", click);
          node.removeEventListener("keydown", key);
          unmountCodeCopies();
        };
      }}
    />
  );
}
