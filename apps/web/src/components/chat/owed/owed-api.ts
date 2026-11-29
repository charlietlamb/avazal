import type { MessageRef } from "@avazal/schema/ambient/classification";
import { OwedCursor, OwedMark, OwedPage } from "@avazal/schema/assistant/owed";
import { TrackingView } from "@avazal/schema/assistant/tracking";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const OWED_PATH = "/v1/assistant/owed";

const askPath = ({ conversationId, id }: MessageRef) =>
  `${OWED_PATH}/${encodeURIComponent(conversationId)}/${encodeURIComponent(id)}`;

export const fetchOwedPage = (
  cursor: OwedCursor | null,
  signal?: AbortSignal
) => {
  const query =
    cursor === null
      ? ""
      : `?${new URLSearchParams({ cursor: JSON.stringify(Schema.encodeSync(OwedCursor)(cursor)) })}`;
  return requestJson(OwedPage, `${OWED_PATH}${query}`, { signal });
};

export const markOwed = async (ref: MessageRef, mark: OwedMark) => {
  await request(
    askPath(ref),
    jsonBody("PATCH", Schema.encodeSync(OwedMark)(mark))
  );
};

export const claimOwed = (ref: MessageRef) =>
  requestJson(TrackingView, `${askPath(ref)}/claim`, { method: "POST" });
