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

const reveal = (table: HTMLTableElement, rows: LiveRows) => {
  const view = table.getBoundingClientRect();
  const ids: string[] = [];
  for (const row of table.querySelectorAll<HTMLElement>("tr[data-row]")) {
    const { bottom, top } = row.getBoundingClientRect();
    const id = row.dataset.row;
    if (
      id !== undefined &&
      bottom >= view.top - view.height &&
      top <= view.bottom + view.height
    ) {
      ids.push(id);
    }
  }
  rows.add(ids);
};

/* Rows mount as light shells; only those within a screen of the viewport get their cells. */
export function useLiveRows(
  key: string,
  body: unknown,
  onTable: RefCallback<HTMLTableElement>
) {
  const [state, setState] = useState(() => ({ key, rows: createLiveRows() }));
  const current = state.key === key ? state : { key, rows: createLiveRows() };
  if (current !== state) {
    setState(current);
  }
  const { rows } = current;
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
