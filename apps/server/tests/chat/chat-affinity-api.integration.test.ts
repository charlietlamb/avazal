import { expect } from "bun:test";
import type { Affinity } from "@avazal/schema/chat/api/people";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

const mentioning = (memberId: string): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "MemberMention", memberId: ExternalId.make(memberId) },
        { _tag: "Text", text: " can you look?" },
      ],
    },
  ],
});

const hello: RichText = {
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: "hello" }] }],
};

it.live(ChatApiHarness, 180_000)("chat affinity api", (it) => {
  it.effect("people you mention and message rank by decayed history", () =>
    Effect.gen(function* () {
      const { call, conversationOf, memberId, workspaceId } =
        yield* connectSlack("affinity");
      const general = conversationOf(SLACK.general);
      const dm = conversationOf(`D0${memberId.slice(2)}`);
      const send = (conversationId: string, content: RichText) =>
        call(`/v1/chat/conversations/${conversationId}/messages`, {
          method: "POST",
          body: JSON.stringify({ content }),
        });
      expect((yield* send(general, mentioning(SLACK.bob))).status).toBe(201);
      expect((yield* send(general, mentioning(SLACK.bob))).status).toBe(201);
      expect((yield* send(general, mentioning(SLACK.alice))).status).toBe(201);
      expect((yield* send(dm, hello)).status).toBe(201);

      const response = yield* call(
        `/v1/chat/workspaces/${workspaceId}/affinity`
      );
      expect(response.status).toBe(200);
      const entries: readonly Affinity[] = response.body;
      const score = (key: string) =>
        entries.find((entry) => entry.key === key)?.score ?? 0;
      expect(entries[0]?.key).toBe(`member:${SLACK.bob}`);
      expect(score(`member:${SLACK.bob}`)).toBeGreaterThan(
        score(`member:${SLACK.alice}`)
      );
      expect(score(`member:${SLACK.alice}`)).toBeGreaterThan(3);
      expect(score(`channel:${SLACK.general}`)).toBeGreaterThan(2);
      expect(entries.map(({ key }) => key)).not.toContain(`member:${memberId}`);
      expect(
        entries.every(
          (entry, index) =>
            index === 0 || (entries[index - 1]?.score ?? 0) >= entry.score
        )
      ).toBe(true);
    }).pipe(Effect.scoped)
  );

  it.effect("unknown and foreign workspaces are not found", () =>
    Effect.gen(function* () {
      const owner = yield* connectSlack("affinity-owner");
      const stranger = yield* connectSlack("affinity-stranger");
      const foreign = yield* stranger.call(
        `/v1/chat/workspaces/${owner.workspaceId}/affinity`
      );
      const missing = yield* stranger.call(
        "/v1/chat/workspaces/chws_missing/affinity"
      );
      expect([foreign.status, missing.status]).toEqual([404, 404]);
    }).pipe(Effect.scoped)
  );
});
