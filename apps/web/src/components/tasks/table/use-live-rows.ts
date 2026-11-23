import type { Task } from "@avazal/schema/tasks/tasks";
import type { DataBlock } from "@avazal/ui/components/tables/data-table";
import {
  type RefCallback,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createLiveRows } from "@/tasks/cells/live-rows";

export function useLiveRows(
  body: readonly DataBlock<Task>[],
  onTable: RefCallback<HTMLTableElement>
) {
  const structure = JSON.stringify(
    body.map((block) => [
      block.key,
      block._tag === "Full" ? [] : block.rows.map((task) => task.id),
    ])
  );
  const [rows] = useState(createLiveRows);
  const table = useRef<HTMLTableElement | null>(null);
  const pinned = useRef<string | undefined>(undefined);
  const ref = useCallback((node: HTMLTableElement | null) => {
    table.current = node;
  }, []);
  useLayoutEffect(() => {
    const node = table.current;
    if (node === null || structure === "") {
      return;
    }
    const visible = new Set<string>();
    const show = () =>
      rows.show(
        pinned.current === undefined ? visible : [...visible, pinned.current]
      );
    const pin = (target: EventTarget | null) => {
      if (target instanceof Element) {
        pinned.current =
          target.closest<HTMLElement>("tr[data-row]")?.dataset.row;
        show();
      }
    };
    const focus = (event: FocusEvent) => pin(event.target);
    const reveal = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") {
        pinned.current = event.detail;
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
    const shells = node.querySelectorAll<HTMLElement>("tr[data-row]");
    for (const row of shells) {
      observer.observe(row);
    }
    node.addEventListener("focusin", focus);
    node.addEventListener("todo-reveal-row", reveal);
    if (node.contains(document.activeElement)) {
      pin(document.activeElement);
    }
    onTable(node);
    const viewport = node.getBoundingClientRect();
    for (const row of shells) {
      const rect = row.getBoundingClientRect();
      const id = row.dataset.row;
      if (
        id !== undefined &&
        rect.bottom >= viewport.top - 240 &&
        rect.top <= viewport.bottom + 240
      ) {
        visible.add(id);
      }
    }
    show();
    return () => {
      observer.disconnect();
      node.removeEventListener("focusin", focus);
      node.removeEventListener("todo-reveal-row", reveal);
    };
  }, [structure, onTable, rows]);
  return { ref, rows, table };
}
