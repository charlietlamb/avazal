import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useSyncExternalStore,
} from "react";
import type { LiveRows } from "@/tasks/cells/live-rows";

export const LiveRowsContext = createContext<LiveRows | null>(null);

const idle = () => () => undefined;

export function LiveCell({
  render,
  id,
}: {
  readonly render: () => ReactNode;
  readonly id: string;
}) {
  const rows = use(LiveRowsContext);
  const subscribe = useCallback(
    (listener: () => void) => rows?.subscribe(id, listener) ?? idle(),
    [rows, id]
  );
  const live = useSyncExternalStore(
    subscribe,
    () => rows?.has(id) ?? true,
    () => true
  );
  return live ? render() : null;
}
