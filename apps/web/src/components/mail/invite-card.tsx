import type { MeetingAcceptance } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { CalendarCheckIcon } from "@phosphor-icons/react";
import { RecipientChip } from "@/components/mail/recipient-chip";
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
        <p aria-live="polite" className="text-ink-body text-label leading-4">
          {invite.sent
            ? `Invite sent for ${label}`
            : `${firstName(acceptance.by)} picked ${label}`}
        </p>
        <ul aria-label="Guests" className="mt-1.5 flex flex-wrap gap-1.5">
          {invite.guests.map((guest) => (
            <li key={guest}>
              <RecipientChip
                onRemove={invite.sent ? undefined : () => invite.remove(guest)}
                recipient={guest}
              />
            </li>
          ))}
        </ul>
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
          disabled={invite.sending || !invite.ready}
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
