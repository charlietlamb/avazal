import { Hold, type HoldExpiry } from "@avazal/schema/holds";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const PATH = "/v1/scheduling/holds";

const decodeHolds = Schema.decodeUnknownSync(Schema.Array(Hold));

export const fetchDraftHolds = async (draftId: string) =>
  decodeHolds(
    await (await request(`${PATH}?${new URLSearchParams({ draftId })}`)).json()
  );

export const placeDraftHolds = async (draftId: string, expiry: HoldExpiry) =>
  decodeHolds(
    await (await request(PATH, jsonBody("POST", { draftId, expiry }))).json()
  );
