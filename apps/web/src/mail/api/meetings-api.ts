import { ConfirmRequest, Meeting } from "@avazal/schema/calendar/invites";
import { Schema } from "effect";
import { jsonBody, request } from "@/lib/network/api";

const decodeMeeting = Schema.decodeUnknownSync(Meeting);
const decodeBooked = Schema.decodeUnknownSync(Schema.NullOr(Meeting));
const encodeConfirmRequest = Schema.encodeSync(ConfirmRequest);

export const fetchDraftMeeting = async (
  draftId: string,
  signal?: AbortSignal
) =>
  decodeBooked(
    await (
      await request(
        `/v1/scheduling/meeting?${new URLSearchParams({ draftId })}`,
        { signal }
      )
    ).json()
  );

export const confirmMeeting = async (
  draftId: string,
  force: boolean,
  attendees: readonly string[]
) =>
  decodeMeeting(
    await (
      await request(
        "/v1/scheduling/confirm",
        jsonBody("POST", encodeConfirmRequest({ draftId, force, attendees }))
      )
    ).json()
  );
