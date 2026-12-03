import { describe, expect, test } from "bun:test";
import { JobQueueError } from "@avazal/jobs";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import { type Trigger, whenOf } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Cause, Effect, Exit, Layer, Logger, Ref } from "effect";
import type { AmbientJob } from "../src/domain/jobs";
import { AmbientQueue } from "../src/ports/ambient-queue";
import { TriggerMatchesQueued } from "../src/services/dispatch/trigger-dispatch";
import { TriggerMatches } from "../src/services/trigger-matches";

const trigger: Trigger = {
  id: "trg_queued" as TriggerId,
  name: "Bugs",
  scope: "team",
  ownerId: "user_a",
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  }),
  routes: [{ _tag: "Thread", mode: "draft" }],
  agent: {
    _tag: "Connected",
    connectionId: "acred_a" as AgentConnectionId,
    targetId: null,
  },
  prompt: "Find the cause",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
};

const matchedWith = (failures: number) =>
  Effect.gen(function* () {
    const queued = yield* Ref.make<readonly AmbientJob[]>([]);
    const failing = yield* Ref.make(failures);
    const lines: string[] = [];
    const queue = Layer.succeed(AmbientQueue, {
      enqueue: (jobs) =>
        Ref.getAndUpdate(failing, (left) => Math.max(0, left - 1)).pipe(
          Effect.flatMap((left) =>
            left > 0
              ? Effect.fail(
                  new JobQueueError({
                    reason: "queue unavailable",
                    cause: null,
                  })
                )
              : Ref.update(queued, (seen) => [...seen, ...jobs])
          )
        ),
    });
    const exit = yield* Effect.flatMap(TriggerMatches, (matches) =>
      matches.onMatch({
        trigger,
        conversationId: ConversationId.make("chcv_conversation1"),
        messageId: ExternalId.make("1700000000.000100"),
      })
    ).pipe(
      Effect.provide(TriggerMatchesQueued.pipe(Layer.provide(queue))),
      Effect.provide(
        Logger.replace(
          Logger.defaultLogger,
          Logger.map(Logger.logfmtLogger, (line) => {
            lines.push(line);
          })
        )
      ),
      Effect.exit
    );
    return { exit, queued: yield* Ref.get(queued), lines };
  });

describe("TriggerMatchesQueued", () => {
  test("a match whose FireTrigger enqueue fails once is still queued", async () => {
    const { exit, queued } = await Effect.runPromise(matchedWith(1));
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(queued.map((job) => job._tag)).toEqual(["FireTrigger"]);
  });

  test("when every retry fails it still dies, and says so at ERROR", async () => {
    const { exit, queued, lines } = await Effect.runPromise(matchedWith(10));
    expect(Exit.isFailure(exit) && Cause.isDie(exit.cause)).toBe(true);
    expect(queued).toEqual([]);
    expect(
      lines.some(
        (line) =>
          line.includes("level=ERROR") &&
          line.includes("trigger fire not queued")
      )
    ).toBe(true);
  });
});
