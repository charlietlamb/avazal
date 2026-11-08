import { SlackError } from "../http/params";
import {
  type FakeConversation,
  isPublic,
  type SlackMessageJson,
  type WorkspaceState,
} from "../workspace/workspace-state";

const DEFAULT_COUNT = 20;
const MAX_COUNT = 100;
const DAY_MILLIS = 86_400_000;
const UNSEARCHABLE: ReadonlySet<string> = new Set([
  "channel_join",
  "channel_leave",
  "group_join",
  "group_leave",
]);
const HIDDEN_FIELDS: ReadonlySet<string> = new Set([
  "thread_ts",
  "reply_count",
  "reply_users",
  "reply_users_count",
  "latest_reply",
  "edited",
  "reactions",
  "subtype",
  "bot_id",
  "pinned_to",
  "subscribed",
  "last_read",
  "is_locked",
]);

const WHITESPACE = /\s+/;
const MENTION = /^<([#@])([A-Z0-9]+)(\|[^>]*)?>$/;

interface ParsedQuery {
  afterDay: number | null;
  beforeDay: number | null;
  readonly excluded: Set<string>;
  from: string | null;
  readonly included: Set<string>;
  readonly includedDmWith: Set<string>;
  onDay: number | null;
  readonly terms: string[];
  threadsOnly: boolean;
}

const unwrap = (value: string, sigil: "#" | "@") => {
  const match = value.match(MENTION);
  return match?.[1] === sigil ? (match[2] ?? null) : null;
};

const dayOf = (value: string) => {
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(parsed) ? null : Math.floor(parsed / DAY_MILLIS);
};

type Modifier = (parsed: ParsedQuery, value: string, negated: boolean) => void;

const MODIFIERS: Readonly<Record<string, Modifier>> = {
  in: (parsed, value, negated) => {
    const channel = unwrap(value, "#");
    const person = unwrap(value, "@");
    if (channel !== null) {
      (negated ? parsed.excluded : parsed.included).add(channel);
    } else if (person !== null && !negated) {
      parsed.includedDmWith.add(person);
    }
  },
  from: (parsed, value) => {
    parsed.from = unwrap(value, "@");
  },
  before: (parsed, value) => {
    parsed.beforeDay = dayOf(value);
  },
  after: (parsed, value) => {
    parsed.afterDay = dayOf(value);
  },
  on: (parsed, value) => {
    parsed.onDay = dayOf(value);
  },
  is: (parsed, value) => {
    parsed.threadsOnly = parsed.threadsOnly || value === "thread";
  },
};

const parseQuery = (query: string): ParsedQuery => {
  const parsed: ParsedQuery = {
    included: new Set(),
    includedDmWith: new Set(),
    excluded: new Set(),
    terms: [],
    from: null,
    beforeDay: null,
    afterDay: null,
    onDay: null,
    threadsOnly: false,
  };
  for (const token of query.split(WHITESPACE)) {
    const separator = token.indexOf(":");
    if (token === "" || token === "*") {
      continue;
    }
    if (separator < 0) {
      parsed.terms.push(token.toLowerCase());
      continue;
    }
    const rawKey = token.slice(0, separator);
    const negated = rawKey.startsWith("-");
    MODIFIERS[negated ? rawKey.slice(1) : rawKey]?.(
      parsed,
      token.slice(separator + 1),
      negated
    );
  }
  return parsed;
};

const messageDay = (message: SlackMessageJson) =>
  Math.floor((Number(message.ts) * 1000) / DAY_MILLIS);

const inThread = (message: SlackMessageJson) =>
  message.thread_ts !== undefined ||
  (message.reply_count !== undefined && message.reply_count > 0);

const isDmWith = (
  conversation: FakeConversation,
  caller: string,
  people: ReadonlySet<string>
) =>
  conversation.kind === "im" &&
  [...people].some(
    (person) =>
      conversation.members.has(person) && conversation.members.has(caller)
  );

const conversationMatches = (
  conversation: FakeConversation,
  caller: string,
  parsed: ParsedQuery
) => {
  if (parsed.excluded.has(conversation.id)) {
    return false;
  }
  const scoped = parsed.included.size > 0 || parsed.includedDmWith.size > 0;
  return (
    !scoped ||
    parsed.included.has(conversation.id) ||
    isDmWith(conversation, caller, parsed.includedDmWith)
  );
};

const messageMatches = (message: SlackMessageJson, parsed: ParsedQuery) => {
  const day = messageDay(message);
  const text = message.text.toLowerCase();
  return (
    !UNSEARCHABLE.has(message.subtype ?? "") &&
    message.hidden !== true &&
    parsed.terms.every((term) => text.includes(term)) &&
    (parsed.from === null || message.user === parsed.from) &&
    (parsed.beforeDay === null || day < parsed.beforeDay) &&
    (parsed.afterDay === null || day > parsed.afterDay) &&
    (parsed.onDay === null || day === parsed.onDay) &&
    (!parsed.threadsOnly || inThread(message))
  );
};

const permalinkOf = (
  workspace: WorkspaceState,
  conversation: FakeConversation,
  message: SlackMessageJson
) => {
  const base = `https://${workspace.team.domain}.slack.com/archives/${conversation.id}/p${message.ts.replace(".", "")}`;
  return inThread(message)
    ? `${base}?thread_ts=${message.thread_ts ?? message.ts}&cid=${conversation.id}`
    : base;
};

const channelOf = (conversation: FakeConversation) => ({
  id: conversation.id,
  name: conversation.name ?? conversation.id,
  is_channel: conversation.kind === "public_channel",
  is_group: conversation.kind === "private_channel",
  is_im: conversation.kind === "im",
  is_mpim: conversation.kind === "mpim",
  is_private: conversation.kind !== "public_channel",
  is_shared: false,
  is_ext_shared: false,
  is_org_shared: false,
  is_archived: conversation.archived,
});

const visibleFields = (message: SlackMessageJson) =>
  Object.fromEntries(
    Object.entries(message).filter(([key]) => !HIDDEN_FIELDS.has(key))
  );

const countOf = (raw: string | undefined) => {
  const asked = Number(raw ?? DEFAULT_COUNT);
  return Number.isInteger(asked) && asked > 0 && asked <= MAX_COUNT
    ? asked
    : DEFAULT_COUNT;
};

export const searchMessages = (
  workspace: WorkspaceState,
  caller: string,
  query: string,
  options: { readonly count?: string; readonly page?: string }
) => {
  if (query.trim() === "") {
    throw new SlackError({ code: "no_query" });
  }
  const parsed = parseQuery(query);
  const count = countOf(options.count);
  const page = Math.max(1, Number(options.page ?? 1) || 1);
  const matches = [...workspace.conversations.values()]
    .filter(
      (conversation) =>
        (isPublic(conversation) || conversation.members.has(caller)) &&
        conversationMatches(conversation, caller, parsed)
    )
    .flatMap((conversation) =>
      [conversation.messages, ...conversation.replies.values()]
        .flat()
        .filter((message) => messageMatches(message, parsed))
        .map((message) => ({
          ...visibleFields(message),
          type: "message",
          ts: message.ts,
          text: message.text,
          team: workspace.team.id,
          channel: channelOf(conversation),
          permalink: permalinkOf(workspace, conversation, message),
          iid: `${conversation.id}-${message.ts}`,
          score: 0,
          no_reactions: (message.reactions ?? []).length === 0,
        }))
    )
    .filter(
      (match, index, all) =>
        all.findIndex(
          (other) => other.ts === match.ts && other.iid === match.iid
        ) === index
    )
    .toSorted((left, right) => right.ts.localeCompare(left.ts));
  const pages = Math.max(1, Math.ceil(matches.length / count));
  const start = (page - 1) * count;
  return {
    query,
    messages: {
      total: matches.length,
      matches: matches.slice(start, start + count),
      paging: { count, total: matches.length, page, pages },
      pagination: {
        total_count: matches.length,
        page,
        per_page: count,
        page_count: pages,
        first: start + 1,
        last: Math.min(matches.length, start + count),
      },
    },
  };
};
