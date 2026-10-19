import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { KeyTiles } from "@/components/mail/key-tiles";
import { senderName } from "@/mail/addresses";
import { keysFor } from "@/mail/keymap";
import { useMailActions } from "@/mail/mail-actions";
import { useRunCommand } from "@/mail/use-run-command";

export function NoReplyBar({ detail }: { readonly detail: ThreadDetail }) {
  const { setOverride, overridePending } = useMailActions();
  const run = useRunCommand();
  const name = senderName(detail.thread.from, detail.thread.fromEmail);
  return (
    <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-3 rounded-[10px] bg-raised py-2 pr-2.5 pl-4 shadow-card">
      <span className="shrink-0 text-[13px] text-ink-muted leading-4">
        No reply needed
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <Button
          className="min-w-0"
          disabled={overridePending}
          onClick={() => setOverride(detail.thread, { _tag: "SkipInbox" })}
          size="mail"
          variant="line"
        >
          <span className="truncate">Skip inbox for {name}</span>
        </Button>
        <Button
          aria-keyshortcuts="E"
          className="pr-1.5 pl-3"
          onClick={() => run("thread.done")}
          size="mail"
          variant="brand"
        >
          Done
          <KeyTiles keys={[keysFor("thread.done")]} variant="brand" />
        </Button>
      </span>
    </div>
  );
}
