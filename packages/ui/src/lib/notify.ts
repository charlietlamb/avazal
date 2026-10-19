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
