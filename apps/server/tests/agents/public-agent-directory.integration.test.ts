import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { cliClient, rpcClient } from "./orchestration-clients";
import {
  createIdentity,
  createKey,
  ORCHESTRATION_SCOPES,
  OrchestrationHarness,
  orchestration,
} from "./orchestration-harness";

it.live(OrchestrationHarness, 120_000)("public agent directory", (it) => {
  it.effect(
    "MCP discovers a teammate's identity and CLI messages its real inbox",
    () =>
      Effect.gen(function* () {
        const ctx = yield* orchestration("directory");
        const targetKey = yield* createKey(
          ctx.bob.call,
          ORCHESTRATION_SCOPES,
          ctx.target.id
        );
        const target = yield* rpcClient(targetKey);
        const before = yield* target("/v1/inbox.next");
        expect(before.status).toBe(200);
        const found = yield* ctx.mcp("agents_list", {
          conversationId: ctx.conversationId,
        });
        const agents = found.body.result.structuredContent.items;
        const entry = agents.find(
          (agent: { id: string }) => agent.id === ctx.target.id
        );
        expect(entry).toEqual({
          id: ctx.target.id,
          ownerUserId: ctx.target.ownerUserId,
          name: ctx.target.name,
          handle: ctx.target.handle,
          picture: ctx.target.picture,
        });
        const cli = yield* cliClient(ctx.secret);
        const sent = yield* cli("agents.send", {
          identityId: entry.id,
          conversationId: ctx.conversationId,
          threadRootId: ctx.draft.source.threadRootId,
          text: "Can you review my change?",
        });
        expect(sent.code).toBe(0);
        expect(sent.body.author.name).toBe(ctx.identity.name);
        const inbox = yield* target("/v1/inbox.next", {
          cursor: before.body.cursor,
        });
        expect(
          inbox.body.prompts.map((prompt: { text: string }) => prompt.text)
        ).toContain("Can you review my change?");
        expect(inbox.body.prompts[0].threadRootId).toBe(
          ctx.draft.source.threadRootId
        );
        const reply = yield* ctx.mcp("agents_send", {
          identityId: ctx.target.id,
          conversationId: ctx.conversationId,
          threadRootId: ctx.draft.source.threadRootId,
          text: "Thank you",
        });
        expect(reply.body.result.isError).toBe(false);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "discovery and delivery enforce both identities' reach, audience, membership and scopes",
    () =>
      Effect.gen(function* () {
        const ctx = yield* orchestration("directorycap");
        const ownerOnly = yield* createIdentity(ctx.bob.call, {
          name: "Private agent",
          handle: "private-agent",
          audience: "owner",
        });
        const outside = yield* createIdentity(ctx.bob.call, {
          name: "Other channel",
          handle: "other-channel",
          reach: { _tag: "Channels", conversationIds: [ctx.outsideId] },
        });
        const disabled = yield* createIdentity(ctx.bob.call, {
          name: "Disabled agent",
          handle: "disabled-agent",
        });
        yield* ctx.bob.call(`/v1/agents/identities/${disabled.id}`, {
          method: "PATCH",
          body: JSON.stringify({ enabled: false }),
        });
        const noRead = yield* createIdentity(ctx.bob.call, {
          name: "Not listening",
          handle: "not-listening",
          permissions: ["chat:write"],
        });
        const list = yield* ctx.rpc("/v1/agents.list", {
          conversationId: ctx.conversationId,
          limit: 1,
        });
        const second = yield* ctx.rpc("/v1/agents.list", {
          conversationId: ctx.conversationId,
          limit: 1,
          cursor: list.body.nextCursor,
        });
        expect(
          [...list.body.items, ...second.body.items]
            .map((agent: { id: string }) => agent.id)
            .sort()
        ).toEqual([ctx.identity.id, ctx.target.id].sort());
        const send = {
          identityId: ctx.target.id,
          conversationId: ctx.conversationId,
          threadRootId: ctx.draft.source.threadRootId,
          text: "Review",
        };
        for (const id of [
          ownerOnly.id,
          outside.id,
          disabled.id,
          noRead.id,
          "agid_missing",
        ]) {
          expect(
            (yield* ctx.rpc("/v1/agents.send", { ...send, identityId: id }))
              .body._tag
          ).toBe("IdentityNotFound");
        }
        expect(
          (yield* ctx.rpc("/v1/agents.list", { conversationId: ctx.outsideId }))
            .body._tag
        ).toBe("AgentRejected");
        expect(
          (yield* ctx.rpc("/v1/agents.send", {
            ...send,
            conversationId: ctx.outsideId,
          })).body._tag
        ).toBe("AgentRejected");
        const cli = yield* cliClient(ctx.secret);
        expect(
          (yield* cli("agents.list", { conversationId: ctx.outsideId })).code
        ).toBe(1);
        const readOnly = yield* rpcClient(
          yield* createKey(ctx.alice.call, ["chat:read"])
        );
        expect((yield* readOnly("/v1/agents.send", send)).body.scope).toBe(
          "chat:write"
        );
        yield* ctx.bob.call(`/v1/agents/identities/${ctx.target.id}`, {
          method: "PATCH",
          body: JSON.stringify({ audience: "owner" }),
        });
        expect((yield* ctx.rpc("/v1/agents.send", send)).body._tag).toBe(
          "IdentityNotFound"
        );
      }).pipe(Effect.scoped)
  );
});
