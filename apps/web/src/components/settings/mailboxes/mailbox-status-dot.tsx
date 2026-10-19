import { cn } from "@avazal/ui/lib/utils";
import type { MailboxTone } from "@/settings/mailbox-row";

const TONE_CLASSES: Record<MailboxTone, string> = {
  ok: "bg-success",
  busy: "bg-ink-faint animate-pulse",
  warning: "bg-warning",
  error: "bg-destructive",
};

export function MailboxStatusDot({ tone }: { readonly tone: MailboxTone }) {
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-selected">
      <span className={cn("size-2 rounded-full", TONE_CLASSES[tone])} />
    </span>
  );
}
