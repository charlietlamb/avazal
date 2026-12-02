import type { FireTrigger } from "@avazal/ambient/domain/jobs";
import {
  matchesNativeSource,
  settingsOf,
} from "@avazal/ambient/domain/triggers/native-policy";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import type { Arrived } from "@avazal/chat/ports/ingest-announcements";
import { retryEnqueue } from "@avazal/jobs/retry-enqueue";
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
    const organizations = yield* NativeSlackOrganizations;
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
      const rules = yield* store.nativeMessageRules(organizationId);
      const threadId = message.thread?.rootId;
      const jobs = rules.flatMap(
        ({ trigger, revision, enabledAt, owner }): FireTrigger[] =>
          revision !== undefined &&
          enabledAt !== null &&
          message.sentAt >= enabledAt &&
          owner._tag === "Some" &&
          trigger.paused === null &&
          settingsOf(trigger)?.destination.workspaceId === workspaceId &&
          matchesNativeSource(trigger, conversationId)
            ? [
                {
                  _tag: "FireTrigger",
                  triggerId: trigger.id,
                  nativeRevision: revision,
                  fired: {
                    _tag: "Matched",
                    conversationId,
                    messageId: message.id,
                    ...(threadId === undefined ? {} : { threadId }),
                  },
                },
              ]
            : []
      );
      if (jobs.length > 0) {
        yield* retryEnqueue("native Slack trigger fire", () =>
          queue.enqueue(jobs)
        );
      }
    });
    return NativeSlackArrivals.of({ arrived });
  })
);
