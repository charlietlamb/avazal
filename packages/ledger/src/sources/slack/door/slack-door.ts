import {
  Clock,
  Context,
  Effect,
  Either,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import type { DoorResult } from "../../../intake/delivery";
import {
  DeliveryTooLarge,
  type RateLimited,
  SignatureRejected,
} from "../../../intake/intake-errors";
import { IntakeLimits } from "../../../intake/intake-limits";
import { IntakeRate } from "../../../intake/intake-rate";
import type { RawDelivery } from "../../../intake/schemes/scheme";
import { IntakeStore } from "../../../intake/store/intake-store";
import type { StoreUnavailable } from "../../../schema/errors";
import { SourceId } from "../../../schema/ids";
import {
  decodeSlackEvent,
  type EventCallback,
  SlackEnvelope,
} from "../events/slack-events";
import { type ChannelRecord, StoredSlackJson } from "../events/stored-slack";
import { HomePublisher } from "../home/home-publisher";
import {
  decodeInteraction,
  SlackInteractions,
} from "../home/slack-interactions";
import { SlackLifecycle } from "../lifecycle/slack-lifecycle";
import { SlackApp } from "../slack-app";
import type { InstallRoute } from "../store/install-repository";
import { SlackChannels } from "../store/slack-channels";
import { SlackInstalls } from "../store/slack-installs";
import { type Control, type Plan, planOf } from "./slack-routing";
import { slackV0 } from "./slack-scheme";

const decoder = new TextDecoder();
const decodeEnvelope = Schema.decodeUnknownEither(SlackEnvelope);
const encodeStored = Schema.encodeSync(StoredSlackJson);

export type SlackOutcome =
  | "accepted"
  | "duplicate"
  | "dropped"
  | "handled"
  | "ignored";

export type SlackReply =
  | { readonly _tag: "challenge"; readonly challenge: string }
  | { readonly _tag: "ack"; readonly outcome: SlackOutcome };

export type DoorError =
  | SignatureRejected
  | DeliveryTooLarge
  | RateLimited
  | StoreUnavailable;

export class SlackDoor extends Context.Tag("@avazal/ledger/SlackDoor")<
  SlackDoor,
  {
    readonly events: (
      delivery: RawDelivery
    ) => Effect.Effect<SlackReply, DoorError>;
    readonly interactions: (
      delivery: RawDelivery
    ) => Effect.Effect<SlackReply, DoorError>;
  }
>() {}

const outcomeOf = (result: DoorResult): SlackOutcome =>
  result._tag === "dropped" ? "dropped" : result._tag;

export const SlackDoorLive = Layer.effect(
  SlackDoor,
  Effect.gen(function* () {
    const app = yield* SlackApp;
    const installs = yield* SlackInstalls;
    const channels = yield* SlackChannels;
    const lifecycle = yield* SlackLifecycle;
    const home = yield* HomePublisher;
    const interactions = yield* SlackInteractions;
    const store = yield* IntakeStore;
    const rate = yield* IntakeRate;
    const { deliveryBytes } = yield* IntakeLimits;

    const verify = (delivery: RawDelivery) =>
      Effect.gen(function* () {
        if (delivery.body.byteLength > deliveryBytes) {
          return yield* new DeliveryTooLarge({ limitBytes: deliveryBytes });
        }
        const now = yield* Clock.currentTimeMillis;
        const verified = slackV0(
          delivery,
          app.signingSecrets.map((secret) => Redacted.value(secret)),
          now
        );
        if (Either.isLeft(verified)) {
          return yield* new SignatureRejected({ reason: verified.left });
        }
      });

    const runControl = (
      route: InstallRoute,
      callback: EventCallback,
      record: ChannelRecord,
      step: Control
    ) => {
      const install = { orgId: route.org_id, sourceId: route.source_id };
      switch (step._tag) {
        case "delete":
          return lifecycle.deleteMessage(
            install,
            {
              author: step.author,
              channel: step.channel,
              teamId: record.teamId,
              ts: step.ts,
            },
            callback.event_time
          );
        case "shred":
          return lifecycle.shredChannel(install, step.channel);
        case "failClosed":
          return lifecycle.failClosed(install, step.channel);
        case "pause":
          return lifecycle.pause(install, step.channel, step.reason);
        case "botRemoved":
          return lifecycle.botRemoved(install, step.channel);
        case "botJoined":
          return lifecycle.botJoined(install, step.channel);
        case "change":
          return Effect.zipRight(
            step.name === undefined
              ? Effect.void
              : lifecycle.renamed(install, step.channel, step.name),
            lifecycle.recordChange(
              install,
              { ...record, name: step.name ?? record.name },
              step.change,
              { eventId: callback.event_id, eventTime: callback.event_time },
              step.user
            )
          );
        case "homeOpened":
          return home.opened(install.orgId, install.sourceId, step.user);
        case "uninstall":
          return lifecycle.uninstalled(install, callback.event_time);
        default:
          return Effect.void;
      }
    };

    const locate = (route: InstallRoute, plan: Plan) =>
      Effect.gen(function* () {
        const fallback: {
          generation: number | undefined;
          record: ChannelRecord;
        } = {
          generation: undefined,
          record: { id: "", name: "", topic: "", teamId: route.team_id },
        };
        if (plan.channel === undefined) {
          return Option.some(fallback);
        }
        const chosen = yield* channels.read(
          route.org_id,
          route.source_id,
          plan.channel
        );
        const recording =
          Option.isSome(chosen) &&
          (plan.messageKeys === undefined ||
            chosen.value.state === "recording");
        return recording
          ? Option.map(chosen, (known) => ({
              generation: known.generation,
              record: {
                id: known.id,
                name: known.name,
                topic: known.topic,
                teamId: known.teamId || route.team_id,
              },
            }))
          : Option.none<{ generation: number; record: ChannelRecord }>();
      });

    const handle = (route: InstallRoute, callback: EventCallback) =>
      Effect.gen(function* () {
        const event = decodeSlackEvent(callback.event);
        if (Option.isNone(event)) {
          return "ignored" as const;
        }
        const plan = planOf(event.value, {
          apiAppId: route.api_app_id,
          botUserId: route.bot_user_id,
        });
        if (plan.controls.length === 0 && plan.messageKeys === undefined) {
          return "ignored" as const;
        }
        if (!route.enabled) {
          return "dropped" as const;
        }
        const located = yield* locate(route, plan);
        if (Option.isNone(located)) {
          return "dropped" as const;
        }
        const { generation, record } = located.value;
        yield* Effect.forEach(
          plan.controls,
          (step) => runControl(route, callback, record, step),
          { discard: true }
        );
        if (plan.messageKeys === undefined || plan.channel === undefined) {
          return "handled" as const;
        }
        const result = yield* store.store(route.org_id, {
          sourceId: SourceId.make(route.source_id),
          deliveryKey: `event:${callback.event_id}`,
          target: plan.channel,
          targetGeneration: generation,
          messageKeys: plan.messageKeys,
          payload: {
            headers: {},
            body: encodeStored({
              kind: "event",
              channel: record,
              eventId: callback.event_id,
              eventTime: callback.event_time,
              event: callback.event,
            }),
          },
        });
        return outcomeOf(result);
      });

    return SlackDoor.of({
      events: (delivery) =>
        Effect.gen(function* () {
          yield* verify(delivery);
          const envelope = decodeEnvelope(decoder.decode(delivery.body));
          if (Either.isLeft(envelope)) {
            return { _tag: "ack", outcome: "ignored" } as const;
          }
          if (envelope.right.type === "url_verification") {
            return {
              _tag: "challenge",
              challenge: envelope.right.challenge,
            } as const;
          }
          const callback = envelope.right;
          const route = yield* installs.route({
            apiAppId: callback.api_app_id,
            teamId: callback.team_id,
            enterpriseId: callback.enterprise_id,
          });
          if (Option.isNone(route)) {
            return { _tag: "ack", outcome: "dropped" } as const;
          }
          yield* rate.take(route.value.org_id, 1);
          const outcome = yield* handle(route.value, callback).pipe(
            Effect.annotateLogs({
              sourceId: route.value.source_id,
              deliveryId: callback.event_id,
              retryNum: delivery.headers["x-slack-retry-num"] ?? "0",
            })
          );
          return { _tag: "ack", outcome } as const;
        }).pipe(Effect.withSpan("SlackDoor.events")),

      interactions: (delivery) =>
        Effect.gen(function* () {
          yield* verify(delivery);
          const interaction = decodeInteraction(decoder.decode(delivery.body));
          if (Option.isNone(interaction)) {
            return { _tag: "ack", outcome: "ignored" } as const;
          }
          const route = yield* installs.route({
            apiAppId: interaction.value.api_app_id,
            teamId: interaction.value.team?.id,
            enterpriseId: interaction.value.enterprise?.id,
          });
          if (Option.isNone(route) || !route.value.enabled) {
            return { _tag: "ack", outcome: "dropped" } as const;
          }
          yield* interactions.handle(route.value, interaction.value);
          return { _tag: "ack", outcome: "handled" } as const;
        }).pipe(Effect.withSpan("SlackDoor.interactions")),
    });
  })
);
