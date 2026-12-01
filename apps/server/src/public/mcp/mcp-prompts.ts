import type { AgentScope } from "@avazal/schema/agents/agent-scopes";

interface PromptArgument {
  readonly description: string;
  readonly name: string;
  readonly required: boolean;
}

export interface McpPrompt {
  readonly arguments: readonly PromptArgument[];
  readonly description: string;
  readonly name: string;
  readonly scope: AgentScope;
  readonly text: (args: Readonly<Record<string, string | undefined>>) => string;
  readonly title: string;
}

export const MCP_PROMPTS: readonly McpPrompt[] = [
  {
    name: "triage_inbox",
    title: "Triage my inbox",
    description:
      "Walk the inbox and suggest what to reply to, archive or ignore.",
    scope: "messages:read",
    arguments: [
      {
        name: "tab",
        description: "Inbox tab to triage, needs_reply by default.",
        required: false,
      },
    ],
    text: ({ tab }) =>
      [
        `Call conversations_list with source "gmail" and tab "${tab ?? "needs_reply"}" and follow nextCursor until it is null or you have 50 threads.`,
        "Read the threads that need a decision with conversations_get.",
        "Group them into reply now, can wait and archive, with one line on why for each.",
        "Do not archive, draft or send anything until I confirm.",
      ].join("\n"),
  },
  {
    name: "draft_reply",
    title: "Draft a reply",
    description: "Read a mail thread and prepare a reply for review.",
    scope: "messages:write",
    arguments: [
      { name: "threadId", description: "The mthr_ thread id.", required: true },
      {
        name: "intent",
        description: "What the reply should say, in a few words.",
        required: false,
      },
    ],
    text: ({ threadId, intent }) =>
      [
        `Read thread ${threadId ?? ""} with conversations_get.`,
        intent === undefined
          ? "Call messages_create with conversation set to the thread and draft true, and no text, to get Avazal's suggested reply."
          : `Save a draft reply that says: ${intent}, with messages_create and draft true.`,
        "Show me the draft. Only send it with messages_send once I approve it.",
      ].join("\n"),
  },
  {
    name: "catch_up_chat",
    title: "Catch up on chat",
    description:
      "Summarise unread chat conversations and what needs an answer.",
    scope: "messages:read",
    arguments: [],
    text: () =>
      [
        "Call conversations_list and pick the conversations with unread messages.",
        "For each, read the latest page with messages_list.",
        "Summarise each in two lines and list the questions that are waiting on me.",
      ].join("\n"),
  },
  {
    name: "read_link",
    title: "Read a link",
    description:
      "Open a pasted Slack message, thread, List, canvas or Avazal link and summarise it.",
    scope: "search:read",
    arguments: [
      { name: "url", description: "The link to read.", required: true },
    ],
    text: ({ url }) =>
      [
        `Call search_resolve with urls ${JSON.stringify([url ?? ""])}.`,
        "Read the object it returns with the get tool its description names, such as messages_get, tasks_get or documents_get.",
        "Summarise what it says and anything waiting on me. If the object is null, tell me Avazal can't see that link.",
      ].join("\n"),
  },
  {
    name: "prepare_meeting",
    title: "Prepare for a meeting",
    description:
      "Gather context on an event's attendees from mail, chat and documents.",
    scope: "events:read",
    arguments: [
      {
        name: "eventId",
        description: "The calendar event id.",
        required: true,
      },
    ],
    text: ({ eventId }) =>
      [
        `Read event ${eventId ?? ""} with events_get.`,
        "For each attendee, look up recent mail, chat and documents with search_query.",
        "Write a short brief: who is coming, open threads with them and what to decide.",
      ].join("\n"),
  },
];
