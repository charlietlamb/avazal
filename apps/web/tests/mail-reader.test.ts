import { expect, test } from "bun:test";
import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { messageLayout } from "../src/mail/email/text/message-layout";
import { readerIntro } from "../src/mail/reader/reader-intro";

const message = (id: string): ThreadMessage => ({
  id,
  from: "Lena Fischer <lena@harborpm.com>",
  fromEmail: "lena@harborpm.com",
  to: "Charlie Lamb <charlie@avazal.com>",
  cc: "",
  sentAt: new Date("2026-10-16T10:00:00Z"),
  text: "Hi",
  fromOwner: false,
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
    "fold:3",
    "collapsed:e",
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

test("summarises the selected tab when nothing is open", () => {
  const counts = { needs_reply: 4, updates: 1, other: 0 };
  const intro = readerIntro("needs_reply", counts);
  expect({
    title: intro.title,
    subtitle: intro.subtitle,
    hints: intro.hints.map((hint) => hint.label),
  }).toEqual({
    title: "4 need a reply",
    subtitle: "1 update needs no reply",
    hints: ["Open first", "Move down / up", "Compose", "Command menu"],
  });
  expect(readerIntro("other", counts).title).toBe("Nothing else here");
  expect(readerIntro("needs_reply", { ...counts, needs_reply: 0 }).title).toBe(
    "You're all caught up"
  );
});
