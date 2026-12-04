import { describe, expect, test } from "bun:test";
import {
  type Trigger,
  TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import { BotMessage } from "@avazal/schema/slack/messages";
import {
  renderClarify,
  renderDescribed,
  renderDescribeLimited,
  renderDescribeSaved,
} from "@avazal/slack/render/describe";
import { assertProperty } from "@avazal/testing/property/runs";
import { hasSlackControl, hostileText } from "@avazal/testing/property/strings";
import { FastCheck, Option, Schema } from "effect";

const LINKS = { web: "https://avazal.com" };
const WORDS = "When a customer reports a bug in #support, draft a reply";
const NAMES = {
  agent: "Avazal",
  channels: new Map([["chcv_support", "C0SUPPORT"]]),
};

const DRAFT = Schema.decodeUnknownSync(TriggerDraft)({
  name: "Customer bug acks",
  scope: "personal",
  when: {
    sources: [
      {
        _tag: "Message",
        conditions: [
          { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
          { fieldId: "from", op: { _tag: "Is", values: ["external"] } },
          { fieldId: "where", op: { _tag: "Is", values: ["chcv_support"] } },
        ],
      },
    ],
  },
  agent: { _tag: "Avazal" },
  prompt: "Reply in the thread that we're on it.",
  routes: [{ _tag: "Thread", mode: "draft" }],
});

const SAVED: Trigger = {
  ...DRAFT,
  routes: DRAFT.routes ?? [],
  id: TriggerId.make("trg_bug_acks"),
  ownerId: "usr_ada",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
};

const decodeMessage = Schema.decodeUnknownSync(Schema.parseJson(BotMessage), {
  onExcessProperty: "error",
});
const decodeIntent = Schema.decodeUnknownOption(
  Schema.parseJson(AssistantIntent)
);
const isStrictMessage = Schema.is(BotMessage, { onExcessProperty: "error" });

const fixture = async (name: string) =>
  decodeMessage(
    await Bun.file(
      new URL(`../../fixtures/blocks/${name}.json`, import.meta.url)
    ).text()
  );

const buttons = ({ blocks }: BotMessage) =>
  blocks.flatMap((block) =>
    block.type === "actions"
      ? block.elements.flatMap((element) =>
          element.type === "button" ? [element] : []
        )
      : []
  );

const mrkdwnTexts = (message: BotMessage) => [
  message.text,
  ...message.blocks.flatMap((block) => {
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
  }),
];

describe("renderDescribed", () => {
  test("reproduces the describe fixture: Save carries the draft, Edit opens the web box with the words, Cancel is inline", async () => {
    const message = renderDescribed(
      { draft: DRAFT, notes: [], words: WORDS },
      NAMES,
      LINKS
    );
    expect(message).toEqual(await fixture("dm-describe"));
    const [save, edit, cancel] = buttons(message);
    expect(decodeIntent(save?.value ?? "")).toEqual(
      Option.some({
        _tag: "Call",
        action: {
          tool: "triggers_create",
          input: Schema.encodeSync(TriggerDraft)(DRAFT),
        },
      })
    );
    expect(edit?.url).toBe(
      `https://avazal.com/w/settings/triggers?describe=${encodeURIComponent(WORDS)}`
    );
    expect(cancel).toEqual({
      type: "button",
      action_id: "describe:cancel",
      text: { type: "plain_text", text: "Cancel", emoji: true },
    });
  });

  test("a draft whose Save value would pass 2,000 characters drops Save and makes Edit the primary action", () => {
    const message = renderDescribed(
      {
        draft: { ...DRAFT, prompt: "p".repeat(1990) },
        notes: [],
        words: WORDS,
      },
      NAMES,
      LINKS
    );
    expect(
      buttons(message).map(({ text, style }) => [text.text, style])
    ).toEqual([
      ["Edit", "primary"],
      ["Cancel", undefined],
    ]);
    expect(JSON.stringify(message)).toContain(
      "Too long to save from Slack · Edit opens it in Triggers to save"
    );
    expect(isStrictMessage(message)).toBe(true);
  });

  test("blank notes from the describer are left out", () => {
    const message = renderDescribed(
      {
        draft: DRAFT,
        notes: ["", "  ", "Watches #support only"],
        words: WORDS,
      },
      NAMES,
      LINKS
    );
    expect(isStrictMessage(message)).toBe(true);
    expect(message.blocks.at(-1)).toEqual({
      type: "context",
      block_id: "describe-note",
      elements: [
        {
          type: "mrkdwn",
          text: "Nothing runs until you save · Edit opens it in Triggers",
        },
        { type: "mrkdwn", text: "Watches #support only" },
      ],
    });
  });

  test("hostile words, notes and prompt never fire a mention or link", () =>
    assertProperty(
      FastCheck.property(
        hostileText(),
        hostileText(),
        hostileText(),
        (words, note, prompt) => {
          const message = renderDescribed(
            {
              draft: { ...DRAFT, prompt: prompt.trim() || "p" },
              notes: [note],
              words,
            },
            { agent: "Avazal", channels: new Map() },
            LINKS
          );
          return (
            isStrictMessage(message) &&
            mrkdwnTexts(message).every((text) => !hasSlackControl(text))
          );
        }
      )
    ));
});

describe("renderClarify", () => {
  test("reproduces the clarify fixture: each choice describes again with the words and the choice", async () => {
    const message = renderClarify(
      {
        _tag: "Clarify",
        question: "Which channel should it watch?",
        choices: ["#support", "#bugs"],
      },
      "watch for bugs"
    );
    expect(message).toEqual(await fixture("dm-describe-clarify"));
    expect(
      buttons(message).map(({ value }) =>
        Option.getOrUndefined(decodeIntent(value ?? ""))
      )
    ).toEqual([
      {
        _tag: "Call",
        action: {
          tool: "triggers_describe",
          input: { text: "watch for bugs\n#support" },
        },
      },
      {
        _tag: "Call",
        action: {
          tool: "triggers_describe",
          input: { text: "watch for bugs\n#bugs" },
        },
      },
      undefined,
    ]);
  });

  test("a Clarify with no choices offers Cancel alone", () => {
    const message = renderClarify(
      { _tag: "Clarify", question: "What should it do?", choices: [] },
      "x"
    );
    expect(buttons(message).map(({ text }) => text.text)).toEqual(["Cancel"]);
  });

  test("a hostile question and choices never fire a mention or link", () =>
    assertProperty(
      FastCheck.property(
        hostileText(),
        FastCheck.array(hostileText(), { maxLength: 8 }),
        hostileText(),
        (question, choices, words) => {
          const message = renderClarify(
            { _tag: "Clarify", question, choices },
            words
          );
          return (
            isStrictMessage(message) &&
            mrkdwnTexts(message).every((text) => !hasSlackControl(text))
          );
        }
      )
    ));
});

describe("renderDescribeSaved", () => {
  test("reproduces the saved fixture with a link to the rule", async () => {
    expect(renderDescribeSaved(SAVED, NAMES, LINKS)).toEqual(
      await fixture("dm-describe-saved")
    );
  });

  test("a rule saved off says it stays off", () => {
    expect(
      JSON.stringify(
        renderDescribeSaved({ ...SAVED, enabled: false }, NAMES, LINKS)
      )
    ).toContain("Saved · it stays off until you turn it on in Triggers");
  });
});

describe("renderDescribeLimited", () => {
  test("DS-07 reproduces the limited fixture, rounding the wait up", async () => {
    expect(renderDescribeLimited(41.2)).toEqual(
      await fixture("dm-describe-limited")
    );
  });
});
