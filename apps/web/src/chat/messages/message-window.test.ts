import { describe, expect, test } from "bun:test";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { Member } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import fc from "fast-check";
import {
  IDLE_WINDOW,
  trimmedIdle,
  withArrived,
  withLatest,
  withOlder,
} from "@/chat/messages/message-window";

const conversationId = ConversationId.make("chcv_load");
const workspaceId = ChatWorkspaceId.make("chws_one");
const START = Date.parse("2026-10-25T09:00:00Z");

const message = (
  index: number,
  sentAt = START + index * 1000
): ChatMessage => ({
  conversationId,
  id: ExternalId.make(`${1_800_000_000 + index}.000100`),
  sentAt: new Date(sentAt),
  author: { _tag: "Member", memberId: ExternalId.make("U0MAYA") },
  kind: "message",
  system: null,
  content: {
    blocks: [
      { _tag: "Section", inlines: [{ _tag: "Text", text: `m${index}` }] },
    ],
  },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, offset) => message(from + offset));

const member = (externalId: string, name: string): Member => ({
  workspaceId,
  externalId: ExternalId.make(externalId),
  orgExternalId: null,
  kind: "person",
  name,
  displayName: null,
  title: null,
  email: null,
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

const page = (
  messages: readonly ChatMessage[],
  hasOlder: boolean,
  members: MessagePage["members"] = []
): MessagePage => ({
  conversation: {
    id: conversationId,
    workspaceId,
    externalId: ExternalId.make("C0LOAD"),
    kind: "channel",
    name: "load-10k",
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
    latestMessageAt: null,
  },
  messages,
  members,
  readCursor: null,
  hasOlder,
  hasNewer: false,
  backfilling: false,
});

const texts = (window: MessagePage) =>
  window.messages.map((entry) =>
    entry.content.blocks.flatMap((block) =>
      block._tag === "Section"
        ? block.inlines.flatMap((inline) =>
            inline._tag === "Text" ? [inline.text] : []
          )
        : []
    )
  );

const span = (window: MessagePage) => {
  const all = texts(window).flat();
  return [all.length, all[0], all.at(-1), window.hasOlder];
};

describe("withOlder", () => {
  test("prepends an older page and takes its hasOlder", () => {
    const window = page(range(100, 149), true);
    const older = page(range(0, 99), false);
    expect(span(withOlder(window, message(100).id, older))).toEqual([
      150,
      "m0",
      "m149",
      false,
    ]);
  });

  test("drops rows the window already holds", () => {
    const window = page(range(100, 149), true);
    const overlapping = page(range(60, 120), true);
    expect(span(withOlder(window, message(100).id, overlapping))).toEqual([
      90,
      "m60",
      "m149",
      true,
    ]);
  });

  test("ignores a page fetched for a window that has since moved", () => {
    const window = page(range(100, 149), true);
    const stale = page(range(0, 49), true);
    expect(span(withOlder(window, message(80).id, stale))).toEqual([
      50,
      "m100",
      "m149",
      true,
    ]);
  });

  test("an empty older page while the provider still holds history keeps the edge open", () => {
    const window = page(range(0, 9), true);
    const pending: MessagePage = {
      ...page([], true),
      backfilling: true,
    };
    const merged = withOlder(window, message(0).id, pending);
    expect([...span(merged), merged.backfilling]).toEqual([
      10,
      "m0",
      "m9",
      true,
      true,
    ]);
  });

  test("merges members, the older page's copy winning", () => {
    const window = page(range(10, 19), true, [
      member("U0MAYA", "Maya"),
      member("U0ANA", "Ana"),
    ]);
    const older = page(range(0, 9), false, [member("U0MAYA", "Maya Ortiz")]);
    expect(
      withOlder(window, message(10).id, older).members.map(
        (entry) => entry.name
      )
    ).toEqual(["Ana", "Maya Ortiz"]);
  });
});

describe("withLatest", () => {
  test("keeps loaded history older than the refreshed newest page", () => {
    const window = page(range(0, 149), false);
    const latest = page(range(103, 152), true);
    expect(span(withLatest(window, latest))).toEqual([
      153,
      "m0",
      "m152",
      false,
    ]);
  });

  test("resets to the newest page when it no longer touches the window", () => {
    const window = page(range(0, 49), true);
    const latest = page(range(60, 109), true);
    expect(span(withLatest(window, latest))).toEqual([50, "m60", "m109", true]);
  });

  test("returns the newest page when nothing was cached", () => {
    expect(span(withLatest(undefined, page(range(0, 49), true)))).toEqual([
      50,
      "m0",
      "m49",
      true,
    ]);
  });

  test("orders same-second messages by id when splitting the window", () => {
    const tied = [message(1, START), message(2, START), message(3, START)];
    const latest = page([message(2, START), message(3, START)], true);
    expect(texts(withLatest(page(tied, true), latest)).flat()).toEqual([
      "m1",
      "m2",
      "m3",
    ]);
  });
});

describe("withArrived", () => {
  const arrived = (messages: readonly ChatMessage[]) => ({
    conversationId,
    messages,
    members: [member("U0BOB", "Bob")],
  });

  test("appends a new message at the live tail with its author", () => {
    const next = withArrived(page(range(0, 9), false), arrived([message(10)]));
    expect(span(next)).toEqual([11, "m0", "m10", false]);
    expect(next.members.map((entry) => entry.name)).toEqual(["Bob"]);
  });

  test("replaces an edited message in place", () => {
    const edited = { ...message(5), pinned: true };
    const next = withArrived(page(range(0, 9), false), arrived([edited]));
    expect(span(next)).toEqual([10, "m0", "m9", false]);
    expect(next.messages[5]?.pinned).toBe(true);
  });

  test("leaves a window that is not at the latest message or starts later", () => {
    const behind = { ...page(range(0, 9), false), hasNewer: true };
    expect(withArrived(behind, arrived([message(10)]))).toBe(behind);
    const later = page(range(20, 29), true);
    expect(withArrived(later, arrived([message(5)]))).toBe(later);
  });

  test("keeps one sorted, latest copy of each message however deliveries repeat or reorder", () => {
    const deliveries = fc.array(
      fc.array(fc.integer({ min: 0, max: 60 }), { minLength: 1, maxLength: 4 }),
      { maxLength: 12 }
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 1, max: 20 }),
        deliveries,
        (from, size, batches) => {
          const start = page(range(from, from + size - 1), true);
          const merged = batches.reduce(
            (window, indexes) =>
              withArrived(
                window,
                arrived(
                  indexes.map((index) => ({ ...message(index), pinned: true }))
                )
              ),
            start
          );
          const delivered = new Set(batches.flat());
          const expected = [
            ...new Set([
              ...range(from, from + size - 1).map((_, offset) => from + offset),
              ...[...delivered].filter((index) => index >= from),
            ]),
          ]
            .toSorted((left, right) => left - right)
            .map((index) => [message(index).id, delivered.has(index)]);
          expect(
            merged.messages.map((entry) => [entry.id, entry.pinned])
          ).toEqual(expected);
        }
      ),
      { seed: 20_261_129, numRuns: 300 }
    );
  });
});

describe("trimmedIdle", () => {
  test("cuts a long window nobody is reading back to its newest messages", () => {
    const grown = page(range(0, IDLE_WINDOW * 2), false);
    expect(span(trimmedIdle(grown))).toEqual([
      IDLE_WINDOW,
      `m${IDLE_WINDOW + 1}`,
      `m${IDLE_WINDOW * 2}`,
      true,
    ]);
  });

  test("leaves short windows and windows behind the latest alone", () => {
    const short = page(range(0, IDLE_WINDOW + 50), false);
    expect(trimmedIdle(short)).toBe(short);
    const behind = {
      ...page(range(0, IDLE_WINDOW * 2), false),
      hasNewer: true,
    };
    expect(trimmedIdle(behind)).toBe(behind);
  });
});
