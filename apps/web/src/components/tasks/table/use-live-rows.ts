import {
  type RefCallback,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  createLiveRows,
  type LiveRows,
  trackLiveRows,
} from "@/tasks/cells/live-rows";

const OVERSCAN = 240;

const reveal = (table: HTMLTableElement, rows: LiveRows) => {
  const view = table.getBoundingClientRect();
  const ids: string[] = [];
  for (const row of table.querySelectorAll<HTMLElement>("tr[data-row]")) {
    const { bottom, top } = row.getBoundingClientRect();
    const id = row.dataset.row;
    const near = bottom >= view.top - OVERSCAN && top <= view.bottom + OVERSCAN;
    if (id !== undefined && (near || row.contains(document.activeElement))) {
      ids.push(id);
    }
  }
  rows.show(ids);
};

export function useLiveRows(
  body: unknown,
  onTable: RefCallback<HTMLTableElement>
) {
  const [rows] = useState(createLiveRows);
  const table = useRef<HTMLTableElement | null>(null);
  const ref = useCallback(
    (node: HTMLTableElement | null) => {
      table.current = node;
      onTable(node);
    },
    [onTable]
  );
  useLayoutEffect(() => {
    if (body !== null && table.current !== null) {
      reveal(table.current, rows);
    }
  }, [body, rows]);
  useEffect(() => {
    const node = table.current;
    if (node === null) {
      return;
    }
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => reveal(node, rows));
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(node);
    node.addEventListener("scroll", schedule, { passive: true });
    const untrack = trackLiveRows(rows);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      node.removeEventListener("scroll", schedule);
      untrack();
    };
  }, [rows]);
  return { ref, rows };
}
