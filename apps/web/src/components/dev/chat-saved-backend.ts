import type { ScheduledMessage } from "@avazal/schema/chat-api";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import {
  type ActivityDone,
  type ChatDraft,
  type ChatPreferences,
  DEFAULT_CHAT_PREFERENCES,
  type DraftKey,
  type LaterItem,
  type LaterKey,
  type LaterState,
} from "@avazal/schema/chat-saved";
import { chatBoard } from "@avazal/testing/chat-boards";
import { messageKeyOf } from "@/chat/message-key";
import type { SavedBackend } from "@/chat/saved-backend";
import {
  conversationIdOf,
  fixtureMembers,
  fixtureMessage,
} from "@/components/dev/chat-fixture-board";
import { CHAT_FIXTURE_NOW } from "@/components/dev/chat-fixtures";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const board = chatBoard(CHAT_FIXTURE_NOW);
const members = fixtureMembers(board);

const at = (offsetMs: number) =>
  new Date(CHAT_FIXTURE_NOW.getTime() + offsetMs);

const atClock = (days: number, hour: number) => {
  const day = new Date(CHAT_FIXTURE_NOW);
  day.setDate(day.getDate() + days);
  day.setHours(hour, 0, 0, 0);
  return day;
};

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

const entryOf = (externalId: string) =>
  board.conversations.find((entry) => entry.fields.externalId === externalId);

const boardMessages = (
  externalId: string,
  pick: (message: ChatMessage) => boolean
) => {
  const entry = entryOf(externalId);
  return entry === undefined
    ? []
    : entry.messages
        .map((message) => fixtureMessage(entry, message))
        .filter(pick);
};

const byMember = (memberId: string) => (message: ChatMessage) =>
  message.author._tag === "Member" &&
  message.author.memberId === memberId &&
  message.kind === "message";

const firstBy = (externalId: string, memberId: string) =>
  boardMessages(externalId, byMember(memberId))[0] ?? null;

const withFile =
  board.conversations
    .flatMap((entry) =>
      entry.messages.map((message) => fixtureMessage(entry, message))
    )
    .find((message) => message.files.length > 0) ?? null;

const design = conversationIdOf("C0DESIGN");
const designThread =
  boardMessages(
    "C0DESIGN",
    (message) => (message.thread?.replyCount ?? 0) > 0
  )[0]?.id ?? null;
const customers = conversationIdOf("C0CUSTOMERS");
const sarah = conversationIdOf("D0SARAH");

export const FIXTURE_SCHEDULED: readonly ScheduledMessage[] = [
  {
    id: ExternalId.make("Q0CUSTOMERS"),
    conversationId: customers,
    threadRootId: null,
    sendAt: atClock(0, 17),
    content: text(
      "Reminder: usage-based pricing FAQ goes live Monday. Send questions to Tom before Friday."
    ),
  },
  {
    id: ExternalId.make("Q0SARAH"),
    conversationId: sarah,
    threadRootId: null,
    sendAt: atClock(5, 9),
    content: text(
      "Morning! Harbor's discount is approved at 15% for 12 months, contract going out today."
    ),
  },
];

const DRAFTS: readonly ChatDraft[] = [
  {
    conversationId: design,
    threadRootId: designThread,
    content: text(
      "Quick one on the pilot dashboard: can we add the credit balance next to the plan name so Northwind sees it at a glance?"
    ),
    updatedAt: at(-12 * MINUTE_MS),
  },
  {
    conversationId: sarah,
    threadRootId: null,
    content: text(
      "Can you review the Harbor contract before it goes out? Mainly the discount clause in section 4."
    ),
    updatedAt: at(-DAY_MS),
  },
];

const later = (
  message: ChatMessage | null,
  state: LaterState,
  remindAt: Date | null,
  savedMinutesAgo: number
): LaterItem[] =>
  message === null
    ? []
    : [
        {
          conversationId: message.conversationId,
          messageId: message.id,
          state,
          remindAt,
          savedAt: at(-savedMinutesAgo * MINUTE_MS),
          message,
        },
      ];

