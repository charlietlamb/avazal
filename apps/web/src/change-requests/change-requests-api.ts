import {
  ChangeRequestAccess,
  ChangeRequestStarted,
  StartChangeRequest,
} from "@avazal/schema/change-requests";
import { Schema } from "effect";
import { jsonBody, requestJson } from "@/lib/network/api";

const encodeStart = Schema.encodeSync(StartChangeRequest);

export const fetchChangeRequestAccess = (signal?: AbortSignal) =>
  requestJson(ChangeRequestAccess, "/v1/change-requests/access", { signal });

export const startChangeRequest = (prompt: string) =>
  requestJson(
    ChangeRequestStarted,
    "/v1/change-requests",
    jsonBody("POST", encodeStart({ prompt }))
  );
