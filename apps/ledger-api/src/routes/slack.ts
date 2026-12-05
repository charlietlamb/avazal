import { doorRefusals, refusal } from "@avazal/ledger/intake/door-route";
import {
  SlackDoor,
  type SlackReply,
} from "@avazal/ledger/sources/slack/door/slack-door";
import { SlackOAuth } from "@avazal/ledger/sources/slack/install/slack-oauth";
import { SlackApp } from "@avazal/ledger/sources/slack/slack-app";
import { EVENTS_PATH } from "@avazal/ledger/sources/slack/slack-scopes";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { Callers } from "../auth/callers";
import { asAdmin } from "./ledger-writer";
import { slackChannelRoutes } from "./slack-channels";

export const SLACK_START_PATH = "/v1/slack/start";
export const SLACK_CALLBACK_PATH = "/api/ledger/slack/callback";

const Callback = Schema.Struct({
  state: Schema.String.pipe(Schema.maxLength(256)),
  code: Schema.optional(Schema.String.pipe(Schema.maxLength(1024))),
  error: Schema.optional(Schema.String),
});

type Result = "cancelled" | "failed" | "conflict";

const navigationHeaders = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
};

const raw = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  return {
    body: new Uint8Array(yield* request.arrayBuffer),
    headers: request.headers,
  };
});

const replyOf = (reply: SlackReply) =>
  reply._tag === "challenge"
    ? HttpServerResponse.unsafeJson({ challenge: reply.challenge })
    : HttpServerResponse.unsafeJson({}, { status: 202 });

const eventsRoute = Effect.flatMap(SlackDoor, (door) =>
  Effect.flatMap(raw, door.events)
).pipe(Effect.map(replyOf), Effect.catchTags(doorRefusals));

const startRoute = asAdmin((caller) =>
  caller.credential === "session"
    ? Effect.flatMap(SlackOAuth, (oauth) =>
        oauth.start(caller.orgId, caller.principal)
      ).pipe(
        Effect.map((url) =>
          HttpServerResponse.unsafeJson({ url }, { headers: navigationHeaders })
        ),
        Effect.catchTag("StoreUnavailable", doorRefusals.StoreUnavailable)
      )
    : Effect.succeed(refusal(403, { error: "session_admin_required" }))
);

const sessionCaller = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const callers = yield* Callers;
  const caller = yield* callers.resolve(new Headers(request.headers));
  return caller.credential === "session" && caller.role !== "member"
    ? Option.some(caller)
    : Option.none();
});

const callbackRoute = Effect.gen(function* () {
  const app = yield* SlackApp;
  const land = (path: string) =>
    HttpServerResponse.redirect(new URL(path, app.redirectUri).href, {
      headers: navigationHeaders,
    });
  const finish = (result: Result) => land(`/sources?slack=${result}`);
  return yield* Effect.gen(function* () {
    const { state, code, error } =
      yield* HttpServerRequest.schemaSearchParams(Callback);
    if (error === "access_denied") {
      return finish("cancelled");
    }
    const caller = yield* sessionCaller;
    if (error || !code || Option.isNone(caller)) {
      return finish("failed");
    }
    const oauth = yield* SlackOAuth;
    const installed = yield* oauth.callback({
      code,
      state,
      orgId: caller.value.orgId,
      userId: caller.value.principal,
    });
    return land(
      `/sources?${new URLSearchParams({ slack: "connected", source: installed.sourceId })}`
    );
  }).pipe(
    Effect.catchTag("WorkspaceClaimed", () =>
      Effect.succeed(finish("conflict"))
    ),
    Effect.tapErrorCause((cause) =>
      Effect.logWarning("ledger slack setup failed", cause)
    ),
    Effect.catchAll(() => Effect.succeed(finish("failed")))
  );
});

export const slackRoutes = HttpRouter.empty.pipe(
  HttpRouter.post(EVENTS_PATH, eventsRoute),
  HttpRouter.post(SLACK_START_PATH, startRoute),
  HttpRouter.get(SLACK_CALLBACK_PATH, callbackRoute),
  HttpRouter.concat(slackChannelRoutes)
);
