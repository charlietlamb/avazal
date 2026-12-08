import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { AskId } from "../../src/schema/ids";
import { InboxItem, WaitingRow } from "../../src/schema/inbox";
import { InboxDetail } from "../../src/schema/inbox-get";
import { InboxQuery } from "../../src/schema/inbox-list";
import { InboxSeen } from "../../src/schema/inbox-mark";
import { WorkView } from "../../src/schema/work-get";

const decodes =
  <A, I>(schema: Schema.Schema<A, I>) =>
  (input: unknown) =>
    Either.isRight(Schema.decodeUnknownEither(schema)(input));

const ASK = `ask_${"a".repeat(26)}`;
const EVENT = {
  id: `evt_${"b".repeat(26)}`,
  seq: 7,
  organizationId: "org_avazal",
  sourceId: "src_slack",
  logicalId: "slack:T1:C1:1.0",
  type: "slack.message.posted",
  subject: "slack:T1:C1:1.0",
  title: "Can you check the Acme webhook retries?",
  occurredAt: "2026-12-06T09:00:00.000Z",
  receivedAt: "2026-12-06T09:00:01.000Z",
  timeSource: "occurred",
  refs: [],
};

const view = {
  ask: ASK,
  kind: "reply",
  stage: "needsYou",
  shownAs: "reply",
  title: "Can you check the Acme webhook retries?",
  asker: { actor: "slack:user:T1:U2", person: "per_maya" },
  lastAskedAt: "2026-12-06T09:00:00.000Z",
};

const item = {
  ...view,
  reason: "mention",
  cause: { _tag: "asked", event: EVENT },
  place: { source: "slack", name: "#support" },
  openUrl: "https://avazal.slack.com/archives/C1/p1",
  unread: true,
};

describe("inbox schema bounds", () => {
  test("accepts only hashed ask ids", () => {
    expect(decodes(AskId)(ASK)).toBe(true);
    expect(decodes(AskId)("ask_short")).toBe(false);
    expect(decodes(AskId)(`wrk_${"a".repeat(26)}`)).toBe(false);
  });

  test("accepts an item for each cause", () => {
    const causes = [
      { _tag: "asked", event: EVENT },
      { _tag: "resolved", event: EVENT, by: "teammate" },
      { _tag: "resolved", event: EVENT, by: "withdrawn" },
      { _tag: "finished", event: EVENT, news: "rollingOut" },
      { _tag: "reopened", event: EVENT },
      {
        _tag: "unlinked",
        from: { id: `wrk_${"c".repeat(26)}`, key: "ENG-409", title: "Export" },
      },
    ];
    for (const cause of causes) {
      expect(decodes(InboxItem)({ ...item, cause })).toBe(true);
    }
    expect(decodes(InboxItem)({ ...item, cause: { _tag: "snoozed" } })).toBe(
      false
    );
  });

  test("shows an item as decide, tell or reply exactly when it needs you", () => {
    const { shownAs: _, ...unshown } = item;
    expect(decodes(InboxItem)({ ...item, shownAs: "tell" })).toBe(true);
    expect(decodes(InboxItem)(unshown)).toBe(false);
    expect(decodes(InboxItem)({ ...unshown, stage: "waiting" })).toBe(true);
    expect(decodes(InboxItem)({ ...item, stage: "done" })).toBe(false);
  });

  test("rejects unknown stages and an empty title", () => {
    expect(decodes(InboxItem)({ ...item, stage: "hidden" })).toBe(false);
    expect(decodes(InboxItem)({ ...item, title: "" })).toBe(false);
  });

  test("defaults the page size and caps it", () => {
    expect(Schema.decodeUnknownSync(InboxQuery)({ group: "waiting" })).toEqual({
      group: "waiting",
      limit: 25,
    });
    expect(decodes(InboxQuery)({ group: "waiting", limit: 500 })).toBe(true);
    expect(decodes(InboxQuery)({ group: "waiting", limit: 501 })).toBe(false);
  });

  test("marks between 1 and 100 asks seen", () => {
    expect(decodes(InboxSeen)({ asks: [] })).toBe(false);
    expect(
      decodes(InboxSeen)({ asks: Array.from({ length: 100 }, () => ASK) })
    ).toBe(true);
    expect(
      decodes(InboxSeen)({ asks: Array.from({ length: 101 }, () => ASK) })
    ).toBe(false);
  });

  test("caps the thread at 100 events", () => {
    const detail = (count: number) => ({
      item,
      thread: Array.from({ length: count }, () => EVENT),
      files: [],
    });
    expect(decodes(InboxDetail)(detail(100))).toBe(true);
    expect(decodes(InboxDetail)(detail(101))).toBe(false);
  });

  test("caps a chain's Waiting rows at 100", () => {
    const row = { ...view, addressee: { actor: "slack:user:T1:U1" } };
    expect(decodes(WaitingRow)(row)).toBe(true);
    const waiting = WorkView.fields.waiting;
    expect(decodes(waiting)(Array.from({ length: 100 }, () => row))).toBe(true);
    expect(decodes(waiting)(Array.from({ length: 101 }, () => row))).toBe(
      false
    );
  });
});
