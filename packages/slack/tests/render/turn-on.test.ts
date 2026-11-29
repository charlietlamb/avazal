import { describe, expect, test } from "bun:test";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { BotMessage, type TurnOnCard } from "@avazal/schema/slack/messages";
import { renderTurnOn } from "@avazal/slack/render/turn-on";
import { assertProperty } from "@avazal/testing/property/runs";
import { hasSlackControl, hostileText } from "@avazal/testing/property/strings";
import { FastCheck, Schema } from "effect";

const LINKS = { web: "https://avazal.com" };

const CARD: TurnOnCard = {
  agentName: "Avazal",
  issue: {
    key: "DATA-412",
    url: "https://linear.app/autumn/issue/DATA-412",
  },
  trigger: {
    id: TriggerId.make("trg_bug_acks"),
    name: "Customer bug acks",
    sentence:
      "When a customer reports a bug in #support, reply in the thread that we're on it and link the issue.",
  },
};

const decodeMessage = Schema.decodeUnknownSync(Schema.parseJson(BotMessage), {
  onExcessProperty: "error",
});
const isStrictMessage = Schema.is(BotMessage, { onExcessProperty: "error" });

const OWN_LINK = /<https:\/\/linear\.app\/autumn\/issue\/DATA-412\|/g;

const mrkdwnTexts = ({ blocks }: BotMessage) =>
  blocks.flatMap((block) => {
    switch (block.type) {
      case "section":
        return block.text === undefined ? [] : [block.text.text];
      case "context":
        return block.elements.flatMap((element) =>
          element.type === "mrkdwn" ? [element.text] : []
        );
      default:
        return [];
    }
  });

describe("renderTurnOn", () => {
  test("reproduces the Turn on fixture", async () => {
    const fixture = await Bun.file(
      new URL("../../fixtures/blocks/dm-turn-on.json", import.meta.url)
    ).text();
    expect(renderTurnOn(CARD, LINKS)).toEqual(decodeMessage(fixture));
  });

  test("a rule added outside an issue leaves the issue out", () => {
    const { issue: _issue, ...card } = CARD;
    const [first] = renderTurnOn(card, LINKS).blocks;
    expect(first?.type === "section" && first.text?.text).toBe(
      "Avazal added a rule. It stays off until you turn it on."
    );
  });

  test("agent, rule name and sentence never fire a mention or link", () =>
    assertProperty(
      FastCheck.property(
        hostileText(),
        hostileText(),
        hostileText(),
        (agentName, name, sentence) => {
          const message = renderTurnOn(
            {
              ...CARD,
              agentName,
              trigger: { ...CARD.trigger, name, sentence },
            },
            LINKS
          );
          return (
            isStrictMessage(message) &&
            [message.text, ...mrkdwnTexts(message)].every(
              (text) => !hasSlackControl(text.replace(OWN_LINK, ""))
            )
          );
        }
      )
    ));
});
