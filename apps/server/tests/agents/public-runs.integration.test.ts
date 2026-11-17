import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { cliClient } from "./orchestration-clients";
import { OrchestrationHarness, orchestration } from "./orchestration-harness";

it.live(OrchestrationHarness, 120_000)("public run orchestration", (it) => {
  it.effect("MCP and CLI discover, start, read, steer and answer a run", () =>
    Effect.gen(function* () {
      const ctx = yield* orchestration("runflow");
      const cli = yield* cliClient(ctx.secret);
      const listed = yield* cli("runs.list");
      expect(listed.code).toBe(0);
      expect(listed.body.credentials[0].id).toBe(ctx.draft.credentialId);
      const tools = yield* ctx.rpc("/mcp", {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
      });
      expect(
        tools.body.result.tools.map((tool: { name: string }) => tool.name)
      ).toEqual(
        expect.arrayContaining([
          "runs_list",
          "runs_get",
          "runs_start",
          "runs_send",
          "runs_answer",
          "agents_list",
          "agents_send",
        ])
      );
      const started = yield* ctx.mcp("runs_start", ctx.draft);
      expect(started.body.result.isError).toBe(false);
      const runId = JSON.parse(started.body.result.content[0].text).id;
      const read = yield* cli("runs.get", { runId });
      expect(read.code).toBe(0);
      expect(read.body.events[0].event.text).toBe(ctx.draft.prompt);
      expect((yield* ctx.mcp("runs_get", { runId })).body.result.isError).toBe(
        false
      );
      expect(
        (yield* ctx.mcp("runs_send", {
          runId,
          text: "Review the tests",
          delivery: "steer",
        })).body.result.isError
      ).toBe(false);
      const store = yield* RunStore;
      yield* store.append(
        { id: runId, organizationId: ctx.alice.organizationId },
        [
          {
            event: {
              _tag: "Asked",
              questionId: "q1",
              text: "Open a PR?",
              options: [],
            },
            key: "question",
          },
        ]
      );
      expect(
        (yield* cli("runs.answer", { runId, questionId: "q1", answer: "Yes" }))
          .code
      ).toBe(0);
      expect(
        (yield* ctx.rpc("/v1/runs.answer", {
          runId,
          questionId: "q1",
          answer: "Yes",
        })).body._tag
      ).toBe("QuestionClosed");
      const snapshot = yield* ctx.rpc("/v1/runs.get", { runId });
      expect(
        snapshot.body.events.map(
          (entry: { event: { _tag: string } }) => entry.event._tag
        )
      ).toContain("Answered");
      expect(
        (yield* ctx.mcp("runs_list")).body.result.structuredContent.items.map(
          (run: { id: string }) => run.id
        )
      ).toContain(runId);
      const second = yield* cli("runs.start", {
        ...ctx.draft,
        prompt: "CLI follow-up task",
      });
      expect(second.code).toBe(0);
      expect(
        (yield* cli("runs.send", {
          runId: second.body.id,
          text: "Focus on access",
          delivery: "queue",
        })).code
      ).toBe(0);
      const firstPage = yield* ctx.rpc("/v1/runs.list", { limit: 1 });
      const next = yield* ctx.rpc("/v1/runs.list", {
        limit: 1,
        cursor: firstPage.body.nextCursor,
      });
      expect(
        [...firstPage.body.items, ...next.body.items]
          .map((run: { id: string }) => run.id)
          .sort()
      ).toEqual([runId, second.body.id].sort());
      expect(next.body.nextCursor).toBeNull();
    }).pipe(Effect.scoped)
  );
});
