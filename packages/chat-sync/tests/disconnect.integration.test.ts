import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatAccount, chatWorkspace } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatSync } from "../src/services/chat-sync";
import { ConnectChat } from "../src/services/connections/connect-chat";
import { connect, harness } from "./harness";

it.live(harness(true))("Slack disconnect paths", (it) => {
  it.effect(
    "unlink revokes credentials even when the chat connection is missing",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* SlackFake;
        const linked = yield* connect(
          "disconnect-orphan",
          DEFAULT_WORKSPACE.bob
        );
        yield* Effect.promise(() =>
          db
            .delete(chatWorkspace)
            .where(eq(chatWorkspace.organizationId, linked.organizationId))
        );
        const before = (yield* fake.requests()).filter(
          (request) => request.method === "auth.revoke"
        ).length;
        yield* (yield* ConnectChat).onUnlinking(linked.authAccountId);
        expect(
          (yield* fake.requests()).filter(
            (request) => request.method === "auth.revoke"
          ).length - before
        ).toBe(1);
      })
  );
  it.effect(
    "unlink revokes Slack access before deleting local connection data",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* SlackFake;
        const linked = yield* connect(
          "disconnect-unlink",
          DEFAULT_WORKSPACE.alice
        );
        if (!linked.accountId) {
          return yield* Effect.dieMessage("Missing account");
        }
        const accountId = linked.accountId;
        yield* (yield* ConnectChat).onUnlinking(linked.authAccountId);
        expect(
          (yield* fake.requests()).some(
            (request) =>
              request.method === "auth.revoke" &&
              request.tokenUserId === DEFAULT_WORKSPACE.alice
          )
        ).toBe(true);
        const [remaining] = yield* Effect.promise(() =>
          db.select().from(chatAccount).where(eq(chatAccount.id, accountId))
        );
        expect(remaining).toBeUndefined();
      })
  );

  it.effect(
    "queued workspace removal revokes each user despite a Slack failure",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* SlackFake;
        const first = yield* connect(
          "disconnect-workspace",
          DEFAULT_WORKSPACE.alice
        );
        yield* connect("disconnect-colleague", DEFAULT_WORKSPACE.bob, first);
        const [workspace] = yield* Effect.promise(() =>
          db
            .select()
            .from(chatWorkspace)
            .where(eq(chatWorkspace.organizationId, first.organizationId))
        );
        if (!workspace) {
          return yield* Effect.dieMessage("Missing workspace");
        }
        const before = (yield* fake.requests()).filter(
          (request) => request.method === "auth.revoke"
        ).length;
        yield* fake.refuseNext("auth.revoke", "invalid_arguments");
        yield* (yield* ChatSync).handle({
          _tag: "ChatDelete",
          target: {
            _tag: "Workspace",
            workspaceId: toWorkspaceId(workspace.id),
          },
        });
        expect(
          (yield* fake.requests()).filter(
            (request) => request.method === "auth.revoke"
          ).length - before
        ).toBe(2);
        expect(
          yield* Effect.promise(() =>
            db
              .select()
              .from(chatWorkspace)
              .where(eq(chatWorkspace.id, workspace.id))
          )
        ).toEqual([]);
      })
  );
});
