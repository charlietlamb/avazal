import type { ReactElement } from "react";
import { toast } from "sonner";

export const PANEL_TOASTER = "panel";

const waiting = new Map<string, () => void>();
let panelToasters = 0;

export const panelToasterMounted = () => {
  panelToasters += 1;
  for (const show of waiting.values()) {
    show();
  }
  waiting.clear();
  return () => {
    panelToasters -= 1;
  };
};

export const notifyPanel = (
  id: string,
  render: () => ReactElement,
  duration: number,
  onGone: () => void
) => {
  const show = () => {
    toast.custom(render, {
      id,
      duration,
      toasterId: PANEL_TOASTER,
      onAutoClose: onGone,
      onDismiss: onGone,
    });
  };
  if (panelToasters > 0) {
    show();
  } else {
    waiting.set(id, show);
  }
};

export const dismissPanel = (id: string) => {
  waiting.delete(id);
  toast.dismiss(id);
};
