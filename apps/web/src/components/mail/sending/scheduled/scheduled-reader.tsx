import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { ClockIcon } from "@phosphor-icons/react";
import { useImperativeHandle } from "react";
import { STREAM_INSET } from "@/components/chat/message/layout/message-inset";
import { MessageAttachments } from "@/components/mail/attachments/message-attachments";
import { MESSAGE_TEXT } from "@/components/mail/message/content/message-text-style";
import { TextBlocks } from "@/components/mail/message/content/text-blocks";
import { MessageExtras } from "@/components/mail/message/message-extras";
import { ReaderBar } from "@/components/mail/reader/reader-bar";
import { ThreadStream } from "@/components/mail/reader/thread/thread-stream";
import { SendLaterMenu } from "@/components/mail/sending/send-later-menu";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { recipientNames } from "@/mail/compose/recipients/addresses";
import { expandedTime } from "@/mail/mail-time";
import { scheduledRecipients } from "@/mail/sending/schedule/scheduled-summary";
import { useScheduledActions } from "@/mail/sending/schedule/use-scheduled-actions";
import {
  useMailUiDispatch,
  useMailUiSelect,
  useScheduledHandle,
} from "@/mail/state/use-mail-ui";

export function ScheduledReader({
  now,
  send,
}: {
  readonly now: Date;
  readonly send: ScheduledSend;
}) {
  const actions = useScheduledActions(send.id, { closeReader: true });
  const handle = useScheduledHandle();
  const dispatch = useMailUiDispatch();
  const scheduling = useMailUiSelect((state) => state.scheduling);
  useImperativeHandle(handle, () => ({
    cancel: () => {
      if (!actions.busy) {
        actions.cancel();
      }
    },
    reschedule: actions.reschedule,
    sendNow: () => {
      if (!actions.busy) {
        actions.sendNow();
      }
    },
  }));
  return (
    <>
      <ReaderBar subject={send.subject} />
      <ThreadStream>
        <article
          aria-label="Scheduled email"
          className={cn("flex gap-2", STREAM_INSET)}
          data-design="message"
        >
          <ContactAvatar
            className="mt-px rounded-md"
            email=""
            name="You"
            owner
            size={32}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <header className="flex h-5 shrink-0 items-baseline gap-1.5">
              <span className="font-semibold text-ink text-message tracking-[-0.011em]">
                You
              </span>
              <span
                className="min-w-0 truncate text-ink-faint text-xs leading-4"
                dir="auto"
              >
                to {recipientNames(scheduledRecipients(send))}
              </span>
              <ClockIcon className="size-3 shrink-0 self-center text-ink-faint" />
              <time
                className="shrink-0 text-ink-faint text-xs leading-4"
                dateTime={send.sendAt.toISOString()}
              >
                {expandedTime(send.sendAt, now)}
              </time>
            </header>
            <div className="flex min-w-0 max-w-170 flex-col pt-0.5">
              <div className={cn(MESSAGE_TEXT, "text-ink-body")} dir="auto">
                <TextBlocks text={send.body} />
              </div>
              <MessageExtras>
                <MessageAttachments
                  attachments={send.attachments}
                  messageId={null}
                />
              </MessageExtras>
              <div className="flex items-center gap-2 pt-3">
                <Button
                  disabled={actions.busy}
                  onClick={actions.edit}
                  size="mail"
                  variant="line"
                >
                  Edit
                </Button>
                <Button
                  disabled={actions.busy}
                  onClick={actions.sendNow}
                  size="mail"
                  variant="line"
                >
                  Send now
                </Button>
                <SendLaterMenu
                  control={{
                    open: scheduling,
                    onOpenChange: (open) =>
                      dispatch({ type: "scheduling", open }),
                  }}
                  disabled={actions.busy}
                  heading="Reschedule to"
                  onPick={actions.reschedule}
                  trigger={
                    <Button size="mail" variant="line">
                      Reschedule
                    </Button>
                  }
                />
                <Button
                  disabled={actions.busy}
                  onClick={actions.cancel}
                  size="mail"
                  variant="quiet"
                >
                  Cancel send
                </Button>
              </div>
            </div>
          </div>
        </article>
      </ThreadStream>
    </>
  );
}
