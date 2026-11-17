import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { rpcClient } from "./orchestration-clients";
import {
  createIdentity,
  createKey,
  ORCHESTRATION_SCOPES,
  OrchestrationHarness,
  orchestration,
} from "./orchestration-harness";

it.live(OrchestrationHarness, 120_000)("public agent handle routing", (it) => {
  it.effect("hyphenated handles route only to the exact identity's inbox", () =>
    Effect.gen(function* () {
      const ctx = yield* orchestration("handles");
      const prefix = yield* createIdentity(ctx.bob.call, {
        name: "Prefix reviewer",
        handle: "review",
      });
      const prefixRpc = yield* rpcClient(
        yield* createKey(ctx.bob.call, ORCHESTRATION_SCOPES, prefix.id)
      );
      for (const handle of ["review-bot", "review-"]) {
        const identity = yield* createIdentity(ctx.bob.call, {
          name: `Reviewer ${handle}`,
          handle,
        });
        const target = yield* rpcClient(
          yield* createKey(ctx.bob.call, ORCHESTRATION_SCOPES, identity.id)
        );
        const before = yield* target("/v1/inbox.next");
        const sent = yield* ctx.mcp("agents_send", {
          identityId: identity.id,
          conversationId: ctx.conversationId,
          threadRootId: ctx.draft.source.threadRootId,
          text: "Review exactly this",
        });
        expect(sent.body.result.isError).toBe(false);
        const inbox = yield* target("/v1/inbox.next", {
          cursor: before.body.cursor,
        });
        expect(
          inbox.body.prompts.map((prompt: { text: string }) => prompt.text)
        ).toEqual(["Review exactly this"]);
      }
      expect((yield* prefixRpc("/v1/inbox.next")).body.prompts).toEqual([]);
    }).pipe(Effect.scoped)
  );
});
