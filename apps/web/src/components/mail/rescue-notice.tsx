import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import { useMailActions } from "@/mail/mail-actions";
import { useMailNavigate } from "@/mail/mail-navigation";

export function RescueNotice({ detail }: { readonly detail: ThreadDetail }) {
  const { act } = useMailActions();
  const navigate = useMailNavigate();
  return (
    <section
      aria-label="Possibly not spam"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[10px] border border-border bg-panel px-4 py-3"
    >
      <p className="flex min-w-0 items-start gap-2 text-ink-secondary text-xs leading-4">
        <ShieldCheckIcon
          aria-hidden="true"
          className="mt-px size-3.5 shrink-0"
        />
        Gmail put this in spam, but you've written to {detail.sender.email}{" "}
        before.
      </p>
      <Button
        onClick={() => {
          act(detail.thread.id, "notSpam");
          navigate({ thread: undefined });
        }}
        size="mail"
        variant="line"
      >
        Not spam
      </Button>
    </section>
  );
}
