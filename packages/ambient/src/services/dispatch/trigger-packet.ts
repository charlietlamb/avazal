import { titleFrom } from "@avazal/agents/services/run-title";
import {
  messageQuote,
  threadQuote,
} from "@avazal/schema/agents/runs/message-quote";
import {
  type AgentPick,
  MAX_PROMPT,
  type RunDraft,
} from "@avazal/schema/agents/runs/run";
import type {
  ScheduleWhen,
  Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Array as Arr } from "effect";

const READ_ONLY_NOTE =
  "This run was started by a trigger. Read only: open pull requests as drafts, draft replies instead of sending them, and ask before anything that reaches people.";

const EXCERPT_MAX = 280;

const nameIn = (page: ThreadPage) => (message: ChatMessage) => {
  const { author } = message;
  if (author._tag === "App") {
    return author.name;
  }
  if (author._tag !== "Member") {
    return "Someone";
  }
  const found = page.members.find(
    ({ externalId }) => externalId === author.memberId
  );
  return found?.displayName || found?.name || "Someone";
};

export interface SlotWindow {
  readonly since: Date;
  readonly until: Date;
}

const directDraft = (
  trigger: Trigger,
  agent: AgentPick,
  notes: readonly string[]
): RunDraft => ({
  ...agent,
  title: trigger.name,
  prompt: [trigger.prompt, READ_ONLY_NOTE, ...notes]
    .filter((part) => part !== "")
    .join("\n\n")
    .slice(0, MAX_PROMPT),
  source: { _tag: "Direct" },
  bound: false,
});

export const scheduleDraft = (
  trigger: Trigger,
  when: ScheduleWhen,
  agent: AgentPick,
  { since, until }: SlotWindow
): RunDraft =>
  directDraft(trigger, agent, [
    `This run covers ${since.toISOString()} to ${until.toISOString()}.`,
    Arr.isNonEmptyReadonlyArray(when.reads)
      ? `Read only these channels: ${when.reads.join(", ")}.`
      : "",
  ]);

export const tryDraft = (
  trigger: Trigger,
  agent: AgentPick,
  window: SlotWindow
): RunDraft =>
  trigger.when._tag === "Schedule"
    ? scheduleDraft(trigger, trigger.when, agent, window)
    : directDraft(trigger, agent, []);

export const triggerDraft = (
  trigger: Trigger,
  agent: AgentPick,
  page: ThreadPage,
  message: ChatMessage
): RunDraft => {
  const nameOf = nameIn(page);
  const live = [page.root, ...page.replies].filter(
    ({ deletedAt }) => deletedAt === null
  );
  const prompt = [trigger.prompt, READ_ONLY_NOTE, threadQuote(live, nameOf)]
    .filter((part) => part !== "")
    .join("\n\n");
  return {
    ...agent,
    title: titleFrom(messageQuote(message)) || trigger.name,
    prompt: prompt.slice(0, MAX_PROMPT),
    source: {
      _tag: "ChatThread",
      conversationId: message.conversationId,
      threadRootId: message.thread?.rootId ?? message.id,
      messageId: message.id,
      author: message.author,
      label: `${trigger.name} · ${nameOf(message)}'s thread`,
      excerpt: messageQuote(message).slice(0, EXCERPT_MAX),
    },
    bound: false,
  };
};
