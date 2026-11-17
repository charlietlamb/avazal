import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { cliClient, mcpClient, rpcClient } from "./orchestration-clients";
import {
  createKey,
  OrchestrationHarness,
  orchestration,
} from "./orchestration-harness";

it.live(OrchestrationHarness, 120_000)("public run reach", (it) => {
  it.effect(
    "shared runs accept team answers but private and out-of-reach runs stay hidden",
    () =>
      Effect.gen(function* () {
        const ctx = yield* orchestration("runcap");
        const bobSecret = yield* createKey(ctx.bob.call);
        const bobRpc = yield* rpcClient(bobSecret);
        const key = yield* ctx.bob.call("/v1/agents/credentials", {
          method: "POST",
          body: JSON.stringify({ key: "fake_secret_value_456", shared: false }),
        });
        const draft = { ...ctx.draft, credentialId: key.body.id };
        const shared = yield* bobRpc("/v1/runs.start", draft);
        expect(shared.status).toBe(201);
        const runId = shared.body.id;
        expect(
          (yield* ctx.mcp("runs_send", {
            runId,
            text: "Compare notes with my agent",
            delivery: "steer",
          })).body.result.isError
        ).toBe(true);
        const store = yield* RunStore;
        yield* store.append(
          { id: runId, organizationId: ctx.alice.organizationId },
          [
            {
              event: {
                _tag: "Asked",
                questionId: "team-question",
                text: "Can a teammate answer?",
                options: [],
              },
              key: "team-question",
            },
          ]
        );
        expect(
          (yield* ctx.mcp("runs_answer", {
            runId,
            questionId: "team-question",
            answer: "Yes, but not steer",
          })).body.result.isError
        ).toBe(false);
        const privateRun = yield* bobRpc("/v1/runs.start", {
          ...draft,
          bound: false,
        });
        const direct = yield* ctx.ownerRpc("/v1/runs.start", {
          ...ctx.draft,
          source: { _tag: "Direct" },
          bound: false,
        });
        const hidden = [
          privateRun.body.id,
          direct.body.id,
          AgentRunId.make("arun_unknown"),
        ];
        const cli = yield* cliClient(ctx.secret);
        for (const hiddenId of hidden) {
          expect(
            (yield* ctx.rpc("/v1/runs.get", { runId: hiddenId })).status
          ).toBe(404);
          expect(
            (yield* ctx.rpc("/v1/runs.send", {
              runId: hiddenId,
              text: "No",
              delivery: "steer",
            })).status
          ).toBe(404);
          expect(
            (yield* ctx.rpc("/v1/runs.answer", {
              runId: hiddenId,
              questionId: "q1",
              answer: "No",
            })).status
          ).toBe(404);
        }
        expect((yield* cli("runs.get", { runId: direct.body.id })).code).toBe(
          1
        );
        expect(
          (yield* ctx.rpc("/v1/runs.start", {
            ...ctx.draft,
            source: { _tag: "Direct" },
            bound: false,
          })).body._tag
        ).toBe("AgentRejected");
        expect(
          (yield* ctx.rpc("/v1/runs.start", {
            ...ctx.draft,
            source: { ...ctx.draft.source, conversationId: ctx.outsideId },
          })).body._tag
        ).toBe("AgentRejected");
        expect(
          (yield* ctx.rpc("/v1/runs.start", {
            ...ctx.draft,
            credentialId: key.body.id,
          })).body._tag
        ).toBe("CredentialNotFound");
        const page = yield* ctx.rpc("/v1/runs.list");
        expect(page.body.items.map((run: { id: string }) => run.id)).toEqual([
          runId,
        ]);
        const readOnly = yield* createKey(ctx.alice.call, ["runs:read"]);
        const reader = yield* rpcClient(readOnly);
        expect((yield* reader("/v1/runs.start", ctx.draft)).body.scope).toBe(
          "runs:write"
        );
        expect(
          (yield* mcpClient(reader)("runs_send", {
            runId,
            text: "No",
            delivery: "steer",
          })).body.error.code
        ).toBe(-32_602);
        yield* ctx.alice.call(`/v1/agents/identities/${ctx.identity.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            reach: { _tag: "Channels", conversationIds: [ctx.outsideId] },
          }),
        });
        expect((yield* ctx.rpc("/v1/runs.get", { runId })).status).toBe(404);
        expect((yield* ctx.rpc("/v1/runs.list")).body.items).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
