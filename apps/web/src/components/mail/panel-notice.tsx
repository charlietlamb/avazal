import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { CheckIcon } from "@/components/mail/nav-icons";
import {
  ToastAction,
  type ToastActionSpec,
} from "@/components/mail/toast-action";
import { ToastDismiss } from "@/components/mail/toast-dismiss";
import { ToastAlertIcon, ToastBellIcon } from "@/components/mail/toast-icons";

export type PanelNoticeKind = "done" | "reminder" | "failure";

const ICON = "size-3.75 shrink-0";

const ICONS: Readonly<Record<PanelNoticeKind, ReactNode>> = {
  done: <CheckIcon className={cn(ICON, "text-icon")} />,
  reminder: <ToastBellIcon className={cn(ICON, "text-ink")} />,
  failure: <ToastAlertIcon className={cn(ICON, "text-destructive")} />,
};

export function PanelNotice({
  action,
  detail = "",
  kind,
  onDismiss,
  title,
}: {
  readonly action?: ToastActionSpec;
  readonly detail?: string;
  readonly kind: PanelNoticeKind;
  readonly onDismiss?: () => void;
  readonly title: string;
}) {
  return (
    <div
      aria-live={kind === "failure" ? "assertive" : "polite"}
      className="contents"
      role={kind === "failure" ? "alert" : "status"}
    >
      {ICONS[kind]}
      <p className="flex min-w-0 flex-1 items-center gap-1.5 text-label leading-4">
        <span className="shrink-0 font-medium text-ink-secondary">{title}</span>
        {detail === "" ? null : (
          <span className="truncate text-ink-muted">{detail}</span>
        )}
      </p>
      {action === undefined ? null : <ToastAction {...action} />}
      {onDismiss === undefined ? null : <ToastDismiss onClick={onDismiss} />}
    </div>
  );
}
