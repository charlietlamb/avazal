import { cn, SPIN } from "@avazal/ui/lib/utils";
import {
  CheckCircleIcon,
  ClockIcon,
  SpinnerIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { SendToastView } from "@/mail/toasts/send-toast-view";

const ICON = "size-4 shrink-0";

export function SendToastIcon({ view }: { readonly view: SendToastView }) {
  if (view.spinning) {
    return <SpinnerIcon className={cn(ICON, SPIN, "text-ink-muted")} />;
  }
  if (view.tone === "scheduled") {
    return <ClockIcon className={cn(ICON, "text-brand-text")} weight="fill" />;
  }
  return view.tone === "done" ? (
    <CheckCircleIcon className={cn(ICON, "text-ink-muted")} weight="fill" />
  ) : (
    <WarningCircleIcon
      className={cn(ICON, "text-destructive/80")}
      weight="fill"
    />
  );
}
