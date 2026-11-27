import type { TextRange } from "@/chat/composer/editor/composer-state";

const triggerLeft = (range: TextRange, fallback: number) => {
  if (!range.node.isConnected) {
    return fallback;
  }
  const trigger = range.node.ownerDocument.createRange();
  trigger.setStart(range.node, range.start);
  trigger.setEnd(range.node, Math.min(range.start + 1, range.node.length));
  const [rect] = trigger.getClientRects();
  return rect?.left ?? fallback;
};

export const triggerAnchor = (editor: HTMLElement, range: TextRange) => ({
  contextElement: editor,
  getBoundingClientRect: () => {
    const box = editor.getBoundingClientRect();
    const left = triggerLeft(range, box.left);
    return new DOMRect(left, box.top, 0, box.height);
  },
});
