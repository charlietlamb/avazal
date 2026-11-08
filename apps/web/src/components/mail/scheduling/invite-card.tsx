import type { MeetingAcceptance } from "@avazal/schema/mail/ai";
import { Notice } from "@avazal/ui/components/notice/notice";
import { CalendarCheckIcon } from "@phosphor-icons/react";
import { RecipientChip } from "@/components/mail/compose/recipients/recipient-chip";
import { useMeetingInvite } from "@/mail/compose/meetings/use-meeting-invite";
import { firstName } from "@/mail/compose/recipients/addresses";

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
    <Notice variant="bar">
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
        <Notice.Action
          disabled={invite.sending || !invite.ready}
          onClick={invite.send}
          type="button"
        >
          <CalendarCheckIcon />
          {invite.conflict ? "Send anyway" : "Send invite"}
        </Notice.Action>
      )}
    </Notice>
  );
}
