import type { MeetingAcceptance } from "@avazal/schema/mail-ai";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { useState } from "react";
import { confirmMeeting } from "@/mail/holds-api";
import { MailRequestError } from "@/mail/mail-api";
import { draftHoldsQuery } from "@/mail/mail-queries";

const isConflictBody = Schema.is(
  Schema.Struct({ reason: Schema.Literal("Conflict") })
);

const isConflict = (error: unknown) =>
  error instanceof MailRequestError && isConflictBody(error.body);

export function useMeetingInvite(
  draftId: string,
  acceptance: MeetingAcceptance
) {
  const queryClient = useQueryClient();
  const query = draftHoldsQuery(draftId);
  const holds = useQuery(query).data ?? [];
  const [guests, setGuests] = useState(acceptance.attendees);
  const send = useMutation({
    mutationFn: (force: boolean) => confirmMeeting(draftId, force, guests),
    onSettled: () => queryClient.invalidateQueries(query),
  });
  const conflict = acceptance.conflict || isConflict(send.error);
  const sent =
    send.isSuccess ||
    holds.some(
      ({ start, state }) =>
        state === "Confirmed" &&
        start.getTime() === acceptance.slot.start.getTime()
    );
  return {
    conflict,
    failed: send.isError && !isConflict(send.error),
    guests,
    remove: (guest: string) =>
      setGuests((current) => current.filter((other) => other !== guest)),
    send: () => send.mutate(conflict),
    ready: guests.length > 0,
    sending: send.isPending,
    sent,
  };
}
