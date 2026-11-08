import type { ReactElement } from "react";
import { toast } from "sonner";

export interface ErrorNotice {
  readonly action?: { readonly label: string; readonly onClick: () => void };
  readonly description?: string;
  readonly id: string;
  readonly title: string;
}

export const notifyError = ({ action, description, id, title }: ErrorNotice) =>
  toast.error(title, { action, description, id });

export const notifyCustom = (
  id: string,
  render: () => ReactElement,
  duration: number
) => toast.custom(render, { id, duration });

export const dismissNotice = (id: string) => toast.dismiss(id);

export const PANEL_TOASTER = "panel";

export const notifyPanel = (
  id: string,
  render: () => ReactElement,
  duration: number,
  onGone: () => void
) =>
  toast.custom(render, {
    id,
    duration,
    toasterId: PANEL_TOASTER,
    onAutoClose: onGone,
    onDismiss: onGone,
  });

export const dismissPanel = (id: string) => toast.dismiss(id);
