import { withSlackTally } from "@avazal/slack/transport/slack-tally";
import { HttpMiddleware, HttpServerResponse } from "@effect/platform";
import { Duration, Effect } from "effect";

export const serverTiming = HttpMiddleware.make((app) =>
  Effect.map(
    Effect.timed(withSlackTally(app)),
    ([elapsed, [response, slack]]) =>
      HttpServerResponse.setHeader(
        response,
        "server-timing",
        `app;dur=${Duration.toMillis(elapsed).toFixed(1)}, slack;dur=${slack.ms};desc="${slack.calls} calls"`
      )
  )
);
