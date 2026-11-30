import { describe, expect, test } from "bun:test";
import {
  type MessageArrival,
  MessageArrivals,
} from "@avazal/chat/ports/message-arrivals";
import { JobQueueError } from "@avazal/jobs";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { ConfigProvider, Effect, Layer, Ref } from "effect";
import { MessageArrivalsLive } from "../../src/services/ambient/message-arrivals";
import { AiQueue } from "../../src/services/queue/ai-queue";

const arrival: MessageArrival = {
  conversationId: ConversationId.make("chcv_conversation1"),
  messageId: ExternalId.make("1700000000.000100"),
  organizationId: "org-1",
};

const arrivedWith = (
  settings: readonly (readonly [string, string])[],
  failures = 0
) =>
  Effect.gen(function* () {
    const sent = yield* Ref.make<readonly string[]>([]);
    const failing = yield* Ref.make(failures);
    const lane = {
      consume: () => Effect.void,
      send: () => Effect.void,
      sendBatch: (envelopes: readonly { readonly body: string }[]) =>
        Ref.getAndUpdate(failing, (left) => Math.max(0, left - 1)).pipe(
          Effect.flatMap((left) =>
            left > 0
              ? Effect.fail(
                  new JobQueueError({
                    reason: "queue unavailable",
                    cause: null,
                  })
                )
              : Ref.update(sent, (seen) => [
                  ...seen,
                  ...envelopes.map((envelope) => envelope.body),
                ])
          )
        ),
    };
    const { arrived } = yield* MessageArrivals.pipe(
      Effect.provide(
        MessageArrivalsLive.pipe(
          Layer.provide(
            Layer.succeed(AiQueue, { realtime: lane, backfill: lane })
          ),
          Layer.provide(
            Layer.setConfigProvider(ConfigProvider.fromMap(new Map(settings)))
          )
        )
      )
    );
    yield* arrived([arrival]);
    return yield* Ref.get(sent);
  });

describe("MessageArrivalsLive", () => {
  test("queues a ClassifyChat job per arrival", async () => {
    const bodies = await Effect.runPromise(arrivedWith([]));
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain("ClassifyChat");
  });

  test("PD-08: an arrival whose enqueue fails once is still queued, not dropped with a warning", async () => {
    const bodies = await Effect.runPromise(arrivedWith([], 1));
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain("ClassifyChat");
  });

  test("queues nothing when the org-wide kill switch is on", async () => {
    const bodies = await Effect.runPromise(
      arrivedWith([["AMBIENT_AI_DISABLED", "true"]])
    );
    expect(bodies).toEqual([]);
  });
});
