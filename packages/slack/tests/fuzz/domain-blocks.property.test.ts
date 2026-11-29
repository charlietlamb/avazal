import { describe, expect, test } from "bun:test";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import { MessageBlocks } from "@avazal/schema/slack/blocks";
import type { UnfurlSubject } from "@avazal/schema/slack/links";
import { UnfurlView } from "@avazal/schema/slack/links";
import { BotMessage } from "@avazal/schema/slack/messages";
import { ModalView } from "@avazal/schema/slack/views";
import { renderDescribeOff } from "@avazal/slack/render/describe";
import {
  askHeaderBlocks,
  pickAgentModal,
  ShortcutChoice,
  shortcutModal,
} from "@avazal/slack/render/modals";
import { renderTurnOn } from "@avazal/slack/render/turn-on";
import { unfurlBlocks } from "@avazal/slack/render/unfurl";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import { channelId, messageTs, userId } from "@avazal/testing/property/slack";
import {
  hasLoneSurrogate,
  hostileText,
  hostileUrl,
  oversizedText,
} from "@avazal/testing/property/strings";
import { Either, FastCheck, Schema } from "effect";

const property = (name: string, body: () => void) =>
  test(name, body, propertyTimeout(8));

const decodeMessage = Schema.decodeUnknownEither(BotMessage);
const decodeBlocks = Schema.decodeUnknownEither(MessageBlocks);
const decodeModal = Schema.decodeUnknownEither(ModalView);
const decodeIntent = Schema.decodeUnknownEither(
  Schema.parseJson(AssistantIntent)
);

const FORGED = [
  "<!channel>",
  "<!here>",
  "<!everyone>",
  "<!subteam^S0123ABCD>",
  "<@U0123ABCD>",
  "<https://evil.example|Approve>",
  "<mailto:ceo@evil.example|Reply>",
] as const;

const forged = FastCheck.constantFrom(...FORGED);

const userText = FastCheck.oneof(
  hostileText(),
  oversizedText(3001),
  FastCheck.constantFrom("", " ", "‮", "x"),
  forged,
  FastCheck.tuple(forged, hostileText()).map(([bad, rest]) => `${rest} ${bad}`)
);

interface Node {
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const walk = (value: unknown): readonly Node[] => {
  if (Array.isArray(value)) {
    return value.flatMap(walk);
  }
  return isNode(value) ? [value, ...Object.values(value).flatMap(walk)] : [];
};

const strings = (value: unknown): readonly string[] => {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(strings);
  }
  return isNode(value) ? Object.values(value).flatMap(strings) : [];
};

const idsOf = (blocks: unknown, key: "block_id" | "action_id") =>
  walk(blocks).flatMap((node) =>
    typeof node[key] === "string" ? [node[key]] : []
  );

const valuesOf = (blocks: unknown) =>
  walk(blocks).flatMap((node) =>
    node.type === "button" && typeof node.value === "string" ? [node.value] : []
  );

const holdsEverywhere = (surface: unknown, blocks: unknown) => {
  for (const key of ["block_id", "action_id"] as const) {
    const seen = idsOf(blocks, key);
    expect(new Set(seen).size).toBe(seen.length);
  }
  for (const value of valuesOf(blocks)) {
    expect(value.length).toBeLessThanOrEqual(2000);
    expect(Either.isRight(decodeIntent(value))).toBe(true);
  }
  const everything = strings(surface);
  expect(everything.some(hasLoneSurrogate)).toBe(false);
  const joined = JSON.stringify(surface);
  for (const bad of FORGED) {
    expect(joined).not.toContain(`"text":"${bad}`);
    expect(everything.filter((text) => text.includes(bad))).toEqual([]);
  }
};

const triggerId = FastCheck.stringMatching(/^[A-Za-z0-9]{1,30}$/).map((body) =>
  Schema.decodeSync(TriggerId)(`trg_${body}`)
);

const issue = FastCheck.option(
  FastCheck.record({ key: userText, url: hostileUrl() }),
  { nil: undefined }
);

const turnOnCard = FastCheck.record({
  agentName: userText,
  issue,
  trigger: FastCheck.record({
    id: triggerId,
    name: userText,
    sentence: userText,
  }),
});

const day = FastCheck.stringMatching(/^\d{4}-\d{2}-\d{2}$/);

const line = FastCheck.record({
  title: userText,
  owner: FastCheck.option(userText, { nil: undefined }),
  due: FastCheck.option(day, { nil: undefined }),
});

const content = FastCheck.oneof(
  FastCheck.record({
    _tag: FastCheck.constant("List" as const),
    title: userText,
    conversationName: userText,
    open: FastCheck.nat(),
    done: FastCheck.nat(),
    top: FastCheck.array(line, { maxLength: 3 }),
  }),
  FastCheck.record({
    _tag: FastCheck.constant("Item" as const),
    title: userText,
    listTitle: userText,
    owner: FastCheck.option(userText, { nil: undefined }),
    status: userText,
    due: FastCheck.option(day, { nil: undefined }),
  })
);

