import { describe, expect, test } from "bun:test";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { BotMessage, type TurnOnCard } from "@avazal/schema/slack/messages";
import { escapeMrkdwn } from "@avazal/search/text/slack";
import { linkUrl } from "@avazal/slack/render/text";
import { renderTurnOn } from "@avazal/slack/render/turn-on";
import { assertProperty } from "@avazal/testing/property/runs";
import {
  FORGED_LINK_URL,
  hasSlackControl,
  hostileText,
  hostileUrl,
} from "@avazal/testing/property/strings";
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

  test("an issue url that would break out of its link renders the key alone", () => {
    const [first] = renderTurnOn(
      { ...CARD, issue: { key: "LIN-1", url: FORGED_LINK_URL } },
      LINKS
    ).blocks;
    expect(first?.type === "section" && first.text?.text).toBe(
      "Avazal added a rule while working on LIN-1. It stays off until you turn it on."
    );
  });

  test("an ampersand in the issue url is escapeMrkdwn inside its link", () => {
    const [first] = renderTurnOn(
      {
        ...CARD,
        issue: { key: "LIN-1", url: "https://linear.app/a/issue?x=1&y=2" },
      },
      LINKS
    ).blocks;
    expect(first?.type === "section" && first.text?.text).toBe(
      "Avazal added a rule while working on <https://linear.app/a/issue?x=1&amp;y=2|LIN-1>. It stays off until you turn it on."
    );
  });

  test("agent, rule name, sentence, issue key and url never fire a mention or link", () =>
    assertProperty(
      FastCheck.property(
        hostileText(),
        hostileText(),
        hostileText(),
        hostileText(),
        hostileUrl(),
        (agentName, name, sentence, key, url) => {
          const message = renderTurnOn(
            {
              agentName,
              issue: { key, url },
              trigger: { ...CARD.trigger, name, sentence },
            },
            LINKS
          );
          const href = linkUrl(url);
          const ownLink =
            href === undefined ? undefined : `<${escapeMrkdwn(href)}|`;
          return (
            isStrictMessage(message) &&
            [message.text, ...mrkdwnTexts(message)].every(
              (text) =>
                !hasSlackControl(
                  ownLink === undefined ? text : text.replace(ownLink, "")
                )
            )
          );
        }
      )
    ));
});
