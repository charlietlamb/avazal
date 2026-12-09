import { Context, Effect, Layer, Schema } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { OrganizationId } from "../../../schema/ids";
import { AppendRequest } from "../../../store/append-request";
import { EventStore } from "../../../store/event-store";
import { isAccessLost, isRevoked, type SlackFailure } from "../api/slack-api";
import type { ChannelRecord } from "../events/stored-slack";
import {
  type ChannelChange,
  channelChangeOf,
} from "../mapping/channel-mapping";
import { isoOf, messageKey, messageSubject } from "../mapping/message-mapping";
import { SlackChannels } from "../store/slack-channels";
import { SlackConnections } from "../store/slack-connections";
import { SlackInstalls } from "../store/slack-installs";
import { SlackPurgeStore } from "../store/slack-purge-store";

const ARCHIVED = "archived";

export interface Installed {
  readonly orgId: string;
  readonly sourceId: string;
}

const decodeAppend = Schema.decodeUnknown(AppendRequest);

export class SlackLifecycle extends Context.Tag(
  "@avazal/ledger/SlackLifecycle"
)<
  SlackLifecycle,
  {
    readonly deleteMessage: (
      install: Installed,
      message: {
        readonly author: string | undefined;
        readonly channel: string;
        readonly channelName: string;
        readonly teamId: string;
        readonly ts: string;
      },
      deletedAt: number
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly recordChange: (
      install: Installed,
      channel: ChannelRecord,
      change: ChannelChange,
      at: { readonly eventId: string; readonly eventTime: number },
      user: string | undefined
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly shredChannel: (
      install: Installed,
      channelId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly pause: (
      install: Installed,
      channelId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly resume: (
      install: Installed,
      channelId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly restrict: (
      install: Installed,
      channelId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly membership: (
      install: Installed,
      change: MembershipChange
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly revoke: (
      install: Installed,
      slackUserIds: readonly string[]
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly renamed: (
      install: Installed,
      channelId: string,
      name: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly uninstalled: (
      install: Installed,
      noticeSeconds: number
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly callFailed: (
      install: Installed,
      failed: { readonly channel?: string; readonly slackUserId: string },
      failure: SlackFailure
    ) => Effect.Effect<void, StoreUnavailable>;
  }
>() {}

export interface MembershipChange {
  readonly channel: string;
  readonly joined: boolean;
  readonly users: readonly string[];
}

export const SlackLifecycleLive = Layer.effect(
  SlackLifecycle,
  Effect.gen(function* () {
    const events = yield* EventStore;
    const channels = yield* SlackChannels;
    const installs = yield* SlackInstalls;
    const connections = yield* SlackConnections;
    const purge = yield* SlackPurgeStore;

    const shredChannel = (install: Installed, channelId: string) =>
      purge.shredChannel(install.orgId, install.sourceId, channelId);

    const membership = (install: Installed, change: MembershipChange) =>
      connections
        .membership(install.orgId, install.sourceId, change)
        .pipe(Effect.withSpan("SlackLifecycle.membership"));

    const revoke = (install: Installed, slackUserIds: readonly string[]) =>
      connections
        .revoke(install.orgId, install.sourceId, { slackUserIds })
        .pipe(Effect.asVoid, Effect.withSpan("SlackLifecycle.revoke"));

    return SlackLifecycle.of({
      deleteMessage: (install, message, deletedAt) =>
        Effect.gen(function* () {
          const key = messageKey(message.channel, message.ts);
          const named = message.channelName
            ? {
                data: { channelName: message.channelName },
                provenance: { "data.channelName": "human" },
              }
            : { data: {}, provenance: {} };
          yield* purge.eraseMessage(
            install.orgId,
            install.sourceId,
            message.channel,
            key
          );
          const request = yield* decodeAppend({
            sourceId: install.sourceId,
            mode: "live",
            items: [
              {
                logicalId: `${install.sourceId}:${key}:deleted`,
                target: message.channel,
                refTier: "verified",
                basis: "slack",
                event: {
                  type: "slack.message.deleted",
                  subject: messageSubject(message.channel, message.ts),
                  title: "Deleted in Slack",
                  occurredAt: new Date(deletedAt * 1000).toISOString(),
                  actor:
                    message.author === undefined
                      ? undefined
                      : `slack:user:${message.teamId}:${message.author}`,
                  data: {
                    ts: message.ts,
                    channel: message.channel,
                    ...named.data,
                    teamId: message.teamId,
                    postedAt: isoOf(message.ts),
                    provenance: {
                      "data.ts": "owner",
                      "data.channel": "owner",
                      ...named.provenance,
                      "data.teamId": "owner",
                      occurredAt: "owner",
                    },
                  },
                },
              },
            ],
          }).pipe(Effect.orDie);
          yield* events.append(OrganizationId.make(install.orgId), request);
        }).pipe(Effect.withSpan("SlackLifecycle.deleteMessage")),

      recordChange: (install, channel, change, at, user) =>
        Effect.gen(function* () {
          const { eventKey, target, refTier, event } = channelChangeOf(
            channel,
            change,
            at,
            user
          );
          const request = yield* decodeAppend({
            sourceId: install.sourceId,
            mode: "live",
            items: [
              {
                logicalId: `${install.sourceId}:${eventKey}`,
                target,
                refTier,
                basis: "slack",
                event,
              },
            ],
          }).pipe(Effect.orDie);
          yield* events.append(OrganizationId.make(install.orgId), request);
        }).pipe(Effect.withSpan("SlackLifecycle.recordChange")),

      shredChannel: (install, channelId) =>
        shredChannel(install, channelId).pipe(
          Effect.withSpan("SlackLifecycle.shredChannel")
        ),

      pause: (install, channelId) =>
        channels
          .transition(install.orgId, install.sourceId, channelId, {
            from: ["recording", "paused"],
            state: "paused",
            reason: ARCHIVED,
          })
          .pipe(Effect.asVoid, Effect.withSpan("SlackLifecycle.pause")),

      resume: (install, channelId) =>
        channels
          .transition(install.orgId, install.sourceId, channelId, {
            from: ["paused"],
            reason: null,
            state: "recording",
            whenReason: ARCHIVED,
          })
          .pipe(Effect.asVoid, Effect.withSpan("SlackLifecycle.resume")),

      restrict: (install, channelId) =>
        connections
          .restrict(install.orgId, install.sourceId, channelId)
          .pipe(Effect.withSpan("SlackLifecycle.restrict")),

      membership,
      revoke,

      renamed: (install, channelId, name) =>
        channels
          .rename(install.orgId, install.sourceId, channelId, name)
          .pipe(Effect.withSpan("SlackLifecycle.renamed")),

      uninstalled: (install, noticeSeconds) =>
        installs.disable(install.orgId, install.sourceId, noticeSeconds).pipe(
          Effect.flatMap((disabled) =>
            Effect.logInfo(
              disabled ? "slack install disabled" : "slack notice ignored"
            )
          ),
          Effect.annotateLogs({ sourceId: install.sourceId }),
          Effect.withSpan("SlackLifecycle.uninstalled")
        ),

      callFailed: (install, { channel, slackUserId }, failure) => {
        if (isRevoked(failure)) {
          return revoke(install, [slackUserId]);
        }
        return isAccessLost(failure) && channel !== undefined
          ? membership(install, {
              channel,
              joined: false,
              users: [slackUserId],
            })
          : Effect.logWarning("slack call failed", failure);
      },
    });
  })
);
