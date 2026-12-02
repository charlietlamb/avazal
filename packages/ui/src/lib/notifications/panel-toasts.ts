import { Toast } from "@avazal/ui/components/toast/toast";
import { dismissPanel, notifyPanel } from "@avazal/ui/lib/notifications/notify";
import { createElement, type ReactElement } from "react";

interface PanelUndo {
  readonly run: () => void;
  readonly until: number;
}

interface PanelToast {
  readonly enter?: () => void;
  readonly id: string;
  readonly render: () => ReactElement;
  readonly undo: PanelUndo | null;
}

export interface PanelNotifier {
  readonly dismiss: (id: string) => void;
  readonly show: (
    id: string,
    render: () => ReactElement,
    duration: number,
    onGone: () => void
  ) => void;
}

export interface PanelToastStore {
  readonly dismiss: (id: string) => void;
  readonly latestEnter: () => (() => void) | undefined;
  readonly latestUndo: (now: number) => PanelUndo | undefined;
  readonly offer: (id: string, undo: PanelUndo | null) => void;
  readonly show: (toast: PanelToast, duration: number) => void;
}

export const createPanelToasts = (notifier: PanelNotifier): PanelToastStore => {
  const undos = new Map<string, PanelUndo>();
  const enters = new Map<string, () => void>();
  const forget = (id: string) => {
    undos.delete(id);
    enters.delete(id);
  };
  const offer = (id: string, undo: PanelUndo | null) => {
    undos.delete(id);
    if (undo !== null) {
      undos.set(id, undo);
    }
  };
  return {
    dismiss: (id) => {
      forget(id);
      notifier.dismiss(id);
    },
    latestEnter: () => [...enters.values()].at(-1),
    latestUndo: (now) =>
      [...undos.values()].findLast((undo) => undo.until > now),
    offer,
    show: ({ enter, id, render, undo }, duration) => {
      offer(id, undo);
      enters.delete(id);
      if (enter !== undefined) {
        enters.set(id, enter);
      }
      notifier.show(
        id,
        () => createElement(Toast, null, render()),
        duration,
        () => forget(id)
      );
    },
  };
};

export const panelToasts = createPanelToasts({
  dismiss: dismissPanel,
  show: notifyPanel,
});

export const dismissThen = (id: string, run: () => void) => () => {
  panelToasts.dismiss(id);
  run();
};

export const enterLatest = (store: PanelToastStore = panelToasts) => {
  const enter = store.latestEnter();
  enter?.();
  return enter !== undefined;
};

export const undoLatest = (store: PanelToastStore = panelToasts) => {
  const undo = store.latestUndo(Date.now());
  undo?.run();
  return undo !== undefined;
};
