import {
  badRequest,
  doorRefusals,
  refusal,
} from "@avazal/ledger/intake/door-route";
import {
  ChooseForbidden,
  type InstallMissing,
  type NotChoosable,
  SlackActors,
} from "@avazal/ledger/sources/slack/targets/choice";
import { SlackTargets } from "@avazal/ledger/sources/slack/targets/slack-targets";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { asWriter } from "./ledger-writer";

export const CHANNELS_LIST_PATH = "/v1/sources.slack.channels.list";
export const CHANNELS_SAVE_PATH = "/v1/sources.slack.channels.save";

const SourceRef = { sourceId: Schema.String };

const ListBody = Schema.Struct({
  ...SourceRef,
  cursor: Schema.optional(Schema.String),
});

const SaveBody = Schema.Struct({
  ...SourceRef,
  channels: Schema.Array(Schema.String),
});

const refusals = Effect.catchTags({
  ParseError: badRequest,
  RequestError: badRequest,
  ChooseForbidden: (error: ChooseForbidden) =>
    Effect.succeed(refusal(403, error)),
  NotChoosable: (error: NotChoosable) => Effect.succeed(refusal(422, error)),
  InstallMissing: (error: InstallMissing) =>
    Effect.succeed(refusal(404, error)),
  SlackApiError: () => Effect.succeed(refusal(502, { error: "slack_refused" })),
  SlackUnreachable: () =>
    Effect.succeed(refusal(502, { error: "slack_unreachable" })),
  StoreUnavailable: doorRefusals.StoreUnavailable,
});

const actorOf = (orgId: string, userId: string) =>
  Effect.flatMap(SlackActors, (actors) => actors.fromUser(orgId, userId)).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () =>
          Effect.fail(new ChooseForbidden({ hint: "Join the org first" })),
        onSome: Effect.succeed,
      })
    )
  );

const listRoute = asWriter((caller) =>
  Effect.gen(function* () {
    const body = yield* HttpServerRequest.schemaBodyJson(ListBody);
    const targets = yield* SlackTargets;
    const listed = yield* targets.list(
      caller.orgId,
      body.sourceId,
      body.cursor
    );
    return HttpServerResponse.unsafeJson(listed);
  }).pipe(refusals)
);

const saveRoute = asWriter((caller) =>
  Effect.gen(function* () {
    const body = yield* HttpServerRequest.schemaBodyJson(SaveBody);
    const targets = yield* SlackTargets;
    const actor = yield* actorOf(caller.orgId, caller.principal);
    yield* targets.save(caller.orgId, body.sourceId, actor, body.channels);
    return HttpServerResponse.unsafeJson({});
  }).pipe(refusals)
);

export const slackChannelRoutes = HttpRouter.empty.pipe(
  HttpRouter.post(CHANNELS_LIST_PATH, listRoute),
  HttpRouter.post(CHANNELS_SAVE_PATH, saveRoute)
);
