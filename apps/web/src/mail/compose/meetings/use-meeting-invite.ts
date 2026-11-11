import { MeetingUnavailable } from "@avazal/schema/calendar/invites";
import type { MeetingAcceptance } from "@avazal/schema/mail/ai";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { apiErrorBody } from "@/lib/network/api";
import { confirmMeeting } from "@/mail/api/meetings-api";
import { draftMeetingQuery } from "@/mail/data/mail-queries";

const meetingUnavailable = apiErrorBody(MeetingUnavailable);

const isConflict = (error: unknown) =>
  meetingUnavailable(error)?.reason === "Conflict";

export function useMeetingInvite(
  draftId: string,
  acceptance: MeetingAcceptance
) {
  const queryClient = useQueryClient();
  const query = draftMeetingQuery(draftId);
  const booked = useQuery(query).data;
  const [guests, setGuests] = useState(acceptance.attendees);
  const send = useMutation({
    mutationFn: (force: boolean) => confirmMeeting(draftId, force, guests),
    onSettled: () => queryClient.invalidateQueries(query),
  });
  const conflict = acceptance.conflict || isConflict(send.error);
  const sent =
    send.isSuccess ||
    booked?.start.getTime() === acceptance.slot.start.getTime();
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
