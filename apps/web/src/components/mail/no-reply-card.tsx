import type { Thread } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { skipInboxLabel } from "@/mail/update-sender-line";
import { useMailMutation } from "@/mail/use-mail-mutation";
import { useRunCommand } from "@/mail/use-run-command";

export function NoReplyCard({ thread }: { readonly thread: Thread }) {
  const run = useRunCommand();
  const { mutate } = useMailMutation();
  const rule = thread.skipSuggestion;
  const skip = () => {
    if (!rule) {
      return;
    }
    mutate((client) => client.skipInbox(rule));
    run("thread.close");
  };
  return (
    <div className="flex h-[52px] shrink-0 items-center justify-between rounded-[10px] bg-raised pr-2.5 pl-4 shadow-card">
      <span className="text-[13px] text-ink-muted leading-4">
        No reply needed
      </span>
      <div className="flex items-center gap-1.5">
        {rule ? (
          <Button onClick={skip} size="mail" variant="line">
            {skipInboxLabel(rule)}
          </Button>
        ) : null}
        <Button
          className="gap-2 pr-1.5 pl-3"
          onClick={() => run("thread.done")}
          size="mail"
          variant="brand"
        >
          Done
          <Kbd variant="brand">E</Kbd>
        </Button>
      </div>
    </div>
  );
}
