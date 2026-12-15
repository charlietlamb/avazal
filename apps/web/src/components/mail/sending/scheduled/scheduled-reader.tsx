import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { ClockIcon } from "@phosphor-icons/react";
import { useImperativeHandle } from "react";
import { MessageAttachments } from "@/components/mail/attachments/message-attachments";
import { MESSAGE_TEXT } from "@/components/mail/message/content/message-text-style";
import { TextBlocks } from "@/components/mail/message/content/text-blocks";
import { MailMessageBody } from "@/components/mail/message/mail-message-body";
import { MailMessageFrame } from "@/components/mail/message/mail-message-frame";
import { MailMessageHeading } from "@/components/mail/message/mail-message-heading";
import { MessageExtras } from "@/components/mail/message/message-extras";
import { MessageStamp } from "@/components/mail/message/message-stamp";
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
        <MailMessageFrame
          aria-label="Scheduled email"
          avatar={
            <ContactAvatar
              className="mt-px rounded-md"
              email=""
              name="You"
              owner
              size={32}
            />
          }
        >
          <MailMessageHeading
            context={`to ${recipientNames(scheduledRecipients(send))}`}
            sender="You"
          >
            <ClockIcon className="size-3 shrink-0 self-center text-ink-faint" />
            <MessageStamp date={send.sendAt}>
              {expandedTime(send.sendAt, now)}
            </MessageStamp>
          </MailMessageHeading>
          <MailMessageBody>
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
          </MailMessageBody>
        </MailMessageFrame>
      </ThreadStream>
    </>
  );
}
