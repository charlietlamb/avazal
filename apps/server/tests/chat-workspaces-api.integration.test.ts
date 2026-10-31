import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation, chatWorkspace } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import {
  ChatApiHarness,
  signedIn,
  signedInWithBoard,
} from "./chat-read-harness";

interface Connection {
  readonly account: { readonly id: string };
  readonly workspace: { readonly id: string };
}

const accountOf = (
  call: Effect.Effect.Success<ReturnType<typeof signedIn>>["call"]
) =>
  Effect.gen(function* () {
    const response = yield* call("/v1/chat/workspaces");
    const [connection]: readonly Connection[] = response.body;
    if (connection === undefined) {
      return yield* Effect.dieMessage("no chat connection");
    }
    return connection.account.id;
  });

it.live(ChatApiHarness, 90_000)("chat workspaces api", (it) => {
  it.effect("disconnect deletes the workspace and every conversation", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { call, workspaceId } = yield* signedInWithBoard("chat-disconnect");
      const accountId = yield* accountOf(call);

      const response = yield* call(`/v1/chat/accounts/${accountId}`, {
        method: "DELETE",
      });

      expect([response.status, response.body]).toEqual([
        200,
        { providerAccessRevoked: true },
      ]);
      expect((yield* call("/v1/chat/workspaces")).body).toEqual([]);
      const leftovers = yield* Effect.promise(() =>
        Promise.all([
          db
            .select({ id: chatWorkspace.id })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, workspaceId)),
          db
            .select({ id: chatConversation.id })
            .from(chatConversation)
            .where(eq(chatConversation.workspaceId, workspaceId)),
        ])
      );
      expect(leftovers.map((rows) => rows.length)).toEqual([0, 0]);
    }).pipe(Effect.scoped)
  );

  it.effect("another user's account and workspace are not found", () =>
    Effect.gen(function* () {
      const owner = yield* signedInWithBoard("chat-owner");
      const accountId = yield* accountOf(owner.call);
      const stranger = yield* signedIn("chat-stranger");

      const disconnect = yield* stranger.call(
        `/v1/chat/accounts/${accountId}`,
        { method: "DELETE" }
      );
      const reimport = yield* stranger.call(
        `/v1/chat/workspaces/${owner.workspaceId}/reimport`,
        { method: "POST" }
      );

      expect([disconnect.status, reimport.status]).toEqual([404, 404]);
      expect((yield* owner.call("/v1/chat/workspaces")).body.length).toBe(1);
    }).pipe(Effect.scoped)
  );

  it.effect("reimport accepts the viewer's own workspace", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-reimport");

      const response = yield* call(
        `/v1/chat/workspaces/${workspaceId}/reimport`,
        { method: "POST" }
      );

      expect(response.status).toBe(204);
    }).pipe(Effect.scoped)
  );
});
