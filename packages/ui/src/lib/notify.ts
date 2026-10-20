import type { ReactElement } from "react";
import { toast } from "sonner";

export interface ErrorNotice {
  readonly action?: { readonly label: string; readonly onClick: () => void };
  readonly description?: string;
  readonly details?: string;
  readonly id: string;
  readonly title: string;
}

const copyDetails = (details: string) => ({
  label: "Copy details",
  onClick: () => {
    navigator.clipboard.writeText(details).catch(() => undefined);
  },
});

export const notifyError = ({
  action,
  description,
  details,
  id,
  title,
}: ErrorNotice) =>
  toast.error(title, {
    action,
    cancel: details ? copyDetails(details) : undefined,
    description,
    id,
  });

export const notifyCustom = (
  id: string,
  render: () => ReactElement,
  duration: number
) => toast.custom(render, { id, duration });

export const dismissNotice = (id: string) => toast.dismiss(id);
