import {
  type RefCallback,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createLiveRows } from "@/tasks/cells/live-rows";

export function useLiveRows(
  body: unknown,
  onTable: RefCallback<HTMLTableElement>
) {
  const [rows] = useState(createLiveRows);
  const table = useRef<HTMLTableElement | null>(null);
  const ref = useCallback((node: HTMLTableElement | null) => {
    table.current = node;
  }, []);
  useLayoutEffect(() => {
    const node = table.current;
    if (node === null || body === null) {
      return;
    }
    const visible = new Set<string>();
    let pinned: string | undefined;
    const show = () =>
      rows.show(pinned === undefined ? visible : [...visible, pinned]);
    const pin = (target: EventTarget | null) => {
      if (target instanceof Element) {
        pinned = target.closest<HTMLElement>("tr[data-row]")?.dataset.row;
        show();
      }
    };
    const focus = (event: FocusEvent) => pin(event.target);
    const reveal = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") {
        pinned = event.detail;
        show();
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.row;
          if (id !== undefined) {
            if (entry.isIntersecting) {
              visible.add(id);
            } else {
              visible.delete(id);
            }
          }
        }
        show();
      },
      { root: node, rootMargin: "240px 0px" }
    );
    for (const row of node.querySelectorAll<HTMLElement>("tr[data-row]")) {
      observer.observe(row);
    }
    node.addEventListener("focusin", focus);
    node.addEventListener("todo-reveal-row", reveal);
    if (node.contains(document.activeElement)) {
      pin(document.activeElement);
    }
    onTable(node);
    return () => {
      observer.disconnect();
      node.removeEventListener("focusin", focus);
      node.removeEventListener("todo-reveal-row", reveal);
    };
  }, [body, onTable, rows]);
  return { ref, rows };
}
