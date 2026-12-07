import type { SourceConnectorsShape } from "@avazal/ledger/api/sources/source-connectors";
import { notFound } from "@avazal/ledger/api/sources/source-guards";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { ProviderUnreachable } from "@avazal/ledger/intake/intake-errors";
import type { StoreUnavailable } from "@avazal/ledger/schema/errors";
import type { SlackFailure } from "@avazal/ledger/sources/slack/api/slack-api";
import { SlackOAuth } from "@avazal/ledger/sources/slack/install/slack-oauth";
import {
  ChooseForbidden,
  type InstallMissing,
  type NotChoosable,
  SlackActors,
} from "@avazal/ledger/sources/slack/targets/choice";
import { SlackTargets } from "@avazal/ledger/sources/slack/targets/slack-targets";
import { select } from "@avazal/ledger/store/store-call";
import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";

const unreachable = () =>
  Effect.fail(
    new ProviderUnreachable({
      hint: "Slack didn't answer. Try again in a minute.",
    })
  );

const failures = <A>(
  effect: Effect.Effect<
    A,
    | StoreUnavailable
    | SlackFailure
    | ChooseForbidden
    | NotChoosable
    | InstallMissing
  >
) =>
  Effect.catchTags(effect, {
    InstallMissing: () => Effect.fail(notFound),
    SlackApiError: unreachable,
    SlackUnreachable: unreachable,
  });

const Install = Schema.Struct({ id: Schema.String, team_id: Schema.String });

export const makeSlackConnector = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const services = Option.all({
    oauth: yield* Effect.serviceOption(SlackOAuth),
    targets: yield* Effect.serviceOption(SlackTargets),
    actors: yield* Effect.serviceOption(SlackActors),
  });
  const slack = Effect.orDie(services);
  const connector: SourceConnectorsShape["slack"] = {
    available: Option.isSome(services),
    connect: (caller) =>
      Effect.flatMap(slack, ({ oauth }) =>
        oauth.start(caller.orgId, caller.principal)
      ),
    details: (orgId) =>
      Effect.map(
        select(
          db,
          Install,
          sql`select s.id, coalesce(i.team_id, '') as team_id from ledger.sources s
            left join ledger.slack_installs i on i.org_id = s.org_id and i.source_id = s.id
            where s.org_id = ${orgId} and s.kind = 'slack'`
        ),
        (rows) =>
          new Map(
            rows.map((row) => [row.id, { detail: { teamId: row.team_id } }])
          )
      ),
    targets: {
      adminOnly: false,
      list: (orgId, sourceId, cursor) =>
        Effect.flatMap(slack, ({ targets }) =>
          targets.list(orgId, sourceId, cursor)
        ).pipe(
          Effect.map((page) => ({
            items: page.items.map((channel) => ({
              id: channel.id,
              name: channel.name,
              recorded:
                channel.state === "recording" || channel.state === "paused",
              ...(channel.state === "paused" ? { paused: true } : {}),
              ...(channel.memberCount === undefined
                ? {}
                : { members: channel.memberCount }),
            })),
            nextCursor: page.nextCursor ?? null,
          })),
          failures,
          Effect.catchTags({
            ChooseForbidden: Effect.die,
            NotChoosable: Effect.die,
          })
        ),
      set: (caller, sourceId, ids) =>
        Effect.gen(function* () {
          const { targets, actors } = yield* slack;
          const actor = yield* Effect.flatMap(
            actors.fromUser(caller.orgId, caller.principal),
            Option.match({
              onNone: () =>
                Effect.fail(
                  new ChooseForbidden({ hint: "Join the org first" })
                ),
              onSome: Effect.succeed,
            })
          );
          yield* targets.save(caller.orgId, sourceId, actor, ids);
        }).pipe(failures),
    },
  };
  return connector;
});
