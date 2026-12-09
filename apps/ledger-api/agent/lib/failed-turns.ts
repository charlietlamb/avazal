import { UNAVAILABLE_REPLY } from "@avazal/ledger/agent/agent-host";
import type { SlackRendererEvents } from "eve/channels/slack";

export const failedTurnReplies: SlackRendererEvents = {
  "turn.settled": async (event, { channel }, next) => {
    if (event.data.outcome !== "failed") {
      return next();
    }
    await channel.thread.post(UNAVAILABLE_REPLY);
  },
  "session.ended": (event, _context, next) =>
    next(
      event.data.outcome === "failed"
        ? { ...event, data: { ...event.data, error: undefined } }
        : event
    ),
};
