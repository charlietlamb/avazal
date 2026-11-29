import { describe, expect, test } from "bun:test";
import {
  type MessageArrival,
  MessageArrivals,
} from "@avazal/chat/ports/message-arrivals";
import { JobQueueError } from "@avazal/jobs";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { ConfigProvider, Effect, Exit, Layer, Ref } from "effect";
import { MessageArrivalsLive } from "../../src/services/ambient/message-arrivals";
import { AiQueue } from "../../src/services/queue/ai-queue";

const arrival = (index: number): MessageArrival => ({
  conversationId: ConversationId.make(`chcv_conversation${index}`),
  messageId: ExternalId.make(`1700000000.${String(index).padStart(6, "0")}`),
  organizationId: `org-${index % 3}`,
});

const arrivalsOf = (count: number) =>
  Array.from({ length: count }, (_, index) => arrival(index));

const arrive = (
  settings: readonly (readonly [string, string])[],
  arrivals: readonly MessageArrival[],
  failing = false
) =>
  Effect.gen(function* () {
    const realtime = yield* Ref.make<readonly string[]>([]);
    const backfill = yield* Ref.make<readonly string[]>([]);
    const laneOf = (sent: Ref.Ref<readonly string[]>, label: string) => ({
      consume: () => Effect.void,
      send: () => Effect.void,
      sendBatch: (envelopes: readonly { readonly body: string }[]) =>
        failing
          ? Effect.fail(
              new JobQueueError({ reason: `${label} lane down`, cause: null })
            )
          : Ref.update(sent, (seen) => [
              ...seen,
              ...envelopes.map((envelope) => envelope.body),
            ]),
    });
    const exit = yield* MessageArrivals.pipe(
      Effect.flatMap(({ arrived }) => arrived(arrivals)),
      Effect.provide(
        MessageArrivalsLive.pipe(
          Layer.provide(
            Layer.succeed(AiQueue, {
              realtime: laneOf(realtime, "realtime"),
              backfill: laneOf(backfill, "backfill"),
            })
          ),
          Layer.provide(
            Layer.setConfigProvider(ConfigProvider.fromMap(new Map(settings)))
          )
        )
      ),
      Effect.exit
    );
    return {
      exit,
      realtime: yield* Ref.get(realtime),
      backfill: yield* Ref.get(backfill),
    };
  });

const classifyJobs = (bodies: readonly string[]) =>
  bodies.flatMap((body) => (body.includes("ClassifyChat") ? [body] : []));

describe("PD-08 org AI kill switch", () => {
  test("PD-08: with the switch off every arrival becomes a ClassifyChat job", async () => {
    const { exit, realtime, backfill } = await Effect.runPromise(
      arrive([], arrivalsOf(25))
    );

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(classifyJobs([...realtime, ...backfill])).toHaveLength(25);
  });

  test.each([
    "true",
    "1",
    "yes",
    "on",
  ])("PD-08: AMBIENT_AI_DISABLED=%s queues no ClassifyChat on either lane and arrivals still succeed", async (value) => {
    const { exit, realtime, backfill } = await Effect.runPromise(
      arrive([["AMBIENT_AI_DISABLED", value]], arrivalsOf(25))
    );

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(realtime).toEqual([]);
    expect(backfill).toEqual([]);
  });

  test.each([
    "false",
    "0",
    "no",
    "off",
  ])("PD-08: AMBIENT_AI_DISABLED=%s leaves classification on", async (value) => {
    const { realtime, backfill } = await Effect.runPromise(
      arrive([["AMBIENT_AI_DISABLED", value]], arrivalsOf(5))
    );

    expect(classifyJobs([...realtime, ...backfill])).toHaveLength(5);
  });

  test.each([
    "TRUE",
    "banana",
    "",
  ])("PD-08: an unparsable AMBIENT_AI_DISABLED=%j fails loudly instead of classifying silently", async (value) => {
    const { exit, realtime, backfill } = await Effect.runPromise(
      arrive([["AMBIENT_AI_DISABLED", value]], arrivalsOf(3))
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect([...realtime, ...backfill]).toEqual([]);
  });

  test("PD-08: a disabled switch does not even touch a queue that is down", async () => {
    const { exit } = await Effect.runPromise(
      arrive([["AMBIENT_AI_DISABLED", "true"]], arrivalsOf(5), true)
    );

    expect(Exit.isSuccess(exit)).toBe(true);
  });

  test("PD-08: an enabled switch with a failing queue logs and does not fail the arrival path", async () => {
    const { exit, realtime, backfill } = await Effect.runPromise(
      arrive([], arrivalsOf(5), true)
    );

    expect(Exit.isSuccess(exit)).toBe(true);
    expect([...realtime, ...backfill]).toEqual([]);
  });

  test("PD-08: an empty arrival batch queues nothing and succeeds with the switch either way", async () => {
    const on = await Effect.runPromise(arrive([], []));
    const off = await Effect.runPromise(
      arrive([["AMBIENT_AI_DISABLED", "true"]], [])
    );

    expect([Exit.isSuccess(on.exit), Exit.isSuccess(off.exit)]).toEqual([
      true,
      true,
    ]);
    expect([...on.realtime, ...on.backfill, ...off.realtime]).toEqual([]);
  });
});
