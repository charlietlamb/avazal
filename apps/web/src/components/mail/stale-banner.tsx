import type { Thread } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import { canUpdateDraft } from "@/mail/draft-stale";
import { mailClient } from "@/mail/mail-queries";
import { useMailMutation } from "@/mail/use-mail-mutation";

export function StaleBanner({
  thread,
  note,
}: {
  readonly thread: Thread;
  readonly note: string;
}) {
  const { mutate } = useMailMutation();
  return (
    <div className="flex h-10 shrink-0 items-center gap-2.5 border-warning-border border-b bg-warning-surface pr-2.5 pl-3.5">
      <span className="size-1.5 shrink-0 rounded-full bg-category-needs-reply" />
      <p className="min-w-0 flex-1 truncate text-[13px] text-warning-ink leading-4">
        {note}
      </p>
      <Button
        disabled={!canUpdateDraft(thread, mailClient.self)}
        onClick={() => mutate((client) => client.updateDraft(thread.id))}
        size="mail-sm"
        variant="brand"
      >
        Update draft
      </Button>
      <Button
        className="px-2 font-normal text-warning-action hover:text-warning-ink"
        onClick={() => mutate((client) => client.keepDraft(thread.id))}
        size="mail-sm"
        variant="ghost"
      >
        Keep
      </Button>
    </div>
  );
}
