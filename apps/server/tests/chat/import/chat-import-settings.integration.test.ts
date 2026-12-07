import { expect } from "bun:test";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { Database } from "@avazal/db/client";
import { chatMessage, member, user } from "@avazal/db/schema";
import { seedMember } from "@avazal/db/testing/fixtures";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, SLACK } from "../chat-write-harness";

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

  it.effect(
    "off channels stay out of the sidebar and thread fetches, and joining switches import on",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        yield* fake.addConversation({
          id: "C0LOBBYPICK",
          kind: "public_channel",
          name: "lobby",
          members: [SLACK.alice, SLACK.bob],
        });
        const { call, conversationOf, workspaceId } = yield* connectSlack(
          "chat-import-hidden",
          null
        );
        const general = conversationOf(SLACK.general);
        const root = yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text: "old thread",
        });
        yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text: "old reply",
          threadTs: root.ts,
        });
        yield* sync.handle({
          _tag: "ChatFetchReplies",
          workspaceId,
          conversationId: ExternalId.make(SLACK.general),
          rootId: ExternalId.make(root.ts),
        });
        const stored = yield* Effect.promise(() =>
          db
            .select({ id: chatMessage.externalId })
            .from(chatMessage)
            .where(eq(chatMessage.conversationId, general))
        );
        const sidebarIds = (scope: string) =>
          Effect.map(
            call(`/v1/chat/sidebar?workspaceId=${workspaceId}&scope=${scope}`),
            (response) =>
              (
                response.body.rows as readonly {
                  conversation: { id: string };
                }[]
              ).map((row) => row.conversation.id)
          );
        const importedBefore = yield* sidebarIds("imported");
        const everything = yield* sidebarIds("all");

        const directory = yield* call(
          `/v1/chat/workspaces/${workspaceId}/conversations`
        );
        const lobby = (
          directory.body.channels as readonly {
            conversation: { id: string; name: string };
          }[]
        ).find((row) => row.conversation.name === "lobby");
        const joined = yield* call(
          `/v1/chat/conversations/${lobby?.conversation.id}/join`,
          { method: "POST" }
        );
        const settings = yield* call(
          `/v1/chat/workspaces/${workspaceId}/import`
        );

        expect({
          stored: stored.length,
          importedBefore,
          generalListed: everything.includes(general),
          joined: joined.status,
          lobbyOn: settings.body.conversations.some(
            (row: { conversationId: string; enabled: boolean }) =>
              row.conversationId === lobby?.conversation.id && row.enabled
          ),
        }).toEqual({
          stored: 0,
          importedBefore: [],
          generalListed: true,
          joined: 204,
          lobbyOn: true,
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "an unjoined public channel imports as a read-only preview until joined",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.addConversation({
          id: "C0PREVIEW",
          kind: "public_channel",
          name: "preview-room",
          members: [SLACK.alice, SLACK.bob],
        });
        const { call, memberId, workspaceId } = yield* connectSlack(
          "chat-import-preview",
          null
        );
        const directory = yield* call(
          `/v1/chat/workspaces/${workspaceId}/conversations`
        );
        const room = (
          directory.body.channels as readonly {
            conversation: { id: string; name: string };
          }[]
        ).find((row) => row.conversation.name === "preview-room");
        const roomId = room?.conversation.id ?? "";
        const enabled = yield* call(
          `/v1/chat/workspaces/${workspaceId}/import/${roomId}`,
          { method: "PUT", body: JSON.stringify({ enabled: true }) }
        );
        const plan = yield* call(
          `/v1/chat/workspaces/${workspaceId}/messages/import`
        );
        const post = yield* call(`/v1/chat/conversations/${roomId}/messages`, {
          method: "POST",
          body: JSON.stringify({
            content: {
              blocks: [
                {
                  _tag: "Section",
                  inlines: [{ _tag: "Text", text: "hi", style: {} }],
                },
              ],
            },
          }),
        });
        const browsed = yield* call(
          `/v1/chat/workspaces/${workspaceId}/conversations`
        );
        const sidebar = yield* call(
          `/v1/chat/sidebar?workspaceId=${workspaceId}`
        );
        const memberAfterPreview = (yield* fake.conversation(
          "C0PREVIEW"
        ))?.members.has(memberId);
        const joined = yield* call(`/v1/chat/conversations/${roomId}/join`, {
          method: "POST",
        });
        const sidebarAfterJoin = yield* call(
          `/v1/chat/sidebar?workspaceId=${workspaceId}`
        );
        const inSidebar = (body: {
          rows: readonly { conversation: { id: string } }[];
        }) => body.rows.some((row) => row.conversation.id === roomId);

        expect({
          enabled: enabled.status,
          planned: (
            plan.body.conversations as readonly { conversationId: string }[]
          ).some((row) => row.conversationId === "C0PREVIEW"),
          post: post.status,
          browsedJoined: (
            browsed.body.channels as readonly {
              conversation: { id: string };
              joined: boolean;
            }[]
          ).find((row) => row.conversation.id === roomId)?.joined,
          inSidebarBeforeJoin: inSidebar(sidebar.body),
          memberAfterPreview,
          joined: joined.status,
          inSidebarAfterJoin: inSidebar(sidebarAfterJoin.body),
        }).toEqual({
          enabled: 204,
          planned: true,
          post: 422,
          browsedJoined: false,
          inSidebarBeforeJoin: false,
          memberAfterPreview: false,
          joined: 204,
          inSidebarAfterJoin: true,
        });
      }).pipe(Effect.scoped)
  );

  it.effect("members cannot read or change import settings", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { call, workspaceId } = yield* connectSlack("chat-import-member");
      const [owner] = yield* Effect.promise(() =>
        db
          .select({ id: user.id, organizationId: member.organizationId })
          .from(user)
          .innerJoin(member, eq(member.userId, user.id))
          .where(eq(user.email, "chat-import-member@acme.test"))
      );
      yield* seedMember(owner?.organizationId ?? "", "import_heir", "owner");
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
