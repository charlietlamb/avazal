import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { member, user } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

interface PlanConversation {
  readonly conversationId: string;
}

it.live(ChatApiHarness, 180_000)("chat import settings", (it) => {
  it.effect("an owner's workspace imports only the channels switched on", () =>
    Effect.gen(function* () {
      const { call, conversationOf, dm, memberId, workspaceId } =
        yield* connectSlack("chat-import-pick", null);
      const settingsPath = `/v1/chat/workspaces/${workspaceId}/import`;
      const importPath = `/v1/chat/workspaces/${workspaceId}/messages/import`;
      const planned = () =>
        Effect.map(call(importPath), (response) =>
          (response.body.conversations as readonly PlanConversation[])
            .map((row) => row.conversationId)
            .sort()
        );

      const initial = yield* call(settingsPath);
      const planWhileOff = yield* planned();
      const enable = yield* call(
        `${settingsPath}/${conversationOf(SLACK.general)}`,
        { method: "PUT", body: JSON.stringify({ enabled: true }) }
      );
      const planWithGeneral = yield* planned();
      const offBatch = yield* call(importPath, {
        method: "PUT",
        body: JSON.stringify({
          memberId,
          conversationId: dm,
          messages: [],
        }),
      });
      const all = yield* call(settingsPath, {
        method: "PUT",
        body: JSON.stringify({ mode: "all" }),
      });
      const planWithAll = yield* planned();

      expect({
        mode: initial.body.mode,
        planWhileOff,
        enable: enable.status,
        planWithGeneral,
        offBatch: offBatch.status,
        all: all.status,
        planWithAll,
      }).toEqual({
        mode: "selected",
        planWhileOff: [],
        enable: 204,
        planWithGeneral: [SLACK.general],
        offBatch: 422,
        all: 204,
        planWithAll: [dm, SLACK.general].sort(),
      });
    }).pipe(Effect.scoped)
  );

  it.effect("members cannot read or change import settings", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { call, workspaceId } = yield* connectSlack("chat-import-member");
      const [owner] = yield* Effect.promise(() =>
        db
          .select({ id: user.id })
          .from(user)
          .where(eq(user.email, "chat-import-member@acme.test"))
      );
      yield* Effect.promise(() =>
        db
          .update(member)
          .set({ role: "member" })
          .where(eq(member.userId, owner?.id ?? ""))
      );
      const path = `/v1/chat/workspaces/${workspaceId}/import`;

      const read = yield* call(path);
      const write = yield* call(path, {
        method: "PUT",
        body: JSON.stringify({ mode: "selected" }),
      });

      expect([read.status, write.status]).toEqual([403, 403]);
    }).pipe(Effect.scoped)
  );
});
