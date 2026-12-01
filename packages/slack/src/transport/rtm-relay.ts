import { createHash } from "node:crypto";
import type { IngestRequest } from "@avazal/chat/ports/chat-provider-types";
import type { SlackReadMark } from "@avazal/schema/chat/api/realtime";
import { Schema } from "effect";
import { EventCallback } from "../schemas/events/events";

const encode = Schema.encodeSync(Schema.parseJson(EventCallback));

export const rtmRequest = (
  teamId: string,
  memberId: string,
  event: SlackReadMark
): IngestRequest => {
  const digest = createHash("sha256")
    .update(JSON.stringify(event))
    .digest("hex");
  return {
    headers: {},
    rawBody: encode({
      type: "event_callback",
      team_id: teamId,
      event_id: `rtm:${memberId}:${digest}`,
      authorizations: [{ team_id: teamId, user_id: memberId, is_bot: false }],
      event,
    }),
  };
};
