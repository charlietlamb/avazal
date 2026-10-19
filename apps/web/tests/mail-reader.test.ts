import { expect, test } from "bun:test";
import type { ThreadDetail, ThreadMessage } from "@avazal/schema/mail-ai";
import { messageLayout } from "../src/mail/message-layout";
import { participantsSummary } from "../src/mail/people";
import { readerFooter } from "../src/mail/reader-footer";
import { readerIntro } from "../src/mail/reader-intro";
import { threadPosition } from "../src/mail/thread-navigation";

const message = (id: string): ThreadMessage => ({
  id,
  from: "Lena Fischer <lena@harborpm.com>",
  fromEmail: "lena@harborpm.com",
  to: "Charlie Lamb <charlie@avazal.com>",
  cc: "",
  sentAt: new Date("2026-10-16T10:00:00Z"),
  text: "Hi",
  fromOwner: false,
  deliveryFailures: [],
});

const kinds = (messages: readonly ThreadMessage[], open: string[] = []) => {
  const layout = messageLayout({
    messages,
    open: new Set(open),
    unfolded: false,
  });
  return layout.kind === "solo"
    ? ["solo"]
    : layout.entries.map((entry) =>
        entry.kind === "fold"
          ? `fold:${entry.messages.length}`
          : `${entry.kind}:${entry.message.id}`
      );
};

test("folds the middle of long threads and expands the newest", () => {
  const seven = ["a", "b", "c", "d", "e", "f", "g"].map(message);
  expect(kinds(seven)).toEqual([
    "collapsed:a",
    "fold:4",
    "collapsed:f",
    "expanded:g",
  ]);
  expect(kinds(seven.slice(0, 3), ["a"])).toEqual([
    "expanded:a",
    "collapsed:b",
    "expanded:c",
  ]);
  expect(kinds([message("solo")])).toEqual(["solo"]);
});

test("an unfolded thread shows every earlier message collapsed", () => {
  const five = ["a", "b", "c", "d", "e"].map(message);
  const layout = messageLayout({
    messages: five,
    open: new Set(),
    unfolded: true,
  });
  expect(
    layout.kind === "list"
      ? layout.entries.map((entry) => entry.kind)
      : layout.kind
  ).toEqual(["collapsed", "collapsed", "collapsed", "collapsed", "expanded"]);
});

test("a sender who writes with different casing counts once", () => {
  const shouting = {
    ...message("b"),
    fromEmail: "Lena@HarborPM.com",
  };
  expect(participantsSummary([message("a"), shouting])).toBe(
    "Lena · 2 messages"
  );
});

const detail = (
  tab: ThreadDetail["thread"]["tab"],
  override: ThreadDetail["sender"]["override"] = null
): ThreadDetail => ({
  thread: {
    id: "mthr_1",
    accountId: "macc_1",
    subject: "Payout",
    snippet: "",
    from: "Stripe <notifications@stripe.com>",
    fromEmail: "notifications@stripe.com",
    unread: false,
    lastMessageAt: new Date("2026-10-19T08:31:00Z"),
    messageCount: 0,
    tab,
    ...(tab === "waiting"
      ? {
          waiting: {
            since: new Date("2026-10-16T09:00:00Z"),
            typicalReplyHours: null,
          },
        }
      : {}),
  },
  sender: { email: "notifications@stripe.com", override, labelOverrides: [] },
  messages: [],
  draft: null,
});

test("offers skip inbox only outside needs reply and waiting", () => {
  expect(readerFooter(detail("needs_reply")).kind).toBe("none");
  expect(readerFooter(detail("updates")).kind).toBe("noReply");
  expect(readerFooter(detail("other")).kind).toBe("noReply");
  expect(readerFooter(detail("waiting")).kind).toBe("waiting");
  expect(readerFooter(detail("updates", { _tag: "SkipInbox" })).kind).toBe(
    "skipped"
  );
});

test("summarises the selected tab when nothing is open", () => {
  const counts = { needs_reply: 4, waiting: 2, updates: 1, other: 0 };
  const intro = readerIntro("needs_reply", counts);
  expect({
    title: intro.title,
    subtitle: intro.subtitle,
    hints: intro.hints.map((hint) => hint.label),
  }).toEqual({
    title: "4 need a reply",
    subtitle: "2 waiting on others · 1 update needs no reply",
    hints: ["Open first", "Move down / up", "Compose", "Command menu"],
  });
  expect(readerIntro("other", counts).title).toBe("Nothing else here");
  expect(readerIntro("needs_reply", { ...counts, needs_reply: 0 }).title).toBe(
    "You're all caught up"
  );
});

test("steps through the list from the open thread", () => {
  const threads = [{ id: "a" }, { id: "b" }, { id: "c" }];
  expect(threadPosition(threads, "b")).toEqual({
    index: 2,
    total: 3,
    next: "c",
    previous: "a",
  });
  expect(threadPosition(threads, null)).toEqual({
    index: 0,
    total: 3,
    next: "a",
    previous: null,
  });
});
