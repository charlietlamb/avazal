import {
  matchesNativeSource,
  settingsOf,
} from "@avazal/ambient/domain/triggers/native-policy";
import {
  TriggerStore,
  TriggerStoreLive,
} from "@avazal/ambient/repositories/trigger-store";
import { VerifiedIngestInbox } from "@avazal/chat-sync/services/ingest/verified-ingest-inbox";
import type { SlackMessage } from "@avazal/schema/ambient/triggers/native-event";
import { Transient } from "@avazal/schema/providers/errors";
import { Cause, Clock, Duration, Effect, Layer, Option } from "effect";
import { NativeSlackOrganizations } from "../agents/native-slack-pilot";
import {
  NativeSlackInboxStore,
  NativeSlackInboxStoreLive,
  type SlackInboxSelection,
} from "../repositories/native-slack-inbox-store";

const LIVE_WINDOW = Duration.toMillis("15 minutes");

export const NativeSlackIngressLive = Layer.effect(
  VerifiedIngestInbox,
  Effect.gen(function* () {
    const organizations = yield* NativeSlackOrganizations;
    const rules = yield* TriggerStore;
    const inbox = yield* NativeSlackInboxStore;

    const persist = Effect.fn("NativeSlackIngress.persist")(function* ({
      workspace,
      decoded,
      rawBody,
      lookup,
    }: Parameters<(typeof VerifiedIngestInbox.Service)["persist"]>[0]) {
      if (workspace.provider !== "slack") {
        return Option.none();
      }
      const enabled = organizations.has(workspace.organizationId);
      const key = { workspaceId: workspace.id, deliveryId: decoded.deliveryId };
      if (yield* inbox.seen(key, enabled)) {
        return Option.some(false);
      }
      if (!enabled) {
        return Option.none();
      }
      const selections = yield* Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const events = yield* Effect.forEach(decoded.changes, (change) =>
          Effect.gen(function* () {
            if (change._tag !== "MessageUpserted") {
              return Option.none();
            }
            const { message } = change;
            const sentAt = message.sentAt.getTime();
            if (
              message.author._tag !== "Member" ||
              message.kind !== "message" ||
              message.editedAt !== null ||
              message.restricted !== null ||
              message.system !== null ||
              sentAt > now ||
              now - sentAt > LIVE_WINDOW
            ) {
              return Option.none();
            }
            const conversation = yield* lookup(change.conversationId);
            return Option.map(
              conversation,
              (conversationId): SlackMessage => ({
                _tag: "SlackMessage",
                conversationId,
                occurredAt: message.sentAt,
                messageId: message.id,
                threadRootId: message.thread?.rootId ?? message.id,
              })
            );
          })
        );
        const eligible = events.flatMap(Option.toArray);
        const candidates =
          eligible.length === 0
            ? []
            : yield* rules.nativeMessageRules(workspace.organizationId);
        const selected = eligible.flatMap((event) =>
          candidates.flatMap(
            ({ trigger, revision, enabledAt, owner }): SlackInboxSelection[] =>
              revision !== undefined &&
              enabledAt !== null &&
              event.occurredAt >= enabledAt &&
              Option.isSome(owner) &&
              trigger.paused === null &&
              settingsOf(trigger)?.destination.workspaceId === workspace.id &&
              matchesNativeSource(trigger, event.conversationId)
                ? [{ event, revision, triggerId: trigger.id }]
                : []
          )
        );
        yield* Effect.annotateCurrentSpan("slack.selections", selected.length);
        return selected;
      }).pipe(
        Effect.withSpan("NativeSlackIngress.select", {
          captureStackTrace: false,
        })
      );
      return Option.some(yield* inbox.insert(key, { rawBody, selections }));
    });

    return VerifiedIngestInbox.of({
      signedOwns: (provider, workspaceId, deliveryId) =>
        provider === "slack"
          ? inbox.signedOwns({ workspaceId, deliveryId })
          : Effect.succeed(false),
      persist: (input) =>
        persist(input).pipe(
          Effect.catchAllCause((cause) =>
            Cause.isInterruptedOnly(cause)
              ? Effect.interrupt
              : Effect.logWarning("Slack ingress could not be persisted").pipe(
                  Effect.zipRight(
                    new Transient({ reason: "Slack inbox unavailable" })
                  )
                )
          )
        ),
    });
  })
).pipe(Layer.provide(Layer.merge(TriggerStoreLive, NativeSlackInboxStoreLive)));
