import { describe, expect, test } from "bun:test";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { ModalView } from "@avazal/schema/slack/views";
import { assertProperty } from "@avazal/testing/property/runs";
import { messageTs } from "@avazal/testing/property/slack";
import { hostileText } from "@avazal/testing/property/strings";
import { Either, FastCheck, Schema } from "effect";
import {
  askHeaderBlocks,
  ShortcutChoice,
  shortcutModal,
} from "../../src/render/modals";

const decodeModal = Schema.decodeUnknownEither(ModalView);
const decodeIntent = Schema.decodeUnknownEither(
  Schema.parseJson(AssistantIntent)
);

const conversationId = FastCheck.stringMatching(/^[A-Za-z0-9_-]{1,64}$/).map(
  (body) => ConversationId.make(`chcv_${body}`)
);

const pick = FastCheck.record({
  text: hostileText().map((text) => ({
    type: "plain_text" as const,
    text: text.slice(0, 75) || "Agent",
  })),
  value: FastCheck.stringMatching(/^[a-z0-9_]{1,150}$/),
});

const modalInput = FastCheck.record({
  choice: FastCheck.constantFrom(...ShortcutChoice.literals),
  conversationId,
  ts: messageTs,
  author: FastCheck.option(hostileText(), { nil: undefined }),
  channel: hostileText(),
  text: hostileText(),
  agents: FastCheck.array(pick, { maxLength: 100 }),
});

describe("shortcut modal", () => {
  test("UX-07: private_metadata fits Slack's 3,000 and decodes back to its ask", () => {
    assertProperty(
      FastCheck.property(modalInput, (input) => {
        const ref = {
          source: "chat" as const,
          conversationId: input.conversationId,
          id: ExternalId.make(input.ts),
        };
        const view = shortcutModal({
          choice: input.choice,
          header: askHeaderBlocks({
            author: input.author,
            channel: input.channel,
            text: input.text,
            ts: input.ts,
          }),
          picks: { agents: input.agents, issues: [], ships: [] },
          ref,
        });
        const metadata = view.private_metadata ?? "";
        const intent = decodeIntent(metadata);
        return (
          metadata.length <= 3000 &&
          Either.isRight(decodeModal(view)) &&
          Either.isRight(intent) &&
          intent.right._tag === "OpenModal" &&
          JSON.stringify(intent.right.ref) === JSON.stringify(ref)
        );
      })
    );
  });

  test("UX-07: a modal accepts metadata at exactly 3,000 and refuses 3,001", () => {
    const view = (length: number) => ({
      type: "modal",
      title: { type: "plain_text", text: "Avazal actions" },
      private_metadata: "x".repeat(length),
      blocks: [],
    });
    expect(Either.isRight(decodeModal(view(3000)))).toBe(true);
    expect(Either.isLeft(decodeModal(view(3001)))).toBe(true);
  });
});
