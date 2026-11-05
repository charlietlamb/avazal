import { slackFileImageId } from "@avazal/slack/canvas-images";
import type { NodeViewConstructor } from "@milkdown/kit/prose/view";
import { retryImageOnError } from "@/chat/image-retry";
import type { DocumentFileHref } from "@/documents/document-html";
import { isPlainClick } from "@/lib/plain-click";

export const slackImageView =
  (fileHref: () => DocumentFileHref): NodeViewConstructor =>
  (node) => {
    const dom = document.createElement("img");
    const src = String(node.attrs.src ?? "");
    const fileId = slackFileImageId(src);
    const thumb = fileId === undefined ? null : fileHref()(fileId, "thumb");
    const stopRetrying = retryImageOnError(dom, thumb ?? src);
    dom.src = thumb ?? src;
    dom.alt = String(node.attrs.alt ?? "");
    dom.loading = "lazy";
    if (node.attrs.title) {
      dom.title = String(node.attrs.title);
    }
    if (fileId !== undefined && fileHref()(fileId, "full") !== null) {
      dom.dataset.slackFile = fileId;
    }
    return { dom, destroy: stopRetrying };
  };

interface ImageClick {
  readonly altKey: boolean;
  readonly button: number;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly target: EventTarget | null;
}

export const slackImageHrefAt = (
  event: ImageClick,
  fileHref: DocumentFileHref
): string | null => {
  const element = event.target as Partial<Element> | null;
  const image =
    typeof element?.closest === "function"
      ? element.closest<HTMLElement>("[data-slack-file]")
      : null;
  const plain = isPlainClick(event);
  const fileId = image?.dataset.slackFile;
  return plain && fileId !== undefined ? fileHref(fileId, "full") : null;
};
