import {
  ChangeRequestAccess,
  ChangeRequestStarted,
  StartChangeRequest,
} from "@avazal/schema/change-requests";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const decodeAccess = Schema.decodeUnknownSync(ChangeRequestAccess);
const decodeStarted = Schema.decodeUnknownSync(ChangeRequestStarted);
const encodeStart = Schema.encodeSync(StartChangeRequest);

export const fetchChangeRequestAccess = async (signal?: AbortSignal) =>
  decodeAccess(
    await (await request("/v1/change-requests/access", { signal })).json()
  );

export const startChangeRequest = async (prompt: string) =>
  decodeStarted(
    await (
      await request(
        "/v1/change-requests",
        jsonBody("POST", encodeStart({ prompt }))
      )
    ).json()
  );
