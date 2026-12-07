import {
  Clock,
  Context,
  DateTime,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { OrganizationId } from "../../../schema/ids";
import { AppendRequest } from "../../../store/append-request";
import { EventStore } from "../../../store/event-store";
import { SlackApi, type SlackFailure } from "../api/slack-api";
import { SlackLimits } from "../api/slack-budget";
import {
  conversationsInfo,
  isRestricted,
  usersConversations,
} from "../api/slack-methods";
import { type BackfillEstimate, estimateBackfill } from "../backfill/estimate";
import { SlackLifecycle } from "../lifecycle/slack-lifecycle";
import { type Holder, SlackConnections } from "../store/slack-connections";
import { SlackInstalls } from "../store/slack-installs";
import { SlackTargetsStore } from "../store/slack-targets-store";
import {
  type Actor,
  BACKFILL_DEPTHS,
  DEFAULT_BACKFILL_DAYS,
  InstallMissing,
  NotChoosable,
} from "./choice";

const decodeAppend = Schema.decodeUnknown(AppendRequest);

export interface ChannelItem {
  readonly backfill:
    | { readonly pages: number; readonly state: string }
    | undefined;
  readonly backfillDays: number | undefined;
  readonly id: string;
  readonly memberCount: number | undefined;
  readonly name: string;
  readonly pauseReason: string | undefined;
  readonly restricted: boolean;
  readonly state: string | undefined;
}

export interface ChannelList {
  readonly estimates: Readonly<Record<number, BackfillEstimate>>;
  readonly items: readonly ChannelItem[];
  readonly nextCursor: string | undefined;
}

type ListFailure = StoreUnavailable | SlackFailure | InstallMissing;

type Failure = ListFailure | NotChoosable;

export class SlackTargets extends Context.Tag("@avazal/ledger/SlackTargets")<
  SlackTargets,
  {
    readonly list: (
      orgId: string,
      sourceId: string,
      userId: string,
      cursor: string | undefined
    ) => Effect.Effect<ChannelList, ListFailure>;
    readonly choose: (
      orgId: string,
      sourceId: string,
      actor: Actor,
      choice: { readonly channel: string; readonly backfillDays: number }
    ) => Effect.Effect<void, Failure>;
    readonly deselect: (
      orgId: string,
      sourceId: string,
      actor: Actor,
      channel: string
    ) => Effect.Effect<void, Failure>;
    readonly save: (
      orgId: string,
      sourceId: string,
      actor: Actor,
      channels: readonly string[]
    ) => Effect.Effect<void, Failure>;
  }
>() {}

export const SlackTargetsLive = Layer.effect(
  SlackTargets,
  Effect.gen(function* () {
    const api = yield* SlackApi;
    const limits = yield* SlackLimits;
    const installs = yield* SlackInstalls;
    const connections = yield* SlackConnections;
    const store = yield* SlackTargetsStore;
    const events = yield* EventStore;
    const lifecycle = yield* SlackLifecycle;
    const withApi = Effect.provideService(SlackApi, api);

    const connection = (orgId: string, sourceId: string, userId: string) =>
      Effect.gen(function* () {
        const install = yield* installs.read(orgId, sourceId);
        const holder = yield* connections.holder(orgId, sourceId, { userId });
        if (Option.isNone(install) || Option.isNone(holder)) {
          return yield* new InstallMissing({
            hint: "Connect your Slack account first",
          });
        }
        return { install: install.value, holder: holder.value };
      });

    const guarded = <A>(
      orgId: string,
      sourceId: string,
      failed: { readonly channel?: string; readonly holder: Holder },
      call: Effect.Effect<A, SlackFailure, SlackApi>
    ) =>
      call.pipe(
        withApi,
        Effect.tapError((failure) =>
          lifecycle.callFailed(
            { orgId, sourceId },
            {
              slackUserId: failed.holder.slackUserId,
              ...(failed.channel === undefined
                ? {}
                : { channel: failed.channel }),
            },
            failure
          )
        )
      );

    const record = (
      orgId: string,
      sourceId: string,
      kind: "added" | "removed",
      actor: Actor,
      detail: {
        readonly channel: string;
        readonly generation: number;
        readonly name: string;
        readonly restricted: boolean;
        readonly backfillDays?: number;
      }
    ) =>
      Effect.gen(function* () {
        const at = DateTime.unsafeMake(yield* Clock.currentTimeMillis);
        const label = detail.restricted
          ? "A private Slack channel"
          : `Slack channel #${detail.name}`;
        const request = yield* decodeAppend({
          sourceId,
          mode: "live",
          items: [
            {
              logicalId: `${sourceId}:target:${detail.channel}:${kind}:${detail.generation}`,
              refTier: "asserted",
              basis: "avazal",
              event: {
                type: `avazal.source.target_${kind}`,
                subject: `source:${sourceId}`,
                title: `${label} ${kind === "added" ? "recorded" : "stopped"}`,
                occurredAt: DateTime.formatIso(at),
                actor: `avazal:user:${actor.userId}`,
                data: {
                  target: detail.channel,
                  ...(detail.restricted ? {} : { name: detail.name }),
                  generation: detail.generation,
                  chosenBy: actor.userId,
                  ...(detail.backfillDays === undefined
                    ? {}
                    : { backfillDays: detail.backfillDays }),
                },
              },
            },
          ],
        }).pipe(Effect.orDie);
        yield* events.append(OrganizationId.make(orgId), request);
      });

    const targets: SlackTargets["Type"] = SlackTargets.of({
      list: (orgId, sourceId, userId, cursor) =>
        Effect.gen(function* () {
          const { holder } = yield* connection(orgId, sourceId, userId);
          const page = yield* guarded(
            orgId,
            sourceId,
            { holder },
            usersConversations(sourceId, holder.token, cursor)
          );
          const chosen = new Map(
            (yield* store.list(orgId, sourceId)).map((row) => [row.target, row])
          );
          return {
            nextCursor: page.nextCursor,
            estimates: Object.fromEntries(
              BACKFILL_DEPTHS.map((days) => [
                days,
                estimateBackfill(days, limits),
              ])
            ),
            items: page.channels.map((channel): ChannelItem => {
              const target = chosen.get(channel.id);
              return {
                id: channel.id,
                name: channel.name,
                memberCount: channel.num_members ?? undefined,
                restricted: isRestricted(channel),
                state: target?.state,
                backfillDays: target?.backfill_days,
                pauseReason: target?.pause_reason ?? undefined,
                backfill:
                  target?.backfill_state == null
                    ? undefined
                    : {
                        state: target.backfill_state,
                        pages: target.backfill_pages ?? 0,
                      },
              };
            }),
          } satisfies ChannelList;
        }).pipe(Effect.withSpan("SlackTargets.list")),

      choose: (orgId, sourceId, actor, { channel, backfillDays }) =>
        Effect.gen(function* () {
          const { install, holder } = yield* connection(
            orgId,
            sourceId,
            actor.userId
          );
          const info = yield* guarded(
            orgId,
            sourceId,
            { holder, channel },
            conversationsInfo(sourceId, holder.token, channel)
          );
          if (info.is_archived || !info.is_member) {
            return yield* new NotChoosable({
              hint: "Only channels you're in and that aren't archived can be recorded",
            });
          }
          const restricted = isRestricted(info);
          const generation = yield* store.choose(orgId, sourceId, channel, {
            backfillDays,
            chosenBy: actor.userId,
            member: holder.slackUserId,
            name: info.name,
            restricted,
            teamId: info.context_team_id ?? install.team_id,
            topic: info.topic?.value ?? "",
          });
          if (generation === undefined) {
            return;
          }
          yield* record(orgId, sourceId, "added", actor, {
            channel,
            generation,
            name: info.name,
            restricted,
            backfillDays,
          });
          if (backfillDays > 0) {
            yield* store.startBackfill(
              orgId,
              sourceId,
              channel,
              generation,
              backfillDays
            );
          }
        }).pipe(
          Effect.annotateLogs({ sourceId }),
          Effect.withSpan("SlackTargets.choose")
        ),

      deselect: (orgId, sourceId, actor, channel) =>
        Effect.gen(function* () {
          yield* connection(orgId, sourceId, actor.userId);
          const mine = yield* connections.channelsOf(
            orgId,
            sourceId,
            actor.userId
          );
          if (!mine.has(channel)) {
            return yield* new NotChoosable({
              hint: "Only channels you're in can be stopped",
            });
          }
          const known = (yield* store.list(orgId, sourceId)).find(
            ({ target }) => target === channel
          );
          const generation = yield* store.deselect(orgId, sourceId, channel);
          if (generation === undefined) {
            return;
          }
          yield* record(orgId, sourceId, "removed", actor, {
            channel,
            generation,
            name: known?.name || channel,
            restricted: known?.restricted ?? true,
          });
        }).pipe(
          Effect.annotateLogs({ sourceId }),
          Effect.withSpan("SlackTargets.deselect")
        ),

      save: (orgId, sourceId, actor, channels) =>
        Effect.gen(function* () {
          const wanted = new Set(channels);
          const mine = yield* connections.channelsOf(
            orgId,
            sourceId,
            actor.userId
          );
          const recording = new Set(
            (yield* store.list(orgId, sourceId))
              .filter(
                ({ state }) => state === "recording" || state === "paused"
              )
              .map(({ target }) => target)
          );
          for (const channel of recording) {
            if (mine.has(channel) && !wanted.has(channel)) {
              yield* targets.deselect(orgId, sourceId, actor, channel);
            }
          }
          for (const channel of wanted) {
            if (!recording.has(channel)) {
              yield* targets.choose(orgId, sourceId, actor, {
                channel,
                backfillDays: DEFAULT_BACKFILL_DAYS,
              });
            }
          }
        }).pipe(Effect.withSpan("SlackTargets.save")),
    });
    return targets;
  })
);
