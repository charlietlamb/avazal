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
import { memberActor } from "../../../schema/person-of";
import { AppendRequest } from "../../../store/append-request";
import { EventStore } from "../../../store/event-store";
import {
  isAccessLost,
  isSlackFailure,
  type PersonalWriteRefused,
  SlackApi,
  type SlackFailure,
} from "../api/slack-api";
import { SlackLimits } from "../api/slack-budget";
import {
  conversationsInfo,
  conversationsJoin,
  conversationsList,
  isExternal,
  isRestricted,
  usersConversations,
} from "../api/slack-methods";
import { type BackfillEstimate, estimateBackfill } from "../backfill/estimate";
import { SlackLifecycle } from "../lifecycle/slack-lifecycle";
import type { HolderPick } from "../store/connection-repository";
import { type Holder, SlackConnections } from "../store/slack-connections";
import { SlackInstalls } from "../store/slack-installs";
import { SlackTargetsStore } from "../store/slack-targets-store";
import type { TargetRow } from "../store/targets-repository";
import {
  type Actor,
  BACKFILL_DEPTHS,
  ChooseForbidden,
  DEFAULT_BACKFILL_DAYS,
  InstallMissing,
  NotChoosable,
  type Via,
} from "./choice";

const decodeAppend = Schema.decodeUnknown(AppendRequest);

export interface ChannelItem {
  readonly backfill:
    | { readonly pages: number; readonly state: string }
    | undefined;
  readonly backfillDays: number | undefined;
  readonly id: string;
  readonly joined: boolean | undefined;
  readonly memberCount: number | undefined;
  readonly name: string;
  readonly pauseReason: string | undefined;
  readonly restricted: boolean;
  readonly shared: boolean;
  readonly state: string | undefined;
}

export interface ChannelList {
  readonly estimates: Readonly<Record<number, BackfillEstimate>>;
  readonly items: readonly ChannelItem[];
  readonly nextCursor: string | undefined;
}

type ListFailure = StoreUnavailable | SlackFailure | InstallMissing;

type Failure = ListFailure | NotChoosable | ChooseForbidden;

export class SlackTargets extends Context.Tag("@avazal/ledger/SlackTargets")<
  SlackTargets,
  {
    readonly list: (
      orgId: string,
      sourceId: string,
      userId: string,
      cursor: string | undefined,
      via?: Via
    ) => Effect.Effect<ChannelList, ListFailure>;
    readonly choose: (
      orgId: string,
      sourceId: string,
      actor: Actor,
      choice: { readonly channel: string; readonly backfillDays: number },
      via?: Via
    ) => Effect.Effect<void, Failure>;
    readonly deselect: (
      orgId: string,
      sourceId: string,
      actor: Actor,
      channel: string,
      via?: Via
    ) => Effect.Effect<void, Failure>;
    readonly save: (
      orgId: string,
      sourceId: string,
      actor: Actor,
      channels: readonly string[],
      via?: Via
    ) => Effect.Effect<void, Failure>;
  }
>() {}

const CONNECT_FIRST = {
  personal: "Connect your Slack account first",
  organization: "Connect Slack for the organization first",
} satisfies Record<Via, string>;

const PUBLIC_ONLY =
  "The organization records only public channels that aren't archived or shared";

const BOT_ONLY = "Only the organization connection can add Avazal to a channel";

const pickOf = (userId: string, via: Via): HolderPick =>
  via === "organization" ? { bot: true } : { userId };

