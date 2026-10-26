import { Hold, type HoldExpiry } from "@avazal/schema/holds";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const PATH = "/v1/scheduling/holds";

const decodeHolds = Schema.decodeUnknownSync(Schema.Array(Hold));
const decodeHold = Schema.decodeUnknownSync(Hold);

export const fetchDraftHolds = async (draftId: string) =>
  decodeHolds(
    await (await request(`${PATH}?${new URLSearchParams({ draftId })}`)).json()
  );

export const placeDraftHolds = async (draftId: string, expiry: HoldExpiry) =>
  decodeHolds(
    await (await request(PATH, jsonBody("POST", { draftId, expiry }))).json()
  );

export const confirmMeeting = async (
  draftId: string,
  force: boolean,
  attendees: readonly string[]
) =>
  decodeHold(
    await (
      await request(
        "/v1/scheduling/confirm",
        jsonBody("POST", { draftId, force, attendees })
      )
    ).json()
  );
