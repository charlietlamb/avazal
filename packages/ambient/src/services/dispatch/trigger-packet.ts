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
import type { MatchedItem } from "@avazal/schema/ambient/triggers/item-list";
import {
  hasSource,
  type ItemRoute,
  type ReportRoute,
  type Trigger,
  updatesItem,
} from "@avazal/schema/ambient/triggers/trigger";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { moveWords } from "@avazal/schema/tasks/task-stance";
import { Array as Arr, Option } from "effect";
import { scheduleReads } from "../../domain/triggers/routes";

const READ_ONLY_NOTE =
  "This run was started by a trigger, so nobody is watching it live. Do what the instructions above ask without asking first. Any other write, such as merging, pushing to a shared branch, changing a ticket or messaging someone the instructions don't name, needs you to be certain it is what they ask for; if you aren't, leave it and say why in your reply. Open pull requests as drafts.";

const deliveryOf = (route: ReportRoute) => {
  switch (route._tag) {
    case "Me":
      return "sent to the trigger's owner as a direct message";
    case "Channel":
      return route.mode === "post"
        ? "posted in the channel the trigger names"
        : "drafted in the channel the trigger names for the owner to send";
    case "Thread":
      return route.mode === "post"
        ? "posted as a reply in the thread"
        : "drafted as a reply in the thread for the owner to send";
    case "List":
      return updatesItem(route) ? null : "added as a row in the trigger's list";
    default:
      return null;
  }
};

const deliveryNote = ({ routes }: Trigger) => {
  const places = Arr.filterMap(routes, (route) =>
    Option.fromNullable(deliveryOf(route))
  );
  return Arr.isNonEmptyReadonlyArray(places)
    ? `Avazal delivers your final reply for you: it is ${places.join(", and ")}. Write that reply as the finished message itself, not a draft, and don't ask whether to send it.`
    : "";
};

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

export const directDraft = (
  trigger: Trigger,
  agent: AgentPick,
  notes: readonly string[]
): RunDraft => ({
  ...agent,
  title: trigger.name,
  prompt: [trigger.prompt, READ_ONLY_NOTE, deliveryNote(trigger), ...notes]
    .filter((part) => part !== "")
    .join("\n\n")
    .slice(0, MAX_PROMPT),
  source: { _tag: "Direct" },
  bound: false,
});

export const scheduleDraft = (
  trigger: Trigger,
  agent: AgentPick,
  { since, until }: SlotWindow
): RunDraft => {
  const reads = scheduleReads(trigger);
  return directDraft(trigger, agent, [
    `This run covers ${since.toISOString()} to ${until.toISOString()}.`,
    Arr.isNonEmptyReadonlyArray(reads)
      ? `Read only these channels: ${reads.join(", ")}.`
      : "No channels were named, so there is nothing to read.",
  ]);
};

export const tryDraft = (
  trigger: Trigger,
  agent: AgentPick,
  window: SlotWindow
): RunDraft =>
  hasSource(trigger.when, "Schedule")
    ? scheduleDraft(trigger, agent, window)
    : directDraft(trigger, agent, []);

const ASK_NOTE =
  "The message could mean more than one of these tasks and it isn't clear which, so don't pick: for each task marked ask first, call runs_ask with the question 'Did this message mean \"<task title>\"?', the task's title as detail and the tasks_update call as action, and only update the tasks the owner approves.";

const itemLine = (
  route: ItemRoute,
  message: ChatMessage,
  { id, title, move, ask }: MatchedItem
) =>
  [
    `The task "${title}" (${id})${ask === true ? ", ask first" : ""}: the message says ${moveWords(move)}. Read it with tasks_get, and its list with lists_get to see the status options. Call tasks_update with id ${id}: set status to the list's option that fits, or done when the list has only a done checkbox. A status that says otherwise is refused.`,
    route.comment === true
      ? `Then call comments_create with target ${id} to say what changed, linking the message: ${objectUrl(message.conversationId, message.id)}`
      : "",
  ]
    .filter((part) => part !== "")
    .join(" ");

const itemNote = (
  trigger: Trigger,
  message: ChatMessage,
  items: readonly MatchedItem[]
) => {
  const route = trigger.routes.find(updatesItem);
  return route === undefined || items.length === 0
    ? ""
    : [
        ...items.map((item) => itemLine(route, message, item)),
        ...(items.some(({ ask }) => ask === true) ? [ASK_NOTE] : []),
        "Change nothing else, and no other task. If the message doesn't change a task's status after all, leave it as it is.",
      ].join("\n");
};

export const followUpText = (page: ThreadPage, message: ChatMessage) =>
  `${nameIn(page)(message)} replied in the thread:\n\n${messageQuote(message)}`.slice(
    0,
    MAX_PROMPT
  );

export const triggerDraft = (
  trigger: Trigger,
  agent: AgentPick,
  page: ThreadPage,
  message: ChatMessage,
  items: readonly MatchedItem[] = []
): RunDraft => {
  const nameOf = nameIn(page);
  const live = [page.root, ...page.replies].filter(
    ({ deletedAt }) => deletedAt === null
  );
  const prompt = [
    trigger.prompt,
    READ_ONLY_NOTE,
    deliveryNote(trigger),
    itemNote(trigger, message, items),
    threadQuote(live, nameOf),
  ]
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
