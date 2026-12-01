import { expect } from "bun:test";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Schema } from "effect";
import type { StoredReceipt } from "../../src/repositories/receipt-store";
import { NoticeBlocks } from "../../src/services/notices/notice-blocks";
import { NoticeViews } from "../../src/services/notices/notice-views";
import {
  PR,
  PR_KEY,
  REPLY,
  ShippingTestLive,
  shippingWorld,
  typed,
} from "./support/shipping";

const decodeIntent = Schema.decodeUnknownSync(
  Schema.parseJson(AssistantIntent)
);

const rendered = <E, R>(
  member: Member,
  stored: Effect.Effect<Option.Option<StoredReceipt>, E, R>
) =>
  Effect.gen(function* () {
    const receipt = Option.getOrThrow(yield* stored);
    const [view] = yield* Effect.flatMap(NoticeViews, (views) =>
      views.views(member, [receipt])
    );
    const notice = yield* NoticeBlocks;
    return yield* notice.blocks(
      receipt,
      Option.getOrThrow(Option.fromNullable(view))
    );
  });

const actionsOf = (message: BotMessage) =>
  message.blocks.flatMap((block) =>
    block.type === "actions"
      ? block.elements.flatMap((element) =>
          element.type === "button"
            ? [{ id: element.action_id, value: decodeIntent(element.value) }]
            : []
        )
      : []
  );

it.live(ShippingTestLive, 60_000)("DraftNoticeBlocks", (it) => {
  it.effect(
    "a placed draft shows the drafted text with Send and Edit carrying the fixture's intents",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("blocks-placed", "maya");
        yield* w.ship(PR);
        const draftId = yield* w.draftId(PR_KEY);
        const message = Option.getOrThrow(
          yield* rendered(w.maya, w.receipt(PR_KEY))
        );
        expect(message.text).toBe(
          "<https://github.com/acme/app/pull/12|PR #12> merged, so this ask is fixed."
        );
        expect(JSON.stringify(message.blocks)).toContain(`“${REPLY}”`);
        expect(actionsOf(message)).toEqual([
          {
            id: "Call:send",
            value: {
              _tag: "Call",
              action: { tool: "asks_reply", input: { draft: draftId } },
            },
          },
          {
            id: "OpenModal:edit",
            value: {
              _tag: "OpenModal",
              kind: "edit_draft",
              ref: {
                source: "chat",
                conversationId: w.message.conversationId,
                id: w.message.messageId,
              },
              draftId,
            },
          },
        ]);
        expect(JSON.stringify(message.blocks)).toContain(
          "Posts as you in the thread in <#C0EFFECTS>"
        );
      })
  );

  it.effect(
    "when the owner already had a draft in the thread, the DM says so and has no Send",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("blocks-exists", "maya");
        yield* typed(
          w.maya,
          w.message.conversationId,
          w.message.messageId,
          plainRichText("my own words")
        );
        yield* w.ship(PR);
        const message = Option.getOrThrow(
          yield* rendered(w.maya, w.receipt(PR_KEY))
        );
        expect(actionsOf(message)).toEqual([]);
        expect(JSON.stringify(message.blocks)).toContain(
          "You have a draft in that thread already"
        );
        expect(JSON.stringify(message.blocks)).not.toContain("my own words");
      })
  );

  it.effect(
    "a placed draft the owner has since replaced renders as exists, never offering Send on their text",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("blocks-replaced", "maya");
        yield* w.ship(PR);
        yield* typed(
          w.maya,
          w.message.conversationId,
          w.message.messageId,
          plainRichText("rewrote it myself")
        );
        const message = Option.getOrThrow(
          yield* rendered(w.maya, w.receipt(PR_KEY))
        );
        expect(actionsOf(message)).toEqual([]);
        expect(JSON.stringify(message.blocks)).not.toContain(
          "rewrote it myself"
        );
      })
  );
});
