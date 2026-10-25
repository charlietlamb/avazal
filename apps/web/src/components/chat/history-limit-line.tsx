import { ReminderIcon } from "@/components/chat/chat-icons";

export function HistoryLimitLine({ provider }: { readonly provider: string }) {
  return (
    <div className="flex items-center gap-3 px-7 pt-4 pb-5">
      <span className="h-hairline flex-1 bg-border" />
      <ReminderIcon className="size-3.5 shrink-0 text-ink-subtle" />
      <span className="text-ink-muted text-xs">
        Messages older than 90 days are hidden on {provider}'s free plan
      </span>
      <span className="h-hairline flex-1 bg-border" />
    </div>
  );
}
