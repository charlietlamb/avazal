import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { apiClient } from "../api-client";
import { ChatApiHarness } from "./chat-read-harness";
import {
  connectWithChannel,
  json,
  SLACK,
  teammate,
} from "./chat-write-harness";

const fixture = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const connected = yield* connectWithChannel(slug, "private_channel");
    const list = yield* fake.surfaces.addList({
      title: "Delete regression",
      user: connected.memberId,
      schema: [
        { id: "Title", name: "Title", type: "text", is_primary_column: true },
      ],
      items: [
        { fields: { Title: { text: "Delete me" } } },
        { fields: { Title: { text: "Keep me" } } },
      ],
    });
    const [itemId, keptId] = list.itemIds;
    if (itemId === undefined || keptId === undefined) {
      return yield* Effect.dieMessage("Delete fixture needs two items");
    }
    const path = `/v1/chat/conversations/${connected.conversationId}/lists/${list.id}`;
    return {
      ...connected,
      fake,
      list,
      itemId,
      keptId,
      path,
      itemPath: `${path}/items/${itemId}`,
    };
  });

it.live(ChatApiHarness, 180_000)("chat surface delete api", (it) => {
  it.effect("requires authentication without deleting the provider item", () =>
    Effect.gen(function* () {
      const { fake, list, itemId, itemPath } = yield* fixture("delete-anon");
      const anonymous = yield* apiClient({ jar: { header: () => "" } });
      const response = yield* anonymous(itemPath, json("DELETE"));
      expect(response.status).toBe(401);
      expect(yield* fake.surfaces.listItem(list.id, itemId)).toBeDefined();
    }).pipe(Effect.scoped)
  );

  it.effect("deletes the provider item and patches a warmed list cache", () =>
    Effect.gen(function* () {
      const { call, fake, list, itemId, keptId, path, itemPath } =
        yield* fixture("delete-success");
      const before = yield* call(path);
      expect(before.status).toBe(200);
      expect(
        before.body.tasks.map((task: { id: string }) => task.id).sort()
      ).toEqual([itemId, keptId].sort());
      const removed = yield* call(itemPath, json("DELETE"));
      expect(removed).toEqual({ status: 204, body: undefined });
      expect(yield* fake.surfaces.listItem(list.id, itemId)).toBeUndefined();
      expect(yield* fake.surfaces.listItem(list.id, keptId)).toBeDefined();
      const reads = (yield* fake.requests()).filter(
        (request) => request.method === "slackLists.items.list"
      ).length;
      const after = yield* call(path);
      expect(after.status).toBe(200);
      expect(after.body.tasks.map((task: { id: string }) => task.id)).toEqual([
        keptId,
      ]);
      expect(
        (yield* fake.requests()).filter(
          (request) => request.method === "slackLists.items.list"
        ).length
      ).toBe(reads);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "hides a private conversation from another organization member",
    () =>
      Effect.gen(function* () {
        const owner = yield* fixture("delete-private");
        const other = yield* teammate(
          "delete-other",
          owner,
          owner.workspaceId,
          SLACK.alice,
          []
        );
        const response = yield* other.call(owner.itemPath, json("DELETE"));
        expect(response.status).toBe(404);
        expect(
          yield* owner.fake.surfaces.listItem(owner.list.id, owner.itemId)
        ).toBeDefined();
      }).pipe(Effect.scoped)
  );

  it.effect("preserves the provider item and cached list on rejection", () =>
    Effect.gen(function* () {
      const { call, fake, list, itemId, path, itemPath } =
        yield* fixture("delete-refused");
      const before = yield* call(path);
      expect(before.status).toBe(200);
      yield* fake.refuseNext("slackLists.items.delete", "restricted_action");
      const response = yield* call(itemPath, json("DELETE"));
      expect(response).toEqual({
        status: 422,
        body: {
          _tag: "ChatRejected",
          reason: "Your Slack workspace doesn't allow this",
          code: "restricted_action",
        },
      });
      expect(yield* fake.surfaces.listItem(list.id, itemId)).toBeDefined();
      const after = yield* call(path);
      expect(after.status).toBe(200);
      expect(after.body.tasks).toEqual(before.body.tasks);
    }).pipe(Effect.scoped)
  );
});
