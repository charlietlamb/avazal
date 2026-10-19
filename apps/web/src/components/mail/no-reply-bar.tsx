import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { senderName } from "@/mail/addresses";
import { useMailActions } from "@/mail/mail-actions";

export function NoReplyBar({ detail }: { readonly detail: ThreadDetail }) {
  const { setOverride, overridePending } = useMailActions();
  const name = senderName(detail.thread.from, detail.thread.fromEmail);
  return (
    <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-3 rounded-[10px] bg-raised py-2 pr-2.5 pl-4 shadow-card">
      <span className="text-[13px] text-ink-muted leading-4">
        No reply needed
      </span>
      <Button
        className="min-w-0"
        disabled={overridePending}
        onClick={() => setOverride(detail.thread, { _tag: "SkipInbox" })}
        size="mail"
        variant="line"
      >
        <span className="truncate">Skip inbox for {name}</span>
      </Button>
    </div>
  );
}
