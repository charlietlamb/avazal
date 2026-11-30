import { TrackingView } from "@avazal/schema/assistant/tracking";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { Schema } from "effect";
import { chatKeys } from "@/chat/data/chat-keys";
import { requestJson } from "@/lib/network/api";

const TrackingRows = Schema.Array(TrackingView);

const trackingPath = (conversationId: ConversationId) =>
  `/v1/assistant/tracking?${new URLSearchParams({ conversationId })}`;

export const trackingQuery = (
  conversationId: ConversationId,
  enabled: boolean
) =>
  queryOptions({
    queryKey: chatKeys.tracking(conversationId),
    queryFn: enabled
      ? ({ signal }) =>
          requestJson(TrackingRows, trackingPath(conversationId), { signal })
      : skipToken,
  });
