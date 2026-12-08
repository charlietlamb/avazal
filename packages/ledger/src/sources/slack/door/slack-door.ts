import type { HttpServerRequest } from "@effect/platform";
import type { RequestError } from "@effect/platform/HttpServerError";
import { Context, Effect, Either, Layer, Option, Schema } from "effect";
import { SlackAgent } from "../../../agent/slack-agent";
import type { DoorResult } from "../../../intake/delivery";
import { makeDeliveryGuard } from "../../../intake/delivery-guard";
import type {
  DeliveryTooLarge,
  RateLimited,
  SignatureRejected,
} from "../../../intake/intake-errors";
import { IntakeRate } from "../../../intake/intake-rate";
import type { RawDelivery } from "../../../intake/schemes/scheme";
import { IntakeStore } from "../../../intake/store/intake-store";
import type { StoreUnavailable } from "../../../schema/errors";
import { SourceId } from "../../../schema/ids";
import { SlackPeople } from "../api/slack-people";
import {
  decodeSlackEvent,
  type EventCallback,
  SlackEnvelope,
  type SlackEvent,
} from "../events/slack-events";
import { type ChannelRecord, StoredSlackJson } from "../events/stored-slack";
import { SlackLifecycle } from "../lifecycle/slack-lifecycle";
import { usersOf } from "../mapping/message-people";
import { SlackApp } from "../slack-app";
import type { InstallRoute } from "../store/install-repository";
import { SlackChannels } from "../store/slack-channels";
import { SlackInstalls } from "../store/slack-installs";
import { agentAskOf } from "./agent-asks";
import { type Control, type Plan, planOf } from "./slack-routing";
import { slackV0 } from "./slack-scheme";

const decoder = new TextDecoder();
const decodeEnvelope = Schema.decodeUnknownEither(SlackEnvelope);
const encodeStored = Schema.encodeSync(StoredSlackJson);
const whileDisabled: ReadonlySet<Control["_tag"]> = new Set([
  "delete",
  "shred",
  "restrict",
  "membership",
  "pause",
  "revoke",
  "uninstall",
]);

const authorizedUsers = (callback: EventCallback, botsOnly = false) =>
  (callback.authorizations ?? []).flatMap(({ user_id, is_bot }) =>
    user_id == null || (botsOnly && is_bot !== true) ? [] : [user_id]
  );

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
    readonly read: Effect.Effect<
      RawDelivery,
      DeliveryTooLarge | RequestError,
      HttpServerRequest.HttpServerRequest
    >;
    readonly events: (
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
    const people = yield* SlackPeople;
    const store = yield* IntakeStore;
    const rate = yield* IntakeRate;
    const guard = yield* makeDeliveryGuard;
    const agent = yield* SlackAgent;

    const verify = (delivery: RawDelivery) =>
      Effect.zipRight(
        guard.sized(delivery),
        guard.signed(delivery, slackV0, app.signingSecrets)
      );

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
              channelName: record.name,
              teamId: record.teamId,
              ts: step.ts,
            },
            callback.event_time
          );
        case "shred":
          return lifecycle.shredChannel(install, step.channel);
        case "restrict":
          return lifecycle.restrict(install, step.channel);
        case "pause":
          return lifecycle.pause(install, step.channel);
        case "resume":
          return lifecycle.resume(install, step.channel);
        case "membership":
          return lifecycle.membership(install, step);
        case "revoke":
          return lifecycle.revoke(install, step.users);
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
        case "uninstall":
          return lifecycle.uninstalled(install, callback.event_time);
        default:
          return Effect.void;
      }
    };

    const locate = (route: InstallRoute, plan: Plan) =>
      Effect.gen(function* () {
        const fallback: ChannelRecord = {
          id: "",
          name: "",
          topic: "",
          teamId: route.team_id,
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
              id: known.id,
              name: known.name,
              topic: known.topic,
              teamId: known.teamId || route.team_id,
              restricted: known.restricted,
            }))
          : Option.none<ChannelRecord>();
      });

    const handle = (
      route: InstallRoute,
      callback: EventCallback,
      event: SlackEvent
    ) =>
      Effect.gen(function* () {
        const plan = planOf(event, authorizedUsers(callback));
        if (plan.controls.length === 0 && plan.messageKeys === undefined) {
          return "ignored" as const;
        }
        const located = yield* locate(route, plan);
        if (Option.isNone(located)) {
          return "dropped" as const;
        }
        const record = located.value;
        yield* Effect.forEach(
          route.enabled
            ? plan.controls
            : plan.controls.filter((step) => whileDisabled.has(step._tag)),
          (step) => runControl(route, callback, record, step),
          { discard: true }
        );
        if (!route.enabled) {
          return "dropped" as const;
        }
        if (plan.messageKeys === undefined || plan.channel === undefined) {
          return "handled" as const;
        }
        const named = yield* people.named(
          route.org_id,
          route.source_id,
          event.type === "message"
            ? [...usersOf(event), ...usersOf(event.message)]
            : []
        );
        const result = yield* store.store(route.org_id, {
          sourceId: SourceId.make(route.source_id),
          deliveryKey: `event:${callback.event_id}`,
          target: plan.channel,
          messageKeys: plan.messageKeys,
          payload: {
            headers: {},
            body: encodeStored({
              kind: "event",
              channel: record,
              people: named,
              eventId: callback.event_id,
              eventTime: callback.event_time,
              appId: route.api_app_id,
              appBotUsers: authorizedUsers(callback, true),
              event: callback.event,
            }),
          },
        });
        return outcomeOf(result);
      });

    return SlackDoor.of({
      read: guard.read,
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
          const event = decodeSlackEvent(callback.event);
          if (Option.isNone(event)) {
            return { _tag: "ack", outcome: "ignored" } as const;
          }
          const route = yield* installs.route({
            apiAppId: callback.api_app_id,
            teamId: callback.team_id,
            enterpriseId: callback.enterprise_id,
          });
          if (Option.isNone(route)) {
            return { _tag: "ack", outcome: "dropped" } as const;
          }
          yield* rate.take(route.value.org_id, 1);
          const ask = agentAskOf(event.value);
          if (route.value.enabled && Option.isSome(ask)) {
            yield* agent.ask(delivery, route.value, ask.value);
          }
          const outcome = yield* handle(
            route.value,
            callback,
            event.value
          ).pipe(
            Effect.annotateLogs({
              sourceId: route.value.source_id,
              deliveryId: callback.event_id,
              retryNum: delivery.headers["x-slack-retry-num"] ?? "0",
            })
          );
          return { _tag: "ack", outcome } as const;
        }).pipe(Effect.withSpan("SlackDoor.events")),
    });
  })
);