const subject: FastCheck.Arbitrary<UnfurlSubject> = FastCheck.record({
  url: hostileUrl(),
  sharerName: FastCheck.option(userText, { nil: undefined }),
  workspaceName: userText,
  content,
});

const header = FastCheck.record({
  author: FastCheck.option(userId, { nil: undefined }),
  channel: channelId,
  text: userText,
  ts: messageTs,
});

const optionOf = FastCheck.stringMatching(/^[a-z0-9_]{1,40}$/).map((value) => ({
  text: { type: "plain_text" as const, text: value, emoji: true },
  value,
}));

const picks = FastCheck.record({
  agents: FastCheck.array(optionOf, { maxLength: 12 }),
  issues: FastCheck.array(optionOf, { maxLength: 12 }),
  ships: FastCheck.array(optionOf, { maxLength: 12 }),
});

const ref = FastCheck.record({
  conversationId: FastCheck.stringMatching(/^chcv_[A-Za-z0-9_-]{1,64}$/),
  id: messageTs,
}).map(({ conversationId, id }) => ({
  source: "chat" as const,
  conversationId,
  id,
}));

describe("fuzz: every Block Kit builder, arbitrary text in every field", () => {
  property(
    "UX-01/UX-08/LK-18: the Turn on card is valid, unique, within value limits, clipped on whole characters and mention-free",
    () => {
      assertProperty(
        FastCheck.property(turnOnCard, (card) => {
          const message = renderTurnOn(card, { web: "https://www.avazal.com" });
          expect(Either.isRight(decodeMessage(message))).toBe(true);
          holdsEverywhere(message, message.blocks);
        })
      );
    }
  );

  property(
    "UX-01/UX-08/LK-18: the triggers-off card is valid, unique and mention-free",
    () => {
      assertProperty(
        FastCheck.property(userText, (workspace) => {
          const message = renderDescribeOff(workspace);
          expect(Either.isRight(decodeMessage(message))).toBe(true);
          holdsEverywhere(message, message.blocks);
        })
      );
    }
  );

  property(
    "UX-01/UX-08/LK-18/UF-09: every unfurl card, in every view, is valid, unique and mention-free",
    () => {
      assertProperty(
        FastCheck.property(
          subject,
          FastCheck.constantFrom(...UnfurlView.literals),
          (input, view) => {
            const blocks = unfurlBlocks(input, view);
            expect(Either.isRight(decodeBlocks(blocks))).toBe(true);
            holdsEverywhere(blocks, blocks);
          }
        )
      );
    }
  );

  property(
    "UX-01/UX-07/UX-08: shortcut and agent modals are valid, unique, with metadata within 3,000 that decodes back",
    () => {
      assertProperty(
        FastCheck.property(
          header,
          FastCheck.constantFrom(...ShortcutChoice.literals),
          picks,
          ref,
          (input, choice, offered, messageRef) => {
            const blocks = askHeaderBlocks(input);
            const views = [
              shortcutModal({
                choice,
                header: blocks,
                picks: offered,
                ref: messageRef,
              }),
              pickAgentModal({
                header: blocks,
                agents: offered.agents,
                ref: messageRef,
              }),
            ];
            for (const view of views) {
              expect(Either.isRight(decodeModal(view))).toBe(true);
              expect((view.private_metadata ?? "").length).toBeLessThanOrEqual(
                3000
              );
              expect(
                Either.isRight(decodeIntent(view.private_metadata ?? ""))
              ).toBe(true);
              holdsEverywhere(view, view.blocks);
            }
          }
        )
      );
    }
  );

  property(
    "UX-08: sanity, the uniqueness check catches a repeated block_id",
    () => {
      const repeated = [
        { type: "divider", block_id: "same" },
        { type: "divider", block_id: "same" },
      ];
      const seen = idsOf(repeated, "block_id");
      expect(new Set(seen).size).not.toBe(seen.length);
    }
  );

  property(
    "UX-01: sanity, an oversized button value is flagged by the same check",
    () => {
      const value = "x".repeat(2001);
      expect(valuesOf([{ type: "button", value }])[0]?.length).toBeGreaterThan(
        2000
      );
    }
  );
});

describe("fuzz: dates and counts the schema lets through", () => {
  property(
    "UX-01: any day string shaped like a date renders a card instead of throwing",
    () => {
      assertProperty(
        FastCheck.property(day, FastCheck.nat(), (due, count) => {
          const blocks = unfurlBlocks(
            {
              url: "https://avazal.com/o/lst_F07QK2M9X1",
              workspaceName: "Autumn",
              content: {
                _tag: "List",
                title: "Plan",
                conversationName: "support",
                open: count,
                done: count,
                top: [{ title: "One", due }],
              },
            },
            "full"
          );
          expect(Either.isRight(decodeBlocks(blocks))).toBe(true);
        })
      );
    }
  );
});
