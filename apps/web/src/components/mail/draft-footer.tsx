import type { ThreadId } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import { keyGlyphs, keysFor } from "@/mail/keymap";
import { tomorrowMorning } from "@/mail/mail-time";
import { useMailMutation } from "@/mail/use-mail-mutation";
import { useRunCommand } from "@/mail/use-run-command";

export function DraftFooter({
  threadId,
  stale,
}: {
  readonly threadId: ThreadId;
  readonly stale: boolean;
}) {
  const run = useRunCommand();
  const { mutate } = useMailMutation();
  return (
    <div className="flex items-center gap-1.5 px-2.5 pb-2.5">
      <Button
        className="pr-2 pl-3"
        disabled={stale}
        onClick={() => run("draft.send")}
        size="mail"
        variant="brand"
      >
        Send
        <kbd className="font-normal font-sans text-[11px] text-brand-key-foreground leading-3 group-disabled/button:text-disabled-key">
          {keyGlyphs(keysFor("draft.send")).join(" ")}
        </kbd>
      </Button>
      {stale ? null : (
        <Button
          onClick={() =>
            mutate((client) =>
              client.scheduleDraft(threadId, tomorrowMorning(client.now()))
            )
          }
          size="mail"
          variant="line"
        >
          Send later
        </Button>
      )}
    </div>
  );
}
