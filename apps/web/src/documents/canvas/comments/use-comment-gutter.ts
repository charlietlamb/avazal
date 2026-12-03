import type { CanvasCommentThread } from "@avazal/schema/documents/canvas-comments";
import {
  type PointerEvent,
  type RefObject,
  useLayoutEffect,
  useState,
} from "react";
import {
  anchorFor,
  anchorKey,
} from "@/documents/canvas/comments/comment-anchors";

const EDITOR = '[aria-label="Document editor"], [data-document-reader]';
const LISTS = new Set(["UL", "OL"]);

export interface GutterRow {
  readonly element: Element;
  readonly frameWidth: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

export interface GutterMarker {
  readonly row: GutterRow;
  readonly thread: CanvasCommentThread;
}

const NO_MARKERS: readonly GutterMarker[] = [];

const editorOf = (container: HTMLElement) => container.querySelector(EDITOR);

const rowOf = (container: HTMLElement, element: Element): GutterRow => {
  const frame = container.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  return {
    element,
    frameWidth: frame.width,
    top: rect.top - frame.top,
    height: rect.height,
    left: rect.left - frame.left,
    right: rect.right - frame.left,
  };
};

const markersOf = (
  container: HTMLElement,
  threads: readonly CanvasCommentThread[]
): GutterMarker[] => {
  const root = editorOf(container);
  if (root === null) {
    return [];
  }
  const candidates = [...root.children, ...root.querySelectorAll("li")].map(
    (element) => ({ key: anchorKey(element.textContent ?? ""), value: element })
  );
  return threads.flatMap((thread) => {
    const element = anchorFor(thread.text, candidates);
    return element === undefined
      ? []
      : [{ thread, row: rowOf(container, element) }];
  });
};

const spans = (element: Element, y: number) => {
  const rect = element.getBoundingClientRect();
  return y >= rect.top && y < rect.bottom;
};

const blockAt = (root: Element, y: number): Element | undefined => {
  const block = [...root.children].find((child) => spans(child, y));
  if (block === undefined || !LISTS.has(block.tagName)) {
    return block;
  }
  return (
    [...block.querySelectorAll("li")].findLast((item) => spans(item, y)) ??
    block
  );
};

/* Places each thread beside the block Slack anchored it to, and tracks the block under the pointer for "Add comment". */
export function useCommentGutter(
  container: RefObject<HTMLDivElement | null>,
  markdown: string,
  threads: readonly CanvasCommentThread[]
) {
  const [markers, setMarkers] = useState<readonly GutterMarker[]>(NO_MARKERS);
  const [hovered, setHovered] = useState<GutterRow | null>(null);
  useLayoutEffect(() => {
    const element = container.current;
    if (element === null || threads.length === 0) {
      return;
    }
    const measure = () => setMarkers(markersOf(element, threads));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [container, markdown, threads]);
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const root = editorOf(event.currentTarget);
    const block = root === null ? undefined : blockAt(root, event.clientY);
    if (block?.isSameNode(hovered?.element ?? null)) {
      return;
    }
    setHovered(block === undefined ? null : rowOf(event.currentTarget, block));
  };
  return {
    markers: threads.length === 0 ? NO_MARKERS : markers,
    hovered,
    onPointerMove,
    onPointerLeave: () => setHovered(null),
  };
}
