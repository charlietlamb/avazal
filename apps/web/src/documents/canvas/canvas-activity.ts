import { useEffect, useState, useSyncExternalStore } from "react";

const EDITING_QUIET_MS = 15_000;
const PEOPLE_WINDOW_MS = 120_000;

export interface CanvasEditor {
  readonly at: number;
  readonly memberId: string;
}

type Activity = ReadonlyMap<string, readonly CanvasEditor[]>;

let activity: Activity = new Map();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const canvasActivity = {
  seen: (fileId: string, memberId: string | null, at = Date.now()) => {
    if (memberId === null) {
      return;
    }
    const others = (activity.get(fileId) ?? []).filter(
      (editor) =>
        editor.memberId !== memberId && at - editor.at < PEOPLE_WINDOW_MS
    );
    activity = new Map(activity).set(fileId, [{ memberId, at }, ...others]);
    for (const listener of listeners) {
      listener();
    }
  },
};

const NONE: readonly CanvasEditor[] = [];

const recentEditors = (
  editors: readonly CanvasEditor[],
  now: number,
  windowMs: number
) => editors.filter((editor) => now - editor.at < windowMs);

export function useCanvasEditors(fileId: string | undefined) {
  const editors = useSyncExternalStore(
    subscribe,
    () => (fileId === undefined ? NONE : (activity.get(fileId) ?? NONE)),
    () => NONE
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const next = editors
      .flatMap((editor) => [
        editor.at + EDITING_QUIET_MS,
        editor.at + PEOPLE_WINDOW_MS,
      ])
      .filter((at) => at > Date.now())
      .sort((left, right) => left - right)[0];
    setNow(Date.now());
    if (next === undefined) {
      return;
    }
    const timer = setTimeout(() => setNow(Date.now()), next - Date.now());
    return () => clearTimeout(timer);
  }, [editors, now]);
  return {
    editing: recentEditors(editors, now, EDITING_QUIET_MS),
    people: recentEditors(editors, now, PEOPLE_WINDOW_MS),
  };
}
