import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { toExternalId } from "@avazal/schema/chat/ids";
import type { ImportPlan } from "@avazal/schema/chat/messages/import";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, json, SLACK } from "../chat-write-harness";

const SLUG = "import-inventory";
const JOINED = [
  { id: "C0INVCHANNEL", kind: "public_channel", externalHost: "T0EXTERNAL" },
  { id: "G0INVPRIVATE", kind: "private_channel" },
  { id: "C0INVARCHIVED", kind: "public_channel", archived: true },
  { id: "G0INVGROUP", kind: "mpim" },
] as const;
const UNJOINED = ["public_channel", "private_channel"] as const;

it.live(ChatApiHarness, 60_000)("onboarding import inventory", (it) => {
  it.effect(
    "the import plan mirrors joined conversations across short Slack pages and honors selected channels",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const member = "U0IMPORTINVENTORY";
        yield* Effect.forEach(
          JOINED,
          (channel) =>
            fake.addConversation({
              ...channel,
              name: channel.id.toLowerCase(),
              members: [member, SLACK.bob, SLACK.alice],
            }),
          { discard: true }
        );
        yield* Effect.forEach(
          UNJOINED,
          (kind) =>
            fake.addConversation({
              id: kind === "public_channel" ? "C0INVOTHER" : "G0INVOTHER",
              kind,
              name: kind,
              members: [SLACK.bob],
            }),
          { discard: true }
        );
        yield* fake.setChaos({
          methods: ["users.conversations"],
          pageLimit: 1,
        });
        const { call, conversationOf, workspaceId, memberId, dm } =
          yield* connectSlack(SLUG).pipe(Effect.ensuring(fake.setChaos({})));
        const root = `/v1/chat/workspaces/${workspaceId}`;
        const plan = () =>
          Effect.map(call(`${root}/messages/import`), ({ status, body }) => {
            expect(status).toBe(200);
            const value: ImportPlan = body;
            expect(value.memberId).toBe(toExternalId(memberId));
            return Object.fromEntries(
              value.conversations.map(({ conversationId, direct }) => [
                conversationId,
                direct,
              ])
            );
          });
        const { status } = yield* call(`${root}/import`);
        expect(status).toBe(200);
        expect(yield* plan()).toEqual({
          [SLACK.general]: false,
          [dm]: true,
          ...Object.fromEntries(
            JOINED.map(({ id, kind }) => [id, kind === "mpim"])
          ),
        });
        expect(
          (yield* fake.requests()).filter(
            ({ method, tokenUserId }) =>
              method === "users.conversations" && tokenUserId === memberId
          )
        ).toHaveLength(JOINED.length + 2);

        expect(
          (yield* call(`${root}/import`, json("PUT", { mode: "selected" })))
            .status
        ).toBe(204);
        expect(yield* plan()).toEqual({});
        const { id } = JOINED[1];
        expect(
          (yield* call(
            `${root}/import/${conversationOf(id)}`,
            json("PUT", { enabled: true })
          )).status
        ).toBe(204);
        expect(yield* plan()).toEqual({ [id]: false });
      }).pipe(Effect.scoped)
  );
});
