import {
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  type Redacted,
  Schedule,
} from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { isSlackFailure, SlackApi } from "../api/slack-api";
import { isRestricted, usersConversations } from "../api/slack-methods";
import type { Membership } from "../store/connection-repository";
import { SlackConnections } from "../store/slack-connections";
import { SlackLifecycle } from "./slack-lifecycle";

const SYNC_EVERY = Duration.hours(1);
const SWEEP_EVERY = Duration.minutes(5);
const BATCH = 20;

export interface Connected {
  readonly orgId: string;
  readonly slackUserId: string;
  readonly sourceId: string;
}

export class MembershipSync extends Context.Tag(
  "@avazal/ledger/MembershipSync"
)<
  MembershipSync,
  {
    readonly sync: (
      connected: Connected
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never, never, never>;
  }
>() {}

export const MembershipSyncLive = Layer.effect(
  MembershipSync,
  Effect.gen(function* () {
    const api = yield* SlackApi;
    const connections = yield* SlackConnections;
    const lifecycle = yield* SlackLifecycle;

    const pages = (sourceId: string, token: Redacted.Redacted) =>
      Effect.iterate(
        {
          cursor: undefined as string | undefined,
          seen: [] as readonly Membership[],
          done: false,
        },
        {
          while: (state) => !state.done,
          body: (state) =>
            Effect.map(
              usersConversations(sourceId, token, state.cursor),
              (page) => ({
                cursor: page.nextCursor,
                done: page.nextCursor === undefined,
                seen: [
                  ...state.seen,
                  ...page.channels.map((channel) => ({
                    id: channel.id,
                    name: channel.name,
                    restricted: isRestricted(channel),
                  })),
                ],
              })
            ),
        }
      ).pipe(Effect.map((state) => state.seen));

    const sync = ({ orgId, sourceId, slackUserId }: Connected) =>
      Effect.gen(function* () {
        const holder = yield* connections.holder(orgId, sourceId, {
          slackUserId,
        });
        if (Option.isNone(holder)) {
          return;
        }
        const channels = yield* pages(sourceId, holder.value.token).pipe(
          Effect.provideService(SlackApi, api)
        );
        yield* connections.memberships(orgId, sourceId, slackUserId, channels);
      }).pipe(
        Effect.catchIf(isSlackFailure, (failure) =>
          lifecycle.callFailed({ orgId, sourceId }, { slackUserId }, failure)
        ),
        Effect.annotateLogs({ sourceId }),
        Effect.withSpan("MembershipSync.sync")
      );

    const runOnce = Effect.flatMap(
      connections.dueSyncs(SYNC_EVERY, BATCH),
      (due) =>
        Effect.as(
          Effect.forEach(
            due,
            (row) =>
              sync({
                orgId: row.org_id,
                sourceId: row.source_id,
                slackUserId: row.slack_user_id,
              }),
            { discard: true }
          ),
          due.length
        )
    ).pipe(Effect.withSpan("MembershipSync.runOnce"));

    const run = runOnce.pipe(
      Effect.catchAll((error) =>
        Effect.logWarning("membership sync failed", error)
      ),
      Effect.repeat(Schedule.spaced(SWEEP_EVERY))
    ) as Effect.Effect<never>;

    return MembershipSync.of({ sync, runOnce, run });
  })
);
