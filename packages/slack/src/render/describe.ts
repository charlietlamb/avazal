import type { Clarify } from "@avazal/schema/ambient/triggers/describe";
import {
  type Trigger,
  TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Block, Button } from "@avazal/schema/slack/blocks";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { Schema } from "effect";
import { callValue } from "./intents";
import { type RuleNames, type RuleShape, ruleSentence } from "./rule-sentence";
import { clip, encodedClip, escapedClip, markup, plain } from "./text";

export interface DescribeLinks {
  readonly web: string;
}

export const DESCRIBE_BLOCK = "describe-actions";
export const DESCRIBE_CANCEL = "describe:cancel";
export const DESCRIBE_TEXT_MAX = 1000;

const WORKSPACE_MAX = 80;
const PROMPT_MAX = 600;
const NOTE_MAX = 300;
const VALUE_MAX = 2000;
const URL_MAX = 3000;
const NOTES_MAX = 8;

const encodeDraft = Schema.encodeSync(TriggerDraft);

const section = (blockId: string, text: string): Block => ({
  type: "section",
  block_id: blockId,
  text: markup(text, 3000),
});

const note = (blockId: string, lines: readonly string[]): Block => ({
  type: "context",
  block_id: blockId,
  elements: lines.map((line) => markup(line, 2000)),
});

const fitting = (value: string) =>
  value.length <= VALUE_MAX ? value : undefined;

const saveValue = (draft: TriggerDraft) =>
  fitting(
    callValue({
      tool: "triggers_create",
      input: { ...encodeDraft(draft) },
    })
  );

const editUrl = (words: string, { web }: DescribeLinks) => {
  const base = `${web}/settings/triggers`;
  const query = encodedClip(
    words.trim(),
    URL_MAX - base.length - "?describe=".length
  );
  return query === "" ? base : `${base}?describe=${query}`;
};

const editButton = (words: string, links: DescribeLinks): Button => ({
  type: "button",
  action_id: "link:edit",
  text: plain("Edit", 75),
  url: editUrl(words, links),
});

const cancelButton: Button = {
  type: "button",
  action_id: DESCRIBE_CANCEL,
  text: plain("Cancel", 75),
};

const ruleText = (draft: RuleShape, names: RuleNames) =>
  `*${ruleSentence(draft, names)}*\n${escapedClip(draft.prompt, PROMPT_MAX)}`;

export const renderDescribed = (
  described: {
    readonly draft: TriggerDraft;
    readonly notes: readonly string[];
    readonly words: string;
  },
  names: RuleNames,
  links: DescribeLinks
): BotMessage => {
  const value = saveValue(described.draft);
  const save: readonly Button[] =
    value === undefined
      ? []
      : [
          {
            type: "button",
            action_id: "Call:save",
            text: plain("Save", 75),
            value,
            style: "primary",
          },
        ];
  const edit = editButton(described.words, links);
  return {
    text: clip(ruleSentence(described.draft, names), 3000),
    blocks: [
      section("describe", ruleText(described.draft, names)),
      {
        type: "actions",
        block_id: DESCRIBE_BLOCK,
        elements: [
          ...save,
          value === undefined ? { ...edit, style: "primary" } : edit,
          cancelButton,
        ],
      },
      note("describe-note", [
        value === undefined
          ? "Too long to save from Slack · Edit opens it in Triggers to save"
          : "Nothing runs until you save · Edit opens it in Triggers",
        ...described.notes
          .filter((line) => line.trim() !== "")
          .slice(0, NOTES_MAX)
          .map((line) => escapedClip(line, NOTE_MAX)),
      ]),
    ],
  };
};

const choiceText = (words: string, choice: string) => {
  const room = DESCRIBE_TEXT_MAX - choice.length - 1;
  return room <= 0
    ? clip(choice, DESCRIBE_TEXT_MAX)
    : `${clip(words, room)}\n${choice}`;
};

const choiceButtons = (clarify: Clarify, words: string): readonly Button[] =>
  clarify.choices.flatMap((choice, index) => {
    const value = fitting(
      callValue({
        tool: "triggers_describe",
        input: { text: choiceText(words, choice) },
      })
    );
    return value === undefined
      ? []
      : [
          {
            type: "button",
            action_id: `Call:choice-${index}`,
            text: plain(choice, 75),
            value,
          },
        ];
  });

export const renderClarify = (clarify: Clarify, words: string): BotMessage => ({
  text: escapedClip(clarify.question, 3000),
  blocks: [
    section("describe", `*${escapedClip(clarify.question, 2900)}*`),
    {
      type: "actions",
      block_id: DESCRIBE_BLOCK,
      elements: [...choiceButtons(clarify, words), cancelButton],
    },
    note("describe-note", [
      clarify.choices.length === 0
        ? "Describe it again with more detail · nothing was saved"
        : "Pick one, or describe it again with more detail · nothing was saved",
    ]),
  ],
});

export const renderDescribeSaved = (
  trigger: Trigger,
  names: RuleNames,
  links: DescribeLinks
): BotMessage => ({
  text: escapedClip(`Saved ${trigger.name}`, 3000),
  blocks: [
    section("describe", ruleText(trigger, names)),
    {
      type: "actions",
      block_id: "describe-saved",
      elements: [
        {
          type: "button",
          action_id: "link:open",
          text: plain("Open in Triggers", 75),
          url: `${links.web}/settings/triggers?trigger=${encodeURIComponent(trigger.id)}`,
        },
      ],
    },
    note("describe-note", [
      trigger.enabled
        ? "Saved · it's on"
        : "Saved · it stays off until you turn it on in Triggers",
    ]),
  ],
});

export const renderDescribeRefused = (
  refused: {
    readonly draft: TriggerDraft;
    readonly reason: string;
    readonly words: string;
  },
  names: RuleNames,
  links: DescribeLinks
): BotMessage => ({
  text: escapedClip(`Not saved: ${refused.reason}`, 3000),
  blocks: [
    section("describe", ruleText(refused.draft, names)),
    {
      type: "actions",
      block_id: DESCRIBE_BLOCK,
      elements: [
        { ...editButton(refused.words, links), style: "primary" },
        cancelButton,
      ],
    },
    note("describe-note", [
      `Not saved · ${escapedClip(refused.reason, NOTE_MAX)}`,
    ]),
  ],
});

export const renderDescribeCancelled = (): BotMessage => ({
  text: "Cancelled. Nothing was saved.",
  blocks: [section("describe", "Cancelled. Nothing was saved.")],
});

export const renderDescribeLimited = (
  retryAfterSeconds: number
): BotMessage => {
  const line = `You've described a lot of rules in the last minute. Try again in ${Math.max(1, Math.ceil(retryAfterSeconds))} seconds.`;
  return {
    text: line,
    blocks: [
      section("describe", line),
      note("describe-note", ["Nothing was saved"]),
    ],
  };
};

export const renderDescribeOff = (workspaceName: string): BotMessage => {
  const line = `Triggers aren't on for ${escapedClip(workspaceName, WORKSPACE_MAX)} yet. We'll let you know when they are.`;
  return {
    text: line,
    blocks: [
      section("describe-off", line),
      note("describe-off-note", ["Nothing was saved"]),
    ],
  };
};