const LATER: readonly LaterItem[] = [
  ...later(firstBy("C0DESIGN", "U0MAYA"), "in_progress", atClock(0, 16), 30),
  ...later(firstBy("C0BILLING", "U0DANIEL"), "in_progress", atClock(1, 9), 60),
  ...later(
    firstBy("C0CUSTOMERS", "U0SARAH"),
    "in_progress",
    atClock(-1, 9),
    120
  ),
  ...later(withFile, "in_progress", null, 180),
  ...later(firstBy("C0ENG", "U0DANIEL"), "completed", null, 2 * 24 * 60),
  ...later(firstBy("C0GENERAL", "U0TOM"), "completed", null, 3 * 24 * 60),
];

const sentMessages = (me: string): readonly ChatMessage[] =>
  board.conversations
    .flatMap((entry) =>
      entry.messages.map((message) => fixtureMessage(entry, message))
    )
    .filter(byMember(me))
    .toSorted((left, right) => right.sentAt.getTime() - left.sentAt.getTime());

const sameDraft = (left: DraftKey, right: DraftKey) =>
  left.conversationId === right.conversationId &&
  left.threadRootId === right.threadRootId;

const sameLater = (left: LaterKey, right: LaterKey) =>
  left.conversationId === right.conversationId &&
  left.messageId === right.messageId;

export interface SavedFixture {
  readonly drafts: boolean;
  readonly later: boolean;
}

const messageOf = (key: LaterKey) =>
  board.conversations
    .flatMap((entry) =>
      entry.messages.map((message) => fixtureMessage(entry, message))
    )
    .find((message) => sameLater(key, messageKeyOf(message))) ?? null;

export const createFixtureSavedBackend = (
  fixture: SavedFixture
): SavedBackend => {
  let drafts: readonly ChatDraft[] = fixture.drafts ? DRAFTS : [];
  let items: readonly LaterItem[] = fixture.later ? LATER : [];
  let done: readonly ActivityDone[] = [];
  let preferences: ChatPreferences = {
    ...DEFAULT_CHAT_PREFERENCES,
    keywords: ["northwind", "refund", "outage"],
  };
  const counts = () => ({
    in_progress: items.filter((item) => item.state === "in_progress").length,
    archived: items.filter((item) => item.state === "archived").length,
    completed: items.filter((item) => item.state === "completed").length,
  });
  return {
    fetchDrafts: () => Promise.resolve({ drafts }),
    saveDraft: (body) => {
      const draft: ChatDraft = { ...body, updatedAt: new Date() };
      drafts = [draft, ...drafts.filter((entry) => !sameDraft(entry, body))];
      return Promise.resolve(draft);
    },
    deleteDraft: (key) => {
      drafts = drafts.filter((entry) => !sameDraft(entry, key));
      return Promise.resolve();
    },
    fetchLater: (_workspaceId, state) =>
      Promise.resolve({
        items: items.filter((item) => item.state === state),
        counts: counts(),
        members,
      }),
    saveLater: (body) => {
      const previous = items.find((item) => sameLater(item, body));
      const item: LaterItem = {
        conversationId: body.conversationId,
        messageId: body.messageId,
        state: body.state ?? previous?.state ?? "in_progress",
        remindAt:
          body.remindAt === undefined
            ? (previous?.remindAt ?? null)
            : body.remindAt,
        savedAt: previous?.savedAt ?? new Date(),
        message: previous?.message ?? messageOf(body),
      };
      items = [item, ...items.filter((entry) => !sameLater(entry, body))];
      return Promise.resolve(item);
    },
    deleteLater: (key) => {
      items = items.filter((item) => !sameLater(item, key));
      return Promise.resolve();
    },
    fetchActivityDone: () => Promise.resolve({ items: done }),
    markActivityDone: (key) => {
      const entry: ActivityDone = { ...key, doneAt: new Date() };
      done = [entry, ...done.filter((item) => !sameLater(item, key))];
      return Promise.resolve(entry);
    },
    undoActivityDone: (key) => {
      done = done.filter((item) => !sameLater(item, key));
      return Promise.resolve();
    },
    fetchPreferences: () => Promise.resolve(preferences),
    setPreferences: (patch) => {
      preferences = { ...preferences, ...patch };
      return Promise.resolve(preferences);
    },
    fetchSent: () =>
      Promise.resolve({ messages: sentMessages(board.me), members }),
  };
};
