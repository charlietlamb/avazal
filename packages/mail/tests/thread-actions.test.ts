import { describe, expect, test } from "bun:test";
import {
  ACTION_EFFECTS,
  withPendingActions,
} from "../src/domain/thread-actions";
import type { ProviderMessage } from "../src/ports/mail-provider";

const message = (id: string, minute: number, labels: readonly string[]) => ({
  id,
  internalDate: new Date(Date.UTC(2026, 9, 19, 12, minute)),
  labels,
});

const THREAD = [
  message("first", 1, ["INBOX", "UNREAD"]),
  message("sent", 2, ["SENT"]),
  message("latest", 3, ["INBOX", "UNREAD"]),
];

const READ_THREAD = THREAD.map((entry) => ({
  ...entry,
  labels: entry.labels.filter((label) => label !== "UNREAD"),
}));

const targets = (action: keyof typeof ACTION_EFFECTS, thread: typeof THREAD) =>
  ACTION_EFFECTS[action].targets(thread).map(({ id }) => id);

const header = (labelIds: readonly string[]): ProviderMessage => ({
  cc: "",
  folder: "inbox",
  from: "ada@example.com",
  headers: {},
  internalDate: new Date(0),
  labelIds,
  providerMessageId: "gmail-1",
  providerThreadId: "thread-1",
  snippet: "",
  starred: false,
  subject: "Plans",
  to: "me@example.com",
  unread: labelIds.includes("UNREAD"),
});

describe("thread action targets", () => {
  test("mark read takes every unread message, mark unread only the latest of a read thread", () => {
    expect([
      targets("markRead", THREAD),
      targets("markRead", READ_THREAD),
      targets("markUnread", THREAD),
      targets("markUnread", READ_THREAD),
      targets("archive", THREAD),
    ]).toEqual([["first", "latest"], [], [], ["latest"], ["first", "latest"]]);
  });
});

describe("withPendingActions", () => {
  test("keeps an unpushed local change over the stale provider labels", () => {
    const stale = header(["INBOX", "UNREAD", "STARRED"]);
    expect([
      withPendingActions(stale, ["markRead"]),
      withPendingActions(stale, ["markRead", "archive"]),
      withPendingActions(header(["INBOX"]), ["markUnread"]).labelIds,
      withPendingActions(stale, []),
    ]).toEqual([
      { ...stale, labelIds: ["INBOX", "STARRED"], unread: false },
      { ...stale, labelIds: ["STARRED"], unread: false, folder: "archive" },
      ["INBOX", "UNREAD"],
      stale,
    ]);
  });
});

describe("unarchive", () => {
  const archived = [
    message("first", 1, ["UNREAD"]),
    message("sent", 2, ["SENT"]),
    message("latest", 3, []),
  ];

  test("puts every received message back in the inbox and leaves sent mail and read state alone", () => {
    expect([
      targets("unarchive", archived),
      targets("unarchive", THREAD),
      withPendingActions(header(["UNREAD"]), ["unarchive"]).labelIds,
      withPendingActions(header([]), ["archive", "unarchive"]).folder,
    ]).toEqual([["first", "latest"], [], ["UNREAD", "INBOX"], "inbox"]);
  });

  test("never pulls trashed, spam or draft messages back into the inbox", () => {
    const mixed = [
      message("trashed", 1, ["TRASH"]),
      message("spam", 2, ["SPAM", "UNREAD"]),
      message("draft", 3, ["DRAFT"]),
      message("archived", 4, []),
    ];
    expect(targets("unarchive", mixed)).toEqual(["archived"]);
  });

  test("only adds INBOX and leaves every other label in place", () => {
    expect([
      ACTION_EFFECTS.unarchive.remove,
      ACTION_EFFECTS.unarchive.op,
      ACTION_EFFECTS.notSpam.op,
    ]).toEqual([[], "unarchive", "notSpam"]);
  });
});

describe("not spam", () => {
  const spam = [
    message("spam", 1, ["SPAM", "UNREAD"]),
    message("other", 2, ["SPAM"]),
  ];

  test("targets every spam message and moves it to the inbox", () => {
    expect(targets("notSpam", spam)).toEqual(["spam", "other"]);
    expect(
      withPendingActions({ ...header(["SPAM", "UNREAD"]), folder: "spam" }, [
        "notSpam",
      ])
    ).toMatchObject({ labelIds: ["UNREAD", "INBOX"], folder: "inbox" });
  });

  test("an echo of the provider's own change leaves the labels as they are", () => {
    const moved = header(["UNREAD", "INBOX"]);
    expect(withPendingActions(moved, ["notSpam"])).toMatchObject({
      labelIds: ["UNREAD", "INBOX"],
      folder: "inbox",
    });
  });
});
