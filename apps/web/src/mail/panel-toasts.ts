import type { ReactElement } from "react";

interface PanelUndo {
  readonly run: () => void;
  readonly until: number;
}

interface PanelToast {
  readonly id: string;
  readonly render: () => ReactElement;
  readonly shownAt: number;
  readonly undo: PanelUndo | null;
}

export interface PanelToastStore {
  readonly dismiss: (id: string) => void;
  readonly latestUndo: (now: number) => PanelToast | undefined;
  readonly show: (
    toast: Omit<PanelToast, "shownAt">,
    duration: number,
    now: number
  ) => void;
  readonly snapshot: () => readonly PanelToast[];
  readonly subscribe: (listener: () => void) => () => void;
}

const MAX_TOASTS = 3;

export const createPanelToasts = (
  schedule: (run: () => void, ms: number) => () => void
): PanelToastStore => {
  let toasts: readonly PanelToast[] = [];
  const timers = new Map<string, () => void>();
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };
  const dismiss = (id: string) => {
    timers.get(id)?.();
    timers.delete(id);
    const next = toasts.filter((toast) => toast.id !== id);
    if (next.length !== toasts.length) {
      toasts = next;
      emit();
    }
  };
  return {
    dismiss,
    latestUndo: (now) =>
      toasts.findLast((toast) => toast.undo !== null && toast.undo.until > now),
    show: (toast, duration, now) => {
      timers.get(toast.id)?.();
      timers.delete(toast.id);
      toasts = [
        ...toasts.filter((existing) => existing.id !== toast.id),
        { ...toast, shownAt: now },
      ].slice(-MAX_TOASTS);
      if (Number.isFinite(duration)) {
        timers.set(
          toast.id,
          schedule(() => dismiss(toast.id), duration)
        );
      }
      emit();
    },
    snapshot: () => toasts,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

export const panelToasts = createPanelToasts((run, ms) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
});

export const panelUndo = {
  available: () => panelToasts.latestUndo(Date.now()) !== undefined,
  run: () => panelToasts.latestUndo(Date.now())?.undo?.run(),
};
