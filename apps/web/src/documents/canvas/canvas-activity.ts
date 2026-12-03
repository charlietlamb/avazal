import { useSyncExternalStore } from "react";

const EDITING_QUIET_MS = 15_000;
const PEOPLE_WINDOW_MS = 120_000;

export interface CanvasEditor {
  readonly at: number;
  readonly memberId: string;
}

interface Activity {
  readonly editing: readonly CanvasEditor[];
  readonly people: readonly CanvasEditor[];
}

const EMPTY: Activity = { editing: [], people: [] };
const activity = new Map<string, Activity>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const publish = (fileId: string, editors: readonly CanvasEditor[]) => {
  clearTimeout(timers.get(fileId));
  timers.delete(fileId);
  const now = Date.now();
  const editing = editors.filter(({ at }) => now - at < EDITING_QUIET_MS);
  const people = editors.filter(({ at }) => now - at < PEOPLE_WINDOW_MS);
  if (people.length === 0) {
    activity.delete(fileId);
  } else {
    activity.set(fileId, { editing, people });
    const next = Math.min(
      ...editing.map(({ at }) => at + EDITING_QUIET_MS),
      ...people.map(({ at }) => at + PEOPLE_WINDOW_MS)
    );
    timers.set(
      fileId,
      setTimeout(() => publish(fileId, people), next - now)
    );
  }
  for (const listener of listeners) {
    listener();
  }
};

export const canvasActivity = {
  seen: (fileId: string, memberId: string | null, at = Date.now()) => {
    if (memberId !== null) {
      const others = (activity.get(fileId)?.people ?? []).filter(
        (editor) => editor.memberId !== memberId
      );
      publish(fileId, [{ memberId, at }, ...others]);
    }
  },
};

export function useCanvasEditors(fileId: string | undefined) {
  return useSyncExternalStore(
    subscribe,
    () => (fileId === undefined ? EMPTY : (activity.get(fileId) ?? EMPTY)),
    () => EMPTY
  );
}
