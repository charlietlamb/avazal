import type { MessageRef } from "@avazal/schema/ambient/classification";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import type { Block } from "@avazal/schema/slack/blocks";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { escapedClip } from "@avazal/slack/render/text";
import { Option, Schema } from "effect";
import { draftRefOf } from "./draft-id";

export interface DraftDmFacts {
  readonly channel: string;
  readonly permalink: string | undefined;
}

export interface DraftDmText {
  readonly ask: MessageRef;
  readonly draftId: string;
  readonly facts: DraftDmFacts;
  readonly text: string;
}

const SECTION_LIMIT = 3000;
const CONTEXT_LIMIT = 2000;

const encodeIntent = Schema.encodeSync(Schema.parseJson(AssistantIntent));

const PULL_KEY = /^pr:(.+)#(\d+)$/;

const headline = (draftId: string) =>
  Option.match(
    Option.flatMap(draftRefOf(draftId), ({ shipment }) =>
      Option.fromNullable(PULL_KEY.exec(shipment))
    ),
    {
      onNone: () => "The linked Linear issue is done, so this ask is fixed.",
      onSome: ([, repo, number]) =>
        `<https://github.com/${repo}/pull/${number}|PR #${number}> merged, so this ask is fixed.`,
    }
  );

const section = (blockId: string, text: string): Block => ({
  type: "section",
  block_id: blockId,
  text: { type: "mrkdwn", text },
});

const note = (text: string): Block => ({
  type: "context",
  block_id: "draft-note",
  elements: [{ type: "mrkdwn", text }],
});

const wrapped = (limit: number, wrap: (text: string) => string, text: string) =>
  wrap(escapedClip(text, limit - wrap("").length));

const quoted = (draft: DraftDmText) => [
  section("draft", `${headline(draft.draftId)} Here's a reply for the thread:`),
  section(
    "draft-quote",
    wrapped(SECTION_LIMIT, (text) => `“${text}”`, draft.text)
  ),
];

const actions = ({ ask, draftId }: DraftDmText): Block => ({
  type: "actions",
  block_id: "draft-actions",
  elements: [
    {
      type: "button",
      action_id: "Call:send",
      text: { type: "plain_text", text: "Send", emoji: true },
      value: encodeIntent({
        _tag: "Call",
        action: { tool: "asks_reply", input: { draft: draftId } },
      }),
      style: "primary",
    },
    {
      type: "button",
      action_id: "OpenModal:edit",
      text: { type: "plain_text", text: "Edit", emoji: true },
      value: encodeIntent({
        _tag: "OpenModal",
        kind: "edit_draft",
        ref: ask,
        draftId,
      }),
    },
  ],
});

export const draftReadyDm = (draft: DraftDmText): BotMessage => ({
  text: headline(draft.draftId),
  blocks: [
    ...quoted(draft),
    actions(draft),
    note(`Posts as you in the thread in <#${draft.facts.channel}>`),
  ],
});

export const draftExistsDm = (
  facts: DraftDmFacts,
  draftId: string
): BotMessage => ({
  text: headline(draftId),
  blocks: [
    section("draft", headline(draftId)),
    section(
      "draft-exists",
      `You have a draft in that thread already, so I left it alone.${
        facts.permalink === undefined
          ? ""
          : ` <${facts.permalink}|Open the thread>`
      }`
    ),
  ],
});

export const draftSentDm = (draft: DraftDmText, at: Date): BotMessage => {
  const unix = Math.floor(at.getTime() / 1000);
  return {
    text: `Sent in <#${draft.facts.channel}>`,
    blocks: [
      ...quoted(draft),
      note(
        `:white_check_mark: Sent in <#${draft.facts.channel}> at <!date^${unix}^{time}|${at.toISOString()}>`
      ),
    ],
  };
};

export const draftFailedDm = (
  draft: DraftDmText,
  reason: string
): BotMessage => ({
  text: "Couldn't send your reply",
  blocks: [
    ...quoted(draft),
    actions(draft),
    note(
      wrapped(
        CONTEXT_LIMIT,
        (text) => `:warning: Couldn't send: ${text} Your draft is still there.`,
        reason
      )
    ),
  ],
});
