import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import type { LiveRows } from "@/tasks/cells/live-rows";

export const LiveRowsContext = createContext<LiveRows | null>(null);

const always = () => () => undefined;

export function LiveCell({
  children,
  fallback = null,
  id,
}: {
  readonly children: ReactNode;
  readonly fallback?: ReactNode;
  readonly id: string;
}) {
  const rows = useContext(LiveRowsContext);
  const subscribe = useCallback(
    (listener: () => void) => rows?.subscribe(id, listener) ?? always(),
    [rows, id]
  );
  const live = useSyncExternalStore(subscribe, () => rows?.has(id) ?? true);
  return live ? children : fallback;
}
