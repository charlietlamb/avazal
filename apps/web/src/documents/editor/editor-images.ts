import { slackFileImageId } from "@avazal/slack/canvas/canvas-images";
import type { NodeViewConstructor } from "@milkdown/kit/prose/view";
import { retryImageOnError } from "@/chat/media/image-retry";
import type { DocumentFileHref } from "@/documents/document/document-html";
import {
  closestAt,
  isPlainClick,
  type PlainClickEvent,
} from "@/lib/input/plain-click";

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

export const slackImageHrefAt = (
  event: PlainClickEvent,
  fileHref: DocumentFileHref
): string | null => {
  const image = closestAt<HTMLElement>(event.target, "[data-slack-file]");
  const plain = isPlainClick(event);
  const fileId = image?.dataset.slackFile;
  return plain && fileId !== undefined ? fileHref(fileId, "full") : null;
};
