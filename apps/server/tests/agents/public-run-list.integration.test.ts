import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { OrchestrationHarness, orchestration } from "./orchestration-harness";

it.live(OrchestrationHarness, 120_000)("public run directory limit", (it) => {
  it.effect("inaccessible runs never crowd out an older visible run", () =>
    Effect.gen(function* () {
      const ctx = yield* orchestration("listlimit");
      const started = yield* ctx.rpc("/v1/runs.start", ctx.draft);
      expect(started.status).toBe(201);
      const store = yield* RunStore;
      const template = Option.getOrThrow(yield* store.row(started.body.id));
      yield* Effect.forEach(
        Array.from({ length: 201 }, (_, i) => i),
        (i) =>
          store.create({
            ...template,
            id: AgentRunId.make(`arun_hidden_${i}`),
            requesterUserId: ctx.target.ownerUserId,
            source: { ...ctx.draft.source, conversationId: ctx.outsideId },
          }),
        { discard: true }
      );
      const listed = yield* ctx.rpc("/v1/runs.list", { limit: 1 });
      expect(listed.status).toBe(200);
      expect(listed.body.items.map((run: { id: string }) => run.id)).toEqual([
        started.body.id,
      ]);
      expect(listed.body.nextCursor).toBeNull();
    }).pipe(Effect.scoped)
  );
});
