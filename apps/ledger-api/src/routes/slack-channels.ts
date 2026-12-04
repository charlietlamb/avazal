import { doorRefusals, refusal } from "@avazal/ledger/intake/door-route";
import {
  BACKFILL_DEPTHS,
  ChooseForbidden,
  DEFAULT_BACKFILL_DAYS,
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
export const CHANNELS_SET_PATH = "/v1/sources.slack.channels.set";

const SourceRef = { sourceId: Schema.String };

const ListBody = Schema.Struct({
  ...SourceRef,
  cursor: Schema.optional(Schema.String),
});

const SetBody = Schema.Struct({
  ...SourceRef,
  channel: Schema.String,
  selected: Schema.Boolean,
  backfillDays: Schema.optionalWith(Schema.Literal(...BACKFILL_DEPTHS), {
    default: () => DEFAULT_BACKFILL_DAYS,
  }),
});

const refusals = Effect.catchTags({
  ParseError: () => Effect.succeed(refusal(400, { error: "bad_request" })),
  RequestError: () => Effect.succeed(refusal(400, { error: "bad_request" })),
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

const listRoute = asWriter((grant) =>
  Effect.gen(function* () {
    const body = yield* HttpServerRequest.schemaBodyJson(ListBody);
    const targets = yield* SlackTargets;
    const listed = yield* targets.list(
      grant.organizationId,
      body.sourceId,
      body.cursor
    );
    return HttpServerResponse.unsafeJson(listed);
  }).pipe(refusals)
);

const setRoute = asWriter((grant) =>
  Effect.gen(function* () {
    const body = yield* HttpServerRequest.schemaBodyJson(SetBody);
    const targets = yield* SlackTargets;
    const actor = yield* actorOf(grant.organizationId, grant.userId);
    yield* body.selected
      ? targets.choose(grant.organizationId, body.sourceId, actor, {
          channel: body.channel,
          backfillDays: body.backfillDays,
        })
      : targets.deselect(
          grant.organizationId,
          body.sourceId,
          actor,
          body.channel
        );
    return HttpServerResponse.unsafeJson({});
  }).pipe(refusals)
);

export const slackChannelRoutes = HttpRouter.empty.pipe(
  HttpRouter.post(CHANNELS_LIST_PATH, listRoute),
  HttpRouter.post(CHANNELS_SET_PATH, setRoute)
);