const isLive = ({ state }: TargetRow) =>
  state === "recording" || state === "paused";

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

    const connection = (
      orgId: string,
      sourceId: string,
      userId: string,
      via: Via
    ) =>
      Effect.gen(function* () {
        const install = yield* installs.read(orgId, sourceId);
        const holder = yield* connections.holder(
          orgId,
          sourceId,
          pickOf(userId, via)
        );
        if (Option.isNone(install) || Option.isNone(holder)) {
          return yield* new InstallMissing({ hint: CONNECT_FIRST[via] });
        }
        return { install: install.value, holder: holder.value };
      });

    const authorize = (actor: Actor, via: Via) =>
      via === "organization" && actor.role !== "admin"
        ? Effect.fail(
            new ChooseForbidden({
              hint: "Only admins choose channels for the organization",
            })
          )
        : Effect.void;

    const controls = (
      orgId: string,
      sourceId: string,
      actor: Actor,
      via: Via
    ) =>
      via === "organization"
        ? Effect.succeed((row: TargetRow) => !row.restricted)
        : Effect.map(
            connections.channelsOf(orgId, sourceId, actor.userId),
            (mine) => (row: TargetRow) => mine.has(row.target)
          );

    const guarded = <A, E extends SlackFailure | PersonalWriteRefused>(
      orgId: string,
      sourceId: string,
      failed: { readonly channel?: string; readonly holder: Holder },
      call: Effect.Effect<A, E, SlackApi>
    ) =>
      call.pipe(
        withApi,
        Effect.tapError((failure) =>
          failure._tag === "PersonalWriteRefused"
            ? Effect.void
            : lifecycle.callFailed(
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

    const memberOf = (
      orgId: string,
      sourceId: string,
      holder: Holder,
      info: { readonly id: string; readonly is_member: boolean },
      via: Via
    ) =>
      Effect.gen(function* () {
        if (via === "personal" || info.is_member) {
          return holder.slackUserId;
        }
        const person = yield* connections.holder(orgId, sourceId, {
          channel: info.id,
          bot: false,
        });
        if (Option.isSome(person)) {
          return person.value.slackUserId;
        }
        yield* guarded(
          orgId,
          sourceId,
          { holder, channel: info.id },
          conversationsJoin(sourceId, holder, info.id)
        ).pipe(
          Effect.catchTag(
            "PersonalWriteRefused",
            () => new NotChoosable({ hint: BOT_ONLY })
          )
        );
        return holder.slackUserId;
      });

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
        const request = yield* decodeAppend({
          sourceId,
          mode: "live",
          items: [
            {
              logicalId: `${sourceId}:target:${detail.channel}:${kind}:${detail.generation}`,
              target: detail.channel,
              refTier: "asserted",
              basis: "avazal",
              event: {
                type: `avazal.source.target_${kind}`,
                subject: `source:${sourceId}`,
                title: `${kind === "added" ? "Started" : "Stopped"} recording #${detail.name}`,
                occurredAt: DateTime.formatIso(at),
                actor: memberActor(actor.userId),
                data: {
                  target: detail.channel,
                  name: detail.name,
                  ...(detail.restricted ? { restricted: true } : {}),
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
      list: (orgId, sourceId, userId, cursor, via = "personal") =>
        Effect.gen(function* () {
          const { holder } = yield* connection(orgId, sourceId, userId, via);
          const page = yield* guarded(
            orgId,
            sourceId,
            { holder },
            (via === "organization" ? conversationsList : usersConversations)(
              sourceId,
              holder.token,
              cursor
            )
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
            items: page.channels
              .filter((channel) => via === "personal" || !isRestricted(channel))
              .map((channel): ChannelItem => {
                const target = chosen.get(channel.id);
                return {
                  id: channel.id,
                  name: channel.name,
                  joined:
                    via === "organization" ? channel.is_member : undefined,
                  memberCount: channel.num_members ?? undefined,
                  restricted: isRestricted(channel),
                  shared: isExternal(channel),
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

      choose: (
        orgId,
        sourceId,
        actor,
        { channel, backfillDays },
        via = "personal"
      ) =>
        Effect.gen(function* () {
          yield* authorize(actor, via);
          const { install, holder } = yield* connection(
            orgId,
            sourceId,
            actor.userId,
            via
          );
          const info = yield* guarded(
            orgId,
            sourceId,
            { holder, channel },
            conversationsInfo(sourceId, holder.token, channel)
          ).pipe(
            Effect.catchIf(
              (failure) =>
                via === "organization" &&
                isSlackFailure(failure) &&
                isAccessLost(failure),
              () => new NotChoosable({ hint: PUBLIC_ONLY })
            )
          );
          const restricted = isRestricted(info);
          if (via === "organization" && (info.is_archived || restricted)) {
            return yield* new NotChoosable({ hint: PUBLIC_ONLY });
          }
          if (via === "personal" && (info.is_archived || !info.is_member)) {
            return yield* new NotChoosable({
              hint: "Only channels you're in and that aren't archived can be recorded",
            });
          }
          const member = yield* memberOf(orgId, sourceId, holder, info, via);
          const generation = yield* store.choose(orgId, sourceId, channel, {
            backfillDays,
            chosenBy: actor.userId,
            member,
            name: info.name,
            restricted,
            teamId: info.context_team_id ?? install.team_id,
            topic: info.topic?.value ?? "",
            via,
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
          Effect.annotateLogs({ sourceId, via }),
          Effect.withSpan("SlackTargets.choose")
        ),

      deselect: (orgId, sourceId, actor, channel, via = "personal") =>
        Effect.gen(function* () {
          yield* authorize(actor, via);
          yield* connection(orgId, sourceId, actor.userId, via);
          const controlled = yield* controls(orgId, sourceId, actor, via);
          const known = (yield* store.list(orgId, sourceId)).find(
            ({ target }) => target === channel
          );
          if (known === undefined) {
            return;
          }
          if (!controlled(known)) {
            return yield* new NotChoosable({
              hint:
                via === "organization"
                  ? "The organization stops only public channels"
                  : "Only channels you're in can be stopped",
            });
          }
          const generation = yield* store.deselect(orgId, sourceId, channel);
          if (generation === undefined) {
            return;
          }
          yield* record(orgId, sourceId, "removed", actor, {
            channel,
            generation,
            name: known.name || channel,
            restricted: known.restricted,
          });
        }).pipe(
          Effect.annotateLogs({ sourceId, via }),
          Effect.withSpan("SlackTargets.deselect")
        ),

      save: (orgId, sourceId, actor, channels, via = "personal") =>
        Effect.gen(function* () {
          yield* authorize(actor, via);
          const wanted = new Set(channels);
          const controlled = yield* controls(orgId, sourceId, actor, via);
          const live = (yield* store.list(orgId, sourceId)).filter(isLive);
          for (const row of live) {
            if (controlled(row) && !wanted.has(row.target)) {
              yield* targets.deselect(orgId, sourceId, actor, row.target, via);
            }
          }
          const recording = new Set(live.map(({ target }) => target));
          for (const channel of wanted) {
            if (!recording.has(channel)) {
              yield* targets.choose(
                orgId,
                sourceId,
                actor,
                { channel, backfillDays: DEFAULT_BACKFILL_DAYS },
                via
              );
            }
          }
        }).pipe(Effect.withSpan("SlackTargets.save")),
    });
    return targets;
  })
);
