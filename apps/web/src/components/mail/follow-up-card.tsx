import type { Thread } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import { followUpNextDay, followUpSendLabel } from "@/mail/follow-up-time";
import { counterpart, firstName } from "@/mail/follow-up-waiting";
import { mailClient } from "@/mail/mail-queries";
import { useMailMutation } from "@/mail/use-mail-mutation";

export function FollowUpCard({ thread }: { readonly thread: Thread }) {
  const { mutate } = useMailMutation();
  const followUp = thread.followUp;
  if (!followUp) {
    return null;
  }
  const name = firstName(counterpart(thread, mailClient.self));
  return (
    <div className="flex flex-col rounded-[10px] bg-raised shadow-card">
      <div className="flex h-[38px] shrink-0 items-center gap-2.5 border-border border-b px-3.5">
        <span className="grow text-[13px] text-ink leading-4">Follow-up</span>
        <span className="text-[12px] text-ink-muted leading-4">
          Sends {followUpSendLabel(followUp.sendAt)} if {name} hasn't replied
        </span>
      </div>
      <p className="px-3.5 pt-3.5 pb-4 text-[14px] text-ink leading-[22px]">
        {followUp.body}
      </p>
      <div className="flex items-center gap-1.5 px-2.5 pb-2.5">
        <Button
          onClick={() => mutate((client) => client.sendFollowUpNow(thread.id))}
          size="mail"
          variant="brand"
        >
          Send now
        </Button>
        <Button
          onClick={() =>
            mutate((client) =>
              client.rescheduleFollowUp(
                thread.id,
                followUpNextDay(followUp.sendAt)
              )
            )
          }
          size="mail"
          variant="line"
        >
          Change time
        </Button>
        <Button
          onClick={() => mutate((client) => client.cancelFollowUp(thread.id))}
          size="mail"
          variant="quiet"
        >
          Don't follow up
        </Button>
      </div>
    </div>
  );
}
