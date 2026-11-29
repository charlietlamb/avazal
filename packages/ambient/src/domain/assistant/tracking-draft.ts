import { titleFrom } from "@avazal/agents/services/run-control";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import {
  messageQuote,
  threadQuote,
} from "@avazal/schema/agents/runs/message-quote";
import {
  type AgentPick,
  MAX_PROMPT,
  type RunDraft,
} from "@avazal/schema/agents/runs/run";
import { AskBlockRef, AssistantIntent } from "@avazal/schema/assistant/intent";
import { PULL_REQUEST_URL } from "@avazal/schema/assistant/tracking";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { Option, Schema } from "effect";

export const pullRequestOf = (url: string) =>
  Option.flatMap(
    Option.fromNullable(PULL_REQUEST_URL.exec(url)),
    ([, repo, number]) =>
      repo === undefined || number === undefined
        ? Option.none()
        : Option.some({ url, repo, number: Number(number) })
  );

const authorName = (page: ThreadPage, message: ChatMessage) => {
  const { author } = message;
  if (author._tag === "App") {
    return author.name;
  }
  const found =
    author._tag === "Member"
      ? page.members.find(({ externalId }) => externalId === author.memberId)
      : undefined;
  return found?.displayName || found?.name || "Someone";
};

export const askDraft = (
  agent: AgentPick,
  page: ThreadPage,
  message: ChatMessage
): RunDraft => ({
  ...agent,
  title: titleFrom(messageQuote(message)) || "Slack ask",
  prompt: threadQuote([page.root, ...page.replies], (each) =>
    authorName(page, each)
  ).slice(0, MAX_PROMPT),
  source: {
    _tag: "ChatThread",
    conversationId: message.conversationId,
    threadRootId: message.thread?.rootId ?? message.id,
    messageId: message.id,
    author: message.author,
    label: `${authorName(page, message)}'s ask`,
  },
  bound: false,
});

const encodeIntent = Schema.encodeSync(Schema.parseJson(AssistantIntent));
const encodeBlockId = Schema.encodeSync(AskBlockRef);

const PICKER_TEXT =
  "Which agent should start work when you react to a message?";

export const refusalMessage = (reason: string): BotMessage => {
  const text = `Couldn't do that: ${reason}`;
  return {
    text,
    blocks: [{ type: "section", text: { type: "mrkdwn", text } }],
  };
};

export const pickerMessage = (
  ref: AskBlockRef,
  keys: readonly CredentialView[]
): BotMessage => ({
  text: PICKER_TEXT,
  blocks: [
    {
      type: "section",
      block_id: "pick-agent",
      text: {
        type: "mrkdwn",
        text: `${PICKER_TEXT} I'll use it from now on, starting with this ask.`,
      },
    },
    {
      type: "actions",
      block_id: encodeBlockId(ref),
      elements: keys.slice(0, 5).map((key) => ({
        type: "button",
        action_id: `Call:agent-${key.id}`,
        text: { type: "plain_text", text: key.label, emoji: true },
        value: encodeIntent({
          _tag: "Call",
          action: {
            tool: "tracking_start",
            input: { agent: { credentialId: key.id, targetId: null } },
          },
        }),
      })),
    },
    {
      type: "context",
      block_id: "pick-agent-note",
      elements: [{ type: "mrkdwn", text: "Change it any time in Home" }],
    },
  ],
});
