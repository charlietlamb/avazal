import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { OrganizationId } from "../../../schema/ids";
import { AppendRequest } from "../../../store/append-request";
import { EventStore } from "../../../store/event-store";
import {
  isAccessLost,
  isRevoked,
  isSlackFailure,
  type SlackFailure,
} from "../api/slack-api";
import type { ChannelRecord } from "../events/stored-slack";
import {
  type ChannelChange,
  channelChangeOf,
} from "../mapping/channel-mapping";
import { isoOf, messageKey, messageSubject } from "../mapping/message-mapping";
import { SlackChannels } from "../store/slack-channels";
import { SlackInstalls } from "../store/slack-installs";
import { SlackPurgeStore } from "../store/slack-purge-store";
import { ChannelCheck } from "./channel-check";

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
    readonly failClosed: (
      install: Installed,
      channelId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly pause: (
      install: Installed,
      channelId: string,
      reason: "shared" | "unshared" | "archived"
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly botRemoved: (
      install: Installed,
      channelId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly botJoined: (
      install: Installed,
      channelId: string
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
      channelId: string | undefined,
      failure: SlackFailure
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly unsettled: (
      install: Installed,
      failure: SlackFailure
    ) => Effect.Effect<void, StoreUnavailable>;
  }
>() {}

const RESUMABLE = ["paused", "removed"];

export const SlackLifecycleLive = Layer.effect(
  SlackLifecycle,
  Effect.gen(function* () {
    const events = yield* EventStore;
    const channels = yield* SlackChannels;
    const installs = yield* SlackInstalls;
    const purge = yield* SlackPurgeStore;
    const check = yield* ChannelCheck;

    const shredChannel = (install: Installed, channelId: string) =>
      purge.shredChannel(install.orgId, install.sourceId, channelId);

    const revoke = (install: Installed) =>
      Effect.flatMap(Clock.currentTimeMillis, (millis) =>
        installs.disable(install.orgId, install.sourceId, millis / 1000)
      ).pipe(Effect.asVoid);

    const unsettled = (install: Installed, failure: SlackFailure) =>
      isRevoked(failure)
        ? revoke(install)
        : Effect.logWarning("channel check unsettled", failure);

    const failClosed = (install: Installed, channelId: string) =>
      Effect.gen(function* () {
        yield* channels.transition(install.orgId, install.sourceId, channelId, {
          from: ["recording", "paused", "removed"],
          state: "paused",
          reason: "access_lost",
        });
        const verdict = yield* check.verdict(
          install.orgId,
          install.sourceId,
          channelId
        );
        yield* verdict === "private"
          ? shredChannel(install, channelId)
          : channels.transition(
              install.orgId,
              install.sourceId,
              channelId,
              verdict === "shared"
                ? { from: ["paused"], state: "paused", reason: "shared" }
                : { from: ["paused"], state: "removed", reason: "access_lost" }
            );
      }).pipe(
        Effect.asVoid,
        Effect.catchIf(isSlackFailure, (failure) =>
          unsettled(install, failure)
        ),
        Effect.annotateLogs({ sourceId: install.sourceId }),
        Effect.withSpan("SlackLifecycle.failClosed")
      );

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

      failClosed,

      pause: (install, channelId, reason) =>
        channels
          .transition(install.orgId, install.sourceId, channelId, {
            from: ["recording", "paused"],
            state: "paused",
            reason,
          })
          .pipe(Effect.asVoid, Effect.withSpan("SlackLifecycle.pause")),

      botRemoved: (install, channelId) =>
        channels
          .transition(install.orgId, install.sourceId, channelId, {
            from: ["recording", "paused"],
            state: "removed",
            reason: "bot_removed",
          })
          .pipe(Effect.asVoid, Effect.withSpan("SlackLifecycle.botRemoved")),

      botJoined: (install, channelId) =>
        Effect.gen(function* () {
          const channel = yield* channels.read(
            install.orgId,
            install.sourceId,
            channelId
          );
          const resumable =
            channel._tag === "Some" &&
            RESUMABLE.includes(channel.value.state) &&
            ["bot_removed", "archived", "access_lost"].includes(
              channel.value.pauseReason ?? ""
            );
          if (resumable) {
            yield* channels.transition(
              install.orgId,
              install.sourceId,
              channelId,
              { from: RESUMABLE, state: "recording", reason: null }
            );
          }
        }).pipe(Effect.withSpan("SlackLifecycle.botJoined")),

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

      callFailed: (install, channelId, failure) => {
        if (isRevoked(failure)) {
          return revoke(install);
        }
        return isAccessLost(failure) && channelId !== undefined
          ? failClosed(install, channelId)
          : Effect.void;
      },
      unsettled,
    });
  })
);
