import { doorRefusals, refusal } from "@avazal/ledger/intake/door-route";
import {
  CALLBACK_PATH,
  EVENTS_PATH,
  INSTALL_PATH,
  INTERACTIONS_PATH,
} from "@avazal/ledger/sources/slack/app-manifest";
import {
  SlackDoor,
  type SlackReply,
} from "@avazal/ledger/sources/slack/door/slack-door";
import { SlackOAuth } from "@avazal/ledger/sources/slack/install/slack-oauth";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Schema } from "effect";
import { asWriter } from "./ledger-writer";
import { slackChannelRoutes } from "./slack-channels";

const Callback = Schema.Struct({ code: Schema.String, state: Schema.String });

const replyOf = (status: number) => (reply: SlackReply) =>
  reply._tag === "challenge"
    ? HttpServerResponse.unsafeJson({ challenge: reply.challenge })
    : HttpServerResponse.unsafeJson({}, { status });

const raw = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  return {
    body: new Uint8Array(yield* request.arrayBuffer),
    headers: request.headers,
  };
});

const through = (
  receive: (typeof SlackDoor.Service)["events"],
  status: number
) =>
  Effect.flatMap(raw, receive).pipe(
    Effect.map(replyOf(status)),
    Effect.catchTags(doorRefusals)
  );

const eventsRoute = Effect.flatMap(SlackDoor, (door) =>
  through(door.events, 202)
);

const interactionsRoute = Effect.flatMap(SlackDoor, (door) =>
  through(door.interactions, 200)
);

const installRoute = asWriter((grant) =>
  Effect.flatMap(SlackOAuth, (oauth) =>
    oauth.start(grant.organizationId, grant.userId)
  ).pipe(
    Effect.map((url) => HttpServerResponse.unsafeJson({ url })),
    Effect.catchTags({ StoreUnavailable: doorRefusals.StoreUnavailable })
  )
);

const callbackRoute = Effect.gen(function* () {
  const oauth = yield* SlackOAuth;
  const { code, state } = yield* HttpServerRequest.schemaSearchParams(Callback);
  const installed = yield* oauth.callback({ code, state });
  return HttpServerResponse.unsafeJson(installed);
}).pipe(
  Effect.catchTags({
    ParseError: () => Effect.succeed(refusal(400, { error: "bad_request" })),
    StateRejected: (error) => Effect.succeed(refusal(400, error)),
    WorkspaceClaimed: (error) => Effect.succeed(refusal(409, error)),
    SlackApiError: () =>
      Effect.succeed(refusal(502, { error: "slack_refused" })),
    SlackUnreachable: () =>
      Effect.succeed(refusal(502, { error: "slack_unreachable" })),
    SourceQuotaReached: (error) => Effect.succeed(refusal(429, error)),
    StoreUnavailable: doorRefusals.StoreUnavailable,
  })
);

export const slackRoutes = HttpRouter.empty.pipe(
  HttpRouter.post(EVENTS_PATH, eventsRoute),
  HttpRouter.post(INTERACTIONS_PATH, interactionsRoute),
  HttpRouter.post(INSTALL_PATH, installRoute),
  HttpRouter.get(CALLBACK_PATH, callbackRoute),
  HttpRouter.concat(slackChannelRoutes)
);
