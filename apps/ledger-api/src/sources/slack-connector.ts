import type { SourceConnectorsShape } from "@avazal/ledger/api/sources/source-connectors";
import { notFound } from "@avazal/ledger/api/sources/source-guards";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { ProviderUnreachable } from "@avazal/ledger/intake/intake-errors";
import { PersonRequired } from "@avazal/ledger/schema/api-errors";
import { SlackOAuth } from "@avazal/ledger/sources/slack/install/slack-oauth";
import { SlackConnections } from "@avazal/ledger/sources/slack/store/slack-connections";
import { SlackInstalls } from "@avazal/ledger/sources/slack/store/slack-installs";
import { slackTeams } from "@avazal/ledger/sources/slack/store/slack-teams";
import {
  ChooseForbidden,
  SlackActors,
  type Via,
} from "@avazal/ledger/sources/slack/targets/choice";
import {
  type ChannelItem,
  SlackTargets,
} from "@avazal/ledger/sources/slack/targets/slack-targets";
import { Effect, Option } from "effect";

const unreachable = () =>
  Effect.fail(
    new ProviderUnreachable({
      hint: "Slack didn't answer. Try again in a minute.",
    })
  );

const failures = {
  InstallMissing: () => Effect.fail(notFound),
  SlackApiError: unreachable,
  SlackUnreachable: unreachable,
};

const targetView = (channel: ChannelItem) => ({
  id: channel.id,
  name: channel.name,
  recorded: channel.state === "recording" || channel.state === "paused",
  ...(channel.state === "paused" ? { paused: true } : {}),
  ...(channel.restricted ? { restricted: true } : {}),
  ...(channel.shared ? { shared: true } : {}),
  ...(channel.joined === undefined ? {} : { joined: channel.joined }),
  ...(channel.memberCount === undefined
    ? {}
    : { members: channel.memberCount }),
});

const viaOf = (organization: boolean): Via =>
  organization ? "organization" : "personal";

export const makeSlackConnector = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const services = Option.all({
    oauth: yield* Effect.serviceOption(SlackOAuth),
    targets: yield* Effect.serviceOption(SlackTargets),
    actors: yield* Effect.serviceOption(SlackActors),
    connections: yield* Effect.serviceOption(SlackConnections),
    installs: yield* Effect.serviceOption(SlackInstalls),
  });
  const slack = Effect.orDie(services);
  const connector: SourceConnectorsShape["slack"] = {
    available: Option.isSome(services),
    personal: true,
    connect: (caller, sourceId, organization) =>
      caller.sessionId === undefined
        ? Effect.fail(
            new PersonRequired({
              hint: "Connect Slack from Sources in the Avazal web app.",
            })
          )
        : Effect.gen(function* () {
            const { oauth, installs } = yield* slack;
            const install =
              sourceId === undefined
                ? Option.none()
                : yield* installs.read(caller.orgId, sourceId);
            return yield* oauth.start(caller.orgId, caller.principal, {
              bot: organization,
              teamId: Option.getOrUndefined(install)?.team_id,
            });
          }),
    details: ({ orgId, person }) =>
      Effect.map(
        slackTeams(db, orgId, person),
        (rows) =>
          new Map(
            rows.map((row) => [
              row.id,
              {
                detail: {
                  ...(row.team_id === null ? {} : { teamId: row.team_id }),
                  connected: row.connected,
                  people: row.people,
                  organization: row.organization,
                },
              },
            ])
          )
      ),
    disconnect: (caller, sourceId, organization) =>
      Effect.flatMap(slack, ({ connections }) =>
        connections.revoke(
          caller.orgId,
          sourceId,
          organization ? { bot: true } : { userId: caller.principal }
        )
      ),
    targets: {
      adminOnly: false,
      list: (caller, sourceId, cursor, organization) =>
        Effect.flatMap(slack, ({ targets }) =>
          targets.list(
            caller.orgId,
            sourceId,
            caller.principal,
            cursor,
            viaOf(organization)
          )
        ).pipe(
          Effect.map((page) => ({
            items: page.items.map(targetView),
            nextCursor: page.nextCursor ?? null,
          })),
          Effect.catchTags(failures)
        ),
      set: (caller, sourceId, ids, organization) =>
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
          yield* targets.save(
            caller.orgId,
            sourceId,
            actor,
            ids,
            viaOf(organization)
          );
        }).pipe(Effect.catchTags(failures)),
    },
  };
  return connector;
});
