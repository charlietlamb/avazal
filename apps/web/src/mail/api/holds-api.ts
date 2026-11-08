import {
  ConfirmRequest,
  Hold,
  type HoldExpiry,
  HoldRequest,
} from "@avazal/schema/calendar/holds";
import { Schema } from "effect";
import { jsonBody, request } from "@/lib/network/api";

const PATH = "/v1/scheduling/holds";

const decodeHolds = Schema.decodeUnknownSync(Schema.Array(Hold));
const decodeHold = Schema.decodeUnknownSync(Hold);
const encodeHoldRequest = Schema.encodeSync(HoldRequest);
const encodeConfirmRequest = Schema.encodeSync(ConfirmRequest);

export const fetchDraftHolds = async (draftId: string, signal?: AbortSignal) =>
  decodeHolds(
    await (
      await request(`${PATH}?${new URLSearchParams({ draftId })}`, { signal })
    ).json()
  );

export const placeDraftHolds = async (draftId: string, expiry: HoldExpiry) =>
  decodeHolds(
    await (
      await request(
        PATH,
        jsonBody("POST", encodeHoldRequest({ draftId, expiry }))
      )
    ).json()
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
        jsonBody("POST", encodeConfirmRequest({ draftId, force, attendees }))
      )
    ).json()
  );
