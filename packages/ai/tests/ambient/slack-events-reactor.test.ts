import { describe, expect, test } from "bun:test";
import { triggerRunId } from "@avazal/agents/services/run-ids";
import {
  type ReactionArrival,
  ReactionArrivals,
} from "@avazal/chat/ports/reaction-arrivals";
import { JobQueueError } from "@avazal/jobs";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { ConfigProvider, Effect, Layer, Ref } from "effect";
import { decodeAiJob, groupOf, laneOf } from "../../src/domain/jobs";
import { isTeammateReactor } from "../../src/repositories/ambient/chat-arrivals";
import { ReactionArrivalsLive } from "../../src/services/ambient/message-arrivals";
import { AiQueue } from "../../src/services/queue/ai-queue";

const teammate = {
  appExternalId: null,
  botUserId: "U0AVAZAL",
  homeOrg: "T0HOME",
  isGuest: false,
  memberKind: "user",
  orgExternalId: "T0HOME",
};

describe("isTeammateReactor", () => {
  test.each([
    ["a workspace member", {}, true],
    ["a member with no org recorded", { orgExternalId: null }, true],
    ["a guest", { isGuest: true }, false],
    [
      "a Slack Connect member from another org",
      { orgExternalId: "T0OTHER" },
      false,
    ],
    ["a bot user", { memberKind: "bot" }, false],
    ["an app user", { memberKind: "app" }, false],
    ["an app acting as a member", { appExternalId: "A0APP" }, false],
    ["Avazal's own bot", { botUserId: "U0REACTOR" }, false],
  ] as const)("%s", (_name, overrides, expected) => {
    expect(isTeammateReactor({ ...teammate, ...overrides }, "U0REACTOR")).toBe(
      expected
    );
  });
});

const arrival: ReactionArrival = {
  conversationId: ConversationId.make("chcv_events"),
  memberId: ExternalId.make("U0REACTOR"),
  messageId: ExternalId.make("1700000000.000100"),
  organizationId: "org-1",
};

const reactedWith = (settings: readonly (readonly [string, string])[]) =>
  Effect.gen(function* () {
    const sent = yield* Ref.make<readonly string[]>([]);
    const lane = {
      consume: () => Effect.void,
      send: () => Effect.void,
      sendBatch: (envelopes: readonly { readonly body: string }[]) =>
        Ref.update(sent, (seen) => [
          ...seen,
          ...envelopes.map((envelope) => envelope.body),
        ]).pipe(
          Effect.mapError(
            () => new JobQueueError({ reason: "unreachable", cause: null })
          )
        ),
    };
    const { reacted } = yield* ReactionArrivals.pipe(
      Effect.provide(
        ReactionArrivalsLive.pipe(
          Layer.provide(
            Layer.succeed(AiQueue, { realtime: lane, backfill: lane })
          ),
          Layer.provide(
            Layer.setConfigProvider(ConfigProvider.fromMap(new Map(settings)))
          )
        )
      )
    );
    yield* reacted([arrival]);
    return yield* Ref.get(sent);
  });

describe("ReactionArrivalsLive", () => {
  test("queues a ClassifyReaction job on the conversation's realtime group", async () => {
    const [body] = await Effect.runPromise(reactedWith([]));
    const job = await Effect.runPromise(decodeAiJob(body));
    expect(job).toEqual({ _tag: "ClassifyReaction", ...arrival });
    expect(laneOf(job)).toBe("realtime");
    expect(groupOf(job)).toBe(arrival.conversationId);
  });

  test("queues nothing when the org-wide kill switch is on", async () => {
    expect(
      await Effect.runPromise(reactedWith([["AMBIENT_AI_DISABLED", "true"]]))
    ).toEqual([]);
  });
});

describe("one run per message per trigger", () => {
  const runOf = (messageId: string, triggerId = "trg_a") =>
    triggerRunId("org-1", triggerId, arrival.conversationId, messageId);

  test("the run id ignores who reacted and how many times", () => {
    expect(runOf(arrival.messageId)).toBe(runOf(arrival.messageId));
  });

  test("a different message or trigger gets its own run", () => {
    expect(runOf("1700000000.000200")).not.toBe(runOf(arrival.messageId));
    expect(runOf(arrival.messageId, "trg_b")).not.toBe(
      runOf(arrival.messageId)
    );
  });
});
