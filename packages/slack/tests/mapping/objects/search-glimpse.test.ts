import { describe, expect, test } from "bun:test";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ExternalId } from "@avazal/schema/chat/ids";
import { recentQuery } from "../../../src/mapping/search";
import { olderThan, searchGlimpse } from "../../../src/mapping/search-glimpse";
import capture from "../../fixtures/search-messages-wildcard.json";

const x = (value: string) => ExternalId.make(value);

const glimpses = capture.messages.matches.flatMap(
  (raw) => searchGlimpse(raw) ?? []
);

const glimpsedMessage = (ts: string) =>
  glimpses
    .flatMap((glimpse) => glimpse.changes)
    .find(
      (change): change is Extract<ChatChange, { _tag: "MessageGlimpsed" }> =>
        change._tag === "MessageGlimpsed" && change.message.id === ts
    )?.message;

describe("recentQuery", () => {
  test("lists everything, scoped, excluded and before a day", () => {
    expect([
      recentQuery({
        within: [],
        excluding: [],
        before: null,
        count: 100,
        page: 1,
      }),
      recentQuery({
        within: [x("C0A"), x("D0B")],
        excluding: [x("C0C")],
        before: {
          at: new Date("2026-10-20T15:00:00Z"),
          messageId: x("1792508400.000100"),
        },
        count: 100,
        page: 1,
      }),
    ]).toEqual(["*", "* in:<#C0A> in:<#D0B> -in:<#C0C> before:2026-10-21"]);
  });
});

describe("searchGlimpse on a captured wildcard search", () => {
  test("every match becomes an insert-only glimpse with no reactions", () => {
    const tags = new Set(
      glimpses.flatMap((glimpse) => glimpse.changes.map((c) => c._tag))
    );
    expect([glimpses.length, [...tags].toSorted()]).toEqual([
      capture.messages.matches.length,
      ["FileUpserted", "MessageGlimpsed"],
    ]);
  });

  test("thread roots and replies come from the permalink", () => {
    expect([
      glimpsedMessage("1792905445.196073")?.thread,
      glimpsedMessage("1792905488.423074")?.thread?.rootId,
      glimpsedMessage("1792947870.660102")?.thread,
    ]).toEqual([
      {
        rootId: x("1792905445.196073"),
        replyCount: 0,
        replyMemberIds: [],
        latestReplyAt: null,
        broadcast: false,
        locked: false,
      },
      x("1792905445.196073"),
      null,
    ]);
  });

  test("files and the current edited text come through", () => {
    expect([
      glimpsedMessage("1792907347.643082")?.fileIds,
      glimpsedMessage("1792900229.574056")?.editedAt,
    ]).toEqual([[x("F0000000126")], null]);
  });

  test("a before cursor keeps only strictly older messages, by microsecond", () => {
    const at = new Date(1_792_905_488_423);
    const kept = glimpses.filter(
      olderThan({ at, messageId: x("1792905488.423074") })
    );
    expect([
      kept.some((glimpse) => glimpse.match.messageId === "1792905488.423074"),
      kept.every((glimpse) => glimpse.match.sentAt <= at),
      kept.length > 0 && kept.length < glimpses.length,
    ]).toEqual([false, true, true]);
  });
});
