import { expect } from "bun:test";
import { RunControl } from "@avazal/agents/services/run-control";
import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import { agentRun, chatMembership } from "@avazal/db/schema";
import { AgentId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { apiClient } from "../api-client";
import { signedIn } from "../chat/chat-read-harness";
import { cliClient, rpcClient } from "./orchestration-clients";
import {
  createIdentity,
  createKey,
  ORCHESTRATION_SCOPES,
  OrchestrationHarness,
  orchestration,
} from "./orchestration-harness";

it.live(OrchestrationHarness, 120_000)("public run privacy", (it) => {
  it.effect(
    "Capy remains user-scoped and visibility never grants cancellation",
    () =>
      Effect.gen(function* () {
        const ctx = yield* orchestration("runprivacy");
        const starter = yield* ctx.rpc("/v1/runs.start", ctx.draft);
        expect(starter.status).toBe(201);
        const runId = starter.body.id;
        const other = yield* rpcClient(yield* createKey(ctx.bob.call));
        expect((yield* other("/v1/runs.get", { runId })).status).toBe(200);
        const me = yield* other("/v1/me.get");
        const membership = yield* Membership;
        const member = yield* membership
          .lookup(me.body.userId, me.body.organizationId)
          .pipe(Effect.map(Option.getOrThrow));
        const agent = {
          ...member,
          agent: {
            agentId: AgentId.make("test-controller"),
            credential: "api_key" as const,
            name: "Other agent",
            scopes: ORCHESTRATION_SCOPES,
          },
        };
        const control = yield* RunControl;
        expect((yield* Effect.flip(control.cancel(agent, runId)))._tag).toBe(
          "RunNotFound"
        );
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(agentRun)
            .set({ harness: "capy" })
            .where(eq(agentRun.id, runId))
        );
        expect((yield* ctx.rpc("/v1/runs.get", { runId })).status).toBe(200);
        expect((yield* other("/v1/runs.list")).body.items).toEqual([]);
        const cli = yield* cliClient(yield* createKey(ctx.bob.call));
        expect((yield* cli("runs.get", { runId })).code).toBe(1);
        expect(
          (yield* other("/v1/runs.send", {
            runId,
            text: "No",
            delivery: "steer",
          })).status
        ).toBe(404);
        expect(
          (yield* other("/v1/runs.answer", {
            runId,
            questionId: "q1",
            answer: "No",
          })).status
        ).toBe(404);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a different organization cannot read runs or address an identity",
    () =>
      Effect.gen(function* () {
        const ctx = yield* orchestration("runtenant");
        const run = yield* ctx.rpc("/v1/runs.start", ctx.draft);
        const foreign = yield* signedIn("runtenant-foreign");
        const call = yield* apiClient(foreign.session);
        const other = yield* rpcClient(yield* createKey(call));
        expect((yield* other("/v1/runs.list")).body.items).toEqual([]);
        for (const operation of ["get", "send", "answer"]) {
          expect(
            (yield* other(`/v1/runs.${operation}`, {
              runId: run.body.id,
              text: "No",
              delivery: "steer",
              questionId: "q1",
              answer: "No",
            })).status
          ).toBe(404);
        }
        const identity = yield* createIdentity(call, {
          name: "Foreign agent",
          handle: "foreign-agent",
        });
        expect(
          (yield* ctx.rpc("/v1/agents.send", {
            identityId: identity.id,
            conversationId: ctx.conversationId,
            threadRootId: ctx.draft.source.threadRootId,
            text: "No",
          })).body._tag
        ).toBe("IdentityNotFound");
        expect(
          (yield* other("/v1/agents.list", {
            conversationId: ctx.conversationId,
          })).body._tag
        ).toBe("AgentRejected");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "channel membership is required even when identity reach includes it",
    () =>
      Effect.gen(function* () {
        const ctx = yield* orchestration("runmember");
        const run = yield* ctx.rpc("/v1/runs.start", ctx.draft);
        expect(run.status).toBe(201);
        expect(
          (yield* ctx.rpc("/v1/runs.start", {
            ...ctx.draft,
            source: { ...ctx.draft.source, threadRootId: "missing-root" },
          })).body._tag
        ).toBe("AgentRejected");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(chatMembership)
            .set({ preview: true })
            .where(
              and(
                eq(chatMembership.organizationId, ctx.alice.organizationId),
                eq(chatMembership.conversationId, ctx.conversationId)
              )
            )
        );
        expect((yield* ctx.rpc("/v1/runs.list")).body.items).toEqual([]);
        expect(
          (yield* ctx.rpc("/v1/runs.get", { runId: run.body.id })).status
        ).toBe(404);
        expect((yield* ctx.rpc("/v1/runs.start", ctx.draft)).body._tag).toBe(
          "AgentRejected"
        );
        expect(
          (yield* ctx.rpc("/v1/agents.list", {
            conversationId: ctx.conversationId,
          })).body._tag
        ).toBe("AgentRejected");
        expect(
          (yield* ctx.rpc("/v1/agents.send", {
            identityId: ctx.target.id,
            conversationId: ctx.conversationId,
            threadRootId: ctx.draft.source.threadRootId,
            text: "No",
          })).body._tag
        ).toBe("AgentRejected");
      }).pipe(Effect.scoped)
  );
});
