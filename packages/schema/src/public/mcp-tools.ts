export interface ToolAction {
  readonly as?: string;
  readonly description: string;
  readonly omit?: readonly string[];
  readonly operation: string;
  readonly rename?: Readonly<Record<string, string>>;
}

export interface McpTool {
  readonly actions: Readonly<Record<string, ToolAction>>;
  readonly default?: string;
  readonly description: string;
  readonly key: "action" | "type";
  readonly name: string;
  readonly title: string;
}

const RICH = ["content"];

/* Deep unions an agent rarely builds by hand, described in one line instead of in full. The API still validates the whole shape. */
export const SUMMARISED_DEFINITIONS: Readonly<Record<string, object>> = {
  PublicId: {
    type: "string",
    description:
      "An id from another result, such as chcv_… (conversation), chcv_…@<ts> (message), chcv_…/<file>/<item> (list item), mthr_ (email thread), doc_, cevt_ or ENG-123 (Linear issue).",
  },
  RichText: {
    type: "object",
    description:
      'Formatted text: {"blocks":[{"_tag":"Section","inlines":[{"_tag":"Text","text":"…"}]}]}.',
  },
  AvazalTriggerAgent: {
    type: "object",
    properties: { _tag: { const: "Avazal" } },
    required: ["_tag"],
  },
  PromptRefs: {
    type: "array",
    description: "UI only.",
  },
  ObjectRef: {
    type: "object",
    description:
      'What the ask is linked to, by _tag: {"_tag":"Avazal","id":"…"} for an Avazal id, {"_tag":"LinearIssue","workspace","identifier"}, or MailThread, CalendarEvent, ChatRef, ChatList, ChatMember, RemoteFile.',
  },
};

const act = (
  operation: string,
  description: string,
  options: Omit<ToolAction, "operation" | "description"> = {}
): ToolAction => ({ operation, description, ...options });

