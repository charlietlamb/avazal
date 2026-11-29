import type { Task } from "@avazal/schema/tasks/tasks";
import type { DataBlock } from "@avazal/ui/components/tables/data-table";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import {
  type RefCallback,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { rowSpans } from "@/components/tasks/table/row-spans";

const ROW_PX = 36;
const GROUP_PX = 32;
const HEAD_PX = 32;
const OVERSCAN = 12;

interface Slot {
  readonly key: string;
  readonly size: number;
}

const slotsOf = (body: readonly DataBlock<Task>[]): Slot[] =>
  body.flatMap((block) =>
    block._tag === "Full"
      ? [{ key: `full:${block.key}`, size: ROW_PX }]
      : [
          ...(block._tag === "Group"
            ? [{ key: `group:${block.key}`, size: GROUP_PX }]
            : []),
          ...block.rows.map((task) => ({ key: task.id, size: ROW_PX })),
        ]
  );

const rowIdOf = (target: EventTarget | null) =>
  target instanceof Element
    ? target.closest<HTMLElement>("tr[data-row]")?.dataset.row
    : undefined;

export function useRowWindow(
  body: readonly DataBlock<Task>[],
  selected: string | null,
  created: string | null,
  onTable: RefCallback<HTMLTableElement>
) {
  const slots = slotsOf(body);
  const indexes = new Map(slots.map((slot, index) => [slot.key, index]));
  const table = useRef<HTMLTableElement | null>(null);
  const [held, setHeld] = useState<string | undefined>(undefined);
  const pinned = [selected, held, created].flatMap((id) => {
    const index = id == null ? undefined : indexes.get(id);
    return index === undefined ? [] : [index];
  });
  const virtualizer = useVirtualizer({
    count: slots.length,
    estimateSize: (index) => slots[index]?.size ?? ROW_PX,
    getItemKey: (index) => slots[index]?.key ?? index,
    getScrollElement: () => table.current,
    overscan: OVERSCAN,
    paddingStart: HEAD_PX,
    rangeExtractor: (range) =>
      [...new Set([...defaultRangeExtractor(range), ...pinned])].sort(
        (a, b) => a - b
      ),
  });
  const mounted = new Set(
    virtualizer.getVirtualItems().map((item) => String(item.key))
  );
  const sizeOf = (key: string) =>
    virtualizer.measurementsCache[indexes.get(key) ?? -1]?.size ?? ROW_PX;
  const [node, setNode] = useState<HTMLTableElement | null>(null);
  const ref = useCallback((next: HTMLTableElement | null) => {
    table.current = next;
    setNode(next);
  }, []);
  useLayoutEffect(() => {
    for (const row of table.current?.querySelectorAll("tr[data-index]") ?? []) {
      virtualizer.measureElement(row);
    }
  });
  useLayoutEffect(() => {
    if (node === null) {
      return;
    }
    const focus = (event: FocusEvent) => setHeld(rowIdOf(event.target));
    const reveal = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") {
        const id = event.detail;
        flushSync(() => setHeld(id));
      }
    };
    node.addEventListener("focusin", focus);
    node.addEventListener("todo-reveal-row", reveal);
    onTable(node);
    return () => {
      node.removeEventListener("focusin", focus);
      node.removeEventListener("todo-reveal-row", reveal);
    };
  }, [node, onTable]);
  const createdShown = created !== null && mounted.has(created);
  useLayoutEffect(() => {
    if (created !== null && createdShown) {
      node
        ?.querySelector(`tr[data-row="${CSS.escape(created)}"]`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [created, createdShown, node]);
  return {
    indexOf: (id: string) => String(indexes.get(id)),
    ref,
    table,
    windowRows: (rows: readonly Task[]) =>
      rowSpans(
        rows,
        (task) => task.id,
        (key) => mounted.has(key),
        sizeOf
      ),
  };
}
