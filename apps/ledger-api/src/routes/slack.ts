import { doorRefusals } from "@avazal/ledger/intake/door-route";
import {
  SlackDoor,
  type SlackReply,
} from "@avazal/ledger/sources/slack/door/slack-door";
import { SlackOAuth } from "@avazal/ledger/sources/slack/install/slack-oauth";
import { SlackApp } from "@avazal/ledger/sources/slack/slack-app";
import {
  EVENTS_PATH,
  SHARED_EVENTS_PATH,
} from "@avazal/ledger/sources/slack/slack-scopes";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { Callers } from "../auth/callers";

export const SLACK_CALLBACK_PATH = "/api/ledger/slack/callback";

const Callback = Schema.Struct({
  state: Schema.String.pipe(Schema.maxLength(256)),
  code: Schema.optional(Schema.String.pipe(Schema.maxLength(1024))),
  error: Schema.optional(Schema.String),
});

type Result = "connected" | "cancelled" | "failed" | "conflict";

const navigationHeaders = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
};

const replyOf = (reply: SlackReply) =>
  reply._tag === "challenge"
    ? HttpServerResponse.unsafeJson({ challenge: reply.challenge })
    : HttpServerResponse.unsafeJson({}, { status: 202 });

const eventsRoute = Effect.flatMap(SlackDoor, (door) =>
  Effect.flatMap(door.read, door.events)
).pipe(Effect.map(replyOf), Effect.catchTags(doorRefusals));

const sessionCaller = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const callers = yield* Callers;
  const caller = yield* callers.navigation(new Headers(request.headers));
  return caller.credential === "session" ? Option.some(caller) : Option.none();
});

const callbackRoute = Effect.gen(function* () {
  const app = yield* SlackApp;
  const finish = (result: Result, extra: Record<string, string> = {}) =>
    HttpServerResponse.redirect(
      new URL(
        `/sources?${new URLSearchParams({ slack: result, ...extra })}`,
        app.redirectUri
      ).href,
      { headers: navigationHeaders }
    );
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
    return finish("connected", {
      source: installed.sourceId,
      ...(installed.organization ? { via: "organization" } : {}),
    });
  }).pipe(
    Effect.catchTag("WorkspaceClaimed", (claimed) =>
      Effect.as(
        Effect.logWarning("ledger slack workspace claimed by another org").pipe(
          Effect.annotateLogs({
            orgId: claimed.orgId,
            claimedBy: claimed.claimedBy,
            workspaceKey: claimed.workspaceKey,
            team: claimed.team,
          })
        ),
        finish("conflict", { team: claimed.team })
      )
    ),
    Effect.tapErrorCause((cause) =>
      Effect.logWarning("ledger slack setup failed", cause)
    ),
    Effect.catchAll(() => Effect.succeed(finish("failed")))
  );
});

export const slackRoutes = HttpRouter.empty.pipe(
  HttpRouter.post(EVENTS_PATH, eventsRoute),
  HttpRouter.post(SHARED_EVENTS_PATH, eventsRoute),
  HttpRouter.get(SLACK_CALLBACK_PATH, callbackRoute)
);
