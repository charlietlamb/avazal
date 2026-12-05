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
import { Effect, Option, Schema } from "effect";
import { isAdminRole, LedgerGrants } from "../auth/ledger-grants";

const BEARER = /^Bearer (\S+)$/i;
const WRITE_SCOPE = "ledger:write";

const Callback = Schema.Struct({ code: Schema.String, state: Schema.String });

const replyOf = (reply: SlackReply) =>
  reply._tag === "challenge"
    ? HttpServerResponse.unsafeJson({ challenge: reply.challenge })
    : HttpServerResponse.unsafeJson({}, { status: 202 });

const raw = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  return {
    body: new Uint8Array(yield* request.arrayBuffer),
    headers: request.headers,
  };
});

const through = (receive: (typeof SlackDoor.Service)["events"]) =>
  Effect.flatMap(raw, receive).pipe(
    Effect.map(replyOf),
    Effect.catchTags(doorRefusals)
  );

const eventsRoute = Effect.flatMap(SlackDoor, (door) => through(door.events));

const interactionsRoute = Effect.flatMap(SlackDoor, (door) =>
  through(door.interactions)
);

const installRoute = Effect.gen(function* () {
  const grants = yield* LedgerGrants;
  const oauth = yield* SlackOAuth;
  const request = yield* HttpServerRequest.HttpServerRequest;
  const token = BEARER.exec(request.headers.authorization ?? "")?.[1];
  const grant = token ? yield* grants.verify(token) : Option.none();
  if (Option.isNone(grant)) {
    return refusal(401, { error: "unauthorized" });
  }
  if (!grant.value.scopes.includes(WRITE_SCOPE)) {
    return refusal(403, { error: "forbidden", hint: `Needs ${WRITE_SCOPE}` });
  }
  if (!isAdminRole(grant.value.role)) {
    return refusal(403, { error: "forbidden", hint: "Needs an org admin" });
  }
  const url = yield* oauth.start(
    grant.value.organizationId,
    grant.value.userId
  );
  return HttpServerResponse.unsafeJson({ url });
}).pipe(Effect.catchTags({ StoreUnavailable: doorRefusals.StoreUnavailable }));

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
  HttpRouter.get(CALLBACK_PATH, callbackRoute)
);
