import { describe, expect, test } from "bun:test";
import type { ChatChange } from "@avazal/chat/changes";
import { ExternalId } from "@avazal/schema/chat-ids";
import capture from "../../../infra/slack/fixtures/search-messages-wildcard.json";
import {
  olderThan,
  recentQuery,
  searchGlimpse,
} from "../src/mapping/search-glimpse";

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
        before: new Date("2026-10-20T15:00:00Z"),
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
      glimpsedMessage("1792905445.196839")?.thread,
      glimpsedMessage("1792905488.423259")?.thread?.rootId,
      glimpsedMessage("1792947870.660119")?.thread,
    ]).toEqual([
      {
        rootId: x("1792905445.196839"),
        replyCount: 0,
        replyMemberIds: [],
        latestReplyAt: null,
        broadcast: false,
        locked: false,
      },
      x("1792905445.196839"),
      null,
    ]);
  });

  test("files and the current edited text come through", () => {
    expect([
      glimpsedMessage("1792907347.643119")?.fileIds,
      glimpsedMessage("1792900229.574919")?.editedAt,
    ]).toEqual([[x("F0CBRUMHULB")], null]);
  });

  test("a before bound keeps only matches at or before it", () => {
    const before = new Date(1_792_905_500_000);
    const kept = glimpses.filter(olderThan(before));
    expect(
      kept.every((glimpse) => glimpse.match.sentAt <= before) &&
        kept.length > 0 &&
        kept.length < glimpses.length
    ).toBe(true);
  });
});
