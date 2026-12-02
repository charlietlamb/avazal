import type { FireTrigger } from "@avazal/ambient/domain/jobs";
import {
  matchesNativeSource,
  settingsOf,
} from "@avazal/ambient/domain/triggers/native-policy";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import type { Arrived } from "@avazal/chat/ports/ingest-announcements";
import { retryEnqueueOrDie } from "@avazal/jobs/retry-enqueue";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import { NativeSlackOrganizations } from "../agents/native-slack-pilot";

const LIVE_WINDOW = Duration.toMillis("15 minutes");

export class NativeSlackArrivals extends Context.Tag(
  "@avazal/server/NativeSlackArrivals"
)<
  NativeSlackArrivals,
  { readonly arrived: (input: Arrived) => Effect.Effect<void> }
>() {}

export const NativeSlackArrivalsLive = Layer.effect(
  NativeSlackArrivals,
  Effect.gen(function* () {
    const organizations = new Set(yield* NativeSlackOrganizations);
    const store = yield* TriggerStore;
    const queue = yield* AmbientQueue;

    const arrived = Effect.fn("NativeSlackArrivals.arrived")(function* ({
      organizationId,
      workspaceId,
      conversationId,
      message,
    }: Arrived) {
      if (
        !organizations.has(organizationId) ||
        message.author._tag !== "Member" ||
        message.kind !== "message" ||
        message.editedAt !== null ||
        message.restricted !== null ||
        message.system !== null
      ) {
        return;
      }
      const now = yield* Clock.currentTimeMillis;
      const at = message.sentAt.getTime();
      if (at > now || now - at > LIVE_WINDOW) {
        return;
      }
      const rules = yield* store.enabledFor(organizationId, "message");
      const jobs: FireTrigger[] = rules.flatMap((rule) =>
        rule.paused === null &&
        settingsOf(rule)?.destination.workspaceId === workspaceId &&
        matchesNativeSource(rule, conversationId)
          ? [{
              _tag: "FireTrigger",
              triggerId: rule.id,
              fired: {
                _tag: "Matched",
                conversationId,
                messageId: message.id,
                ...(message.thread === null ? {} : { threadId: message.thread.rootId }),
              },
            }]
          : []
      );
      if (jobs.length > 0) {
        yield* retryEnqueueOrDie("native Slack trigger fire", () => queue.enqueue(jobs));
      }
    });
    return NativeSlackArrivals.of({ arrived });
  })
);
