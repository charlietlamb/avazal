import type { MeetingAcceptance } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { CalendarCheckIcon } from "@phosphor-icons/react";
import { ThreadBar } from "@/components/mail/thread-bar";
import { firstName } from "@/mail/addresses";
import { useMeetingInvite } from "@/mail/use-meeting-invite";

export function InviteCard({
  acceptance,
  draftId,
}: {
  readonly acceptance: MeetingAcceptance;
  readonly draftId: string;
}) {
  const invite = useMeetingInvite(draftId, acceptance);
  const { label } = acceptance.slot;
  return (
    <ThreadBar>
      <section aria-label="Meeting invite" className="min-w-0">
        <p aria-live="polite" className="text-[13px] text-ink-body leading-4">
          {invite.sent
            ? `Invite sent for ${label}`
            : `${firstName(acceptance.by)} picked ${label}`}
        </p>
        <p className="mt-0.5 truncate text-ink-muted text-xs leading-4">
          {acceptance.attendees.join(", ")}
        </p>
        {invite.conflict && !invite.sent ? (
          <p className="mt-0.5 text-warning-ink text-xs leading-4">
            That time is now busy on your calendar.
          </p>
        ) : null}
        {invite.failed ? (
          <p className="mt-0.5 text-warning-ink text-xs leading-4">
            Couldn't send the invite. Try again.
          </p>
        ) : null}
      </section>
      {invite.sent ? null : (
        <Button
          disabled={invite.sending}
          onClick={invite.send}
          size="mail"
          type="button"
          variant="line"
        >
          <CalendarCheckIcon />
          {invite.conflict ? "Send anyway" : "Send invite"}
        </Button>
      )}
    </ThreadBar>
  );
}