export const MCP_TOOLS: readonly McpTool[] = [
  {
    name: "whoami",
    title: "Who am I",
    key: "type",
    default: "me",
    description:
      "You, the accounts connected to Avazal, and your Avazal settings.",
    actions: {
      me: act("me_get", "your profile, key scopes and agent identity"),
      accounts: act(
        "accounts_list",
        "Slack workspaces, mailboxes with send-as addresses, calendars, Linear and GitHub"
      ),
      settings: act(
        "settings_get",
        "drafting, availability, calendars and assistant settings"
      ),
    },
  },
  {
    name: "search",
    title: "Search",
    key: "type",
    default: "everything",
    description:
      "Find anything in Avazal. Without type it searches every kind by keyword; with a type it lists that kind with its own filters. Results are paged: pass nextCursor back as cursor.",
    actions: {
      everything: act("search_query", "keyword search across every kind", {
        rename: { query: "q" },
      }),
      message: act(
        "messages_list",
        "chat messages and emails, including drafts, scheduled, saved, pinned, threads you follow and activity"
      ),
      conversation: act(
        "conversations_list",
        "channels, DMs and email threads"
      ),
      task: act("tasks_list", "tasks in Slack Lists and Linear"),
      list: act("lists_list", "Slack Lists and Linear teams and views"),
      document: act("documents_list", "documents, folders and canvases"),
      event: act("events_list", "calendar events and huddles"),
      file: act("files_list", "files shared in chat"),
      person: act(
        "people_list",
        "contacts, workspace members, user groups and a conversation's members"
      ),
      emoji: act("emoji_list", "custom emoji in a Slack workspace"),
      trigger: act("triggers_list", "your automations"),
    },
  },
  {
    name: "read",
    title: "Read",
    key: "type",
    description:
      "Open one object by id, or turn pasted links into objects with type link.",
    actions: {
      conversation: act(
        "conversations_get",
        "a channel, DM or email thread with its newest messages"
      ),
      message: act("messages_get", "one message or email"),
      task: act("tasks_get", "a task"),
      list: act("lists_get", "a list with its fields, statuses and members"),
      document: act("documents_get", "a document or canvas"),
      event: act("events_get", "a calendar event or a meeting reply draft"),
      file: act("files_get", "a file or email attachment"),
      person: act("people_get", "a person or contact"),
      trigger: act("triggers_get", "an automation"),
      link: act("search_resolve", "what pasted links point to"),
      comments: act("comments_list", "comments on a task or document", {
        rename: { id: "target" },
      }),
      links: act("links_list", "links and bookmarks on an object", {
        rename: { id: "from" },
      }),
      share: act("shares_get", "whether an object has a public link", {
        rename: { id: "target" },
      }),
      revisions: act("documents_revisions", "a document's revisions"),
    },
  },
  {
    name: "inbox",
    title: "Inbox",
    key: "type",
    default: "owed",
    description:
      "What needs you: asks you owe an answer, or prompts people sent this agent.",
    actions: {
      owed: act("asks_list", "asks addressed to you that nobody answered"),
      prompts: act(
        "inbox_next",
        "waits for chat messages that mention this agent"
      ),
    },
  },
  {
    name: "send",
    title: "Send",
    key: "action",
    default: "send",
    description:
      "Send or draft a chat message or email: post, reply in a thread, forward or schedule. draft true only saves a draft.",
    actions: {
      send: act("messages_create", "post, reply, forward, draft or schedule", {
        omit: RICH,
      }),
      send_draft: act("messages_send", "send a saved draft"),
    },
  },
  {
    name: "message",
    title: "Change a message",
    key: "action",
    description:
      "Change a message or email you can see: edit it, react, mark read, pin, save for later, clear activity, reschedule or delete it.",
    actions: {
      update: act(
        "messages_update",
        "edit, mark read, pin, save, mark done or reschedule",
        { omit: RICH }
      ),
      react: act("reactions_create", "add an emoji reaction", {
        rename: { id: "target" },
      }),
      unreact: act("reactions_delete", "remove your reaction", {
        rename: { id: "target" },
      }),
      delete: act(
        "messages_delete",
        "delete a message, draft or scheduled send"
      ),
    },
  },
  {
    name: "conversation",
    title: "Change a conversation",
    key: "action",
    description:
      "Open a DM or create a channel; rename, set the topic or purpose, join, leave, archive, mark read or change members.",
    actions: {
      create: act("conversations_create", "a channel, or a DM with members"),
      update: act("conversations_update", "change a conversation"),
    },
  },
  {
    name: "task",
    title: "Change a task",
    key: "action",
    description:
      "Create, update, complete, assign or delete a task in a Slack List or Linear, link a branch or pull request to it, or create a list.",
    actions: {
      create: act("tasks_create", "a task in a list"),
      update: act("tasks_update", "change fields, done, assignees or work"),
      delete: act("tasks_delete", "delete a task"),
      create_list: act("lists_create", "a Slack List in a conversation"),
    },
  },
  {
    name: "document",
    title: "Change a document",
    key: "action",
    description:
      "Create, edit, move, restore, delete or publish a document or Slack canvas.",
    actions: {
      create: act("documents_create", "a document, folder or canvas"),
      update: act("documents_update", "edit, rename, move or restore"),
      delete: act("documents_delete", "delete a document"),
      publish: act("documents_publish", "publish a canvas draft to Slack"),
    },
  },
  {
    name: "comment",
    title: "Comment",
    key: "action",
    default: "create",
    description:
      "Comment on a task or document, or reply in a canvas comment thread.",
    actions: {
      create: act("comments_create", "add a comment", { omit: RICH }),
    },
  },
  {
    name: "link",
    title: "Link",
    key: "action",
    description:
      "Link two objects, bookmark a URL in a conversation, or turn an object's public link on or off.",
    actions: {
      create: act("links_create", "link or bookmark"),
      update: act("links_update", "change a bookmark"),
      delete: act("links_delete", "remove a link or bookmark"),
      share: act("shares_update", "turn the public link on or off"),
    },
  },
  {
    name: "upload",
    title: "Upload",
    key: "action",
    default: "create",
    description:
      "Upload a file to attach to an email (returns an att_ id for send), or remove an upload.",
    actions: {
      create: act("files_create", "upload a file"),
      delete: act("files_delete", "remove an upload"),
    },
  },
  {
    name: "schedule",
    title: "Schedule",
    key: "action",
    description:
      "Find free times, book a meeting from a reply draft, or change an event and RSVP.",
    actions: {
      find_time: act("events_find_time", "free times for attendees"),
      create: act("events_create", "book a meeting"),
      update: act("events_update", "RSVP to an event"),
    },
  },
  {
    name: "settings",
    title: "Settings",
    key: "action",
    description:
      "Set your status, presence, do-not-disturb or profile, change Avazal settings, or pin, hide or rename a contact.",
    actions: {
      me: act("me_update", "status, presence, do-not-disturb or profile"),
      preferences: act(
        "settings_update",
        "drafting, availability, calendars or assistant"
      ),
      contact: act("people_update", "pin, hide or rename a contact"),
    },
  },
  {
    name: "follow_up",
    title: "Follow up",
    key: "action",
    description:
      "Handle what you owe: send the drafted reply to an ask, claim, snooze or mark it, or set a reminder or notice on a message.",
    actions: {
      reply: act("asks_reply", "send the reply Avazal drafted"),
      update: act("asks_update", "claim, snooze, mark or link an ask"),
      remind: act("notifications_create", "remind or notify about a message"),
    },
  },
  {
    name: "automation",
    title: "Automation",
    key: "action",
    description:
      "Describe a trigger in words, create, change, pause, delete or run one, or start an agent on an ask.",
    actions: {
      describe: act("triggers_describe", "turn words into a trigger draft", {
        omit: ["current", "refs", "scope"],
      }),
      create: act("triggers_create", "create a trigger from a draft", {
        as: "draft",
      }),
      update: act("triggers_update", "change, pause or resume a trigger"),
      delete: act("triggers_delete", "delete a trigger"),
      run: act("triggers_run", "run a trigger now"),
      start_run: act("runs_create", "start an agent on an ask"),
    },
  },
  {
    name: "run",
    title: "Run",
    key: "action",
    description:
      "For an agent in a run Avazal handed it: report progress or finish, ask its person a question or approval, or save what it made as a document.",
    actions: {
      report: act("runs_update", "report progress or finish"),
      ask: act("runs_ask", "ask the person, or get approval for an action"),
      save: act("documents_save", "save a page, screenshots, report or file"),
    },
  },
];
