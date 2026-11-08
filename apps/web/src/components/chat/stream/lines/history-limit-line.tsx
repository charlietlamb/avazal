import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { ReminderIcon } from "@/components/chat/chat-icons";
import {
  EDGE_LINE,
  EdgeRule,
} from "@/components/chat/stream/lines/history-edge-line";

const PLANS_URL = "https://slack.com/pricing";

export function HistoryLimitLine({ provider }: { readonly provider: string }) {
  return (
    <div className={EDGE_LINE}>
      <EdgeRule />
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
      <EdgeRule />
    </div>
  );
}
