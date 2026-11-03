import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { ReminderIcon } from "@/components/chat/chat-icons";

const PLANS_URL = "https://slack.com/pricing";

export function HistoryLimitLine({ provider }: { readonly provider: string }) {
  return (
    <div className="flex h-11 items-center gap-3 px-6 text-xs">
      <span className="h-px flex-1 bg-border-subtle" />
      <ReminderIcon className="size-3 shrink-0 text-ink-subtle" />
      <span className="text-ink-faint">
        Older messages are hidden on {provider}'s free plan
      </span>
      <a
        className={cn(
          "rounded-xs font-medium text-ink-muted outline-none hover:text-ink",
          FOCUS_RING
        )}
        href={PLANS_URL}
        rel="noopener"
        target="_blank"
      >
        Learn more ↗
      </a>
      <span className="h-px flex-1 bg-border-subtle" />
    </div>
  );
}
