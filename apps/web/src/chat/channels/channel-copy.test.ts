import { expect, test } from "bun:test";
import {
  archiveCopy,
  kickCopy,
  leaveCopy,
  unarchiveCopy,
} from "@/chat/channels/channel-copy";

test("leaving a private channel warns that someone has to add you back", () => {
  expect(leaveCopy({ kind: "private", name: "leadership" }, "Slack")).toEqual({
    title: "Leave #leadership?",
    description:
      "It's private, so you'll need someone to add you back. You also leave it in Slack.",
    confirmLabel: "Leave channel",
  });
});

test("leaving a public channel without a provider says how to come back", () => {
  expect(leaveCopy({ kind: "channel", name: "eng" }, null).description).toBe(
    "You can join it again from Browse channels."
  );
});

test("archive and remove name the channel and the person", () => {
  expect(archiveCopy({ name: "q3-launch" }).title).toBe("Archive #q3-launch?");
  expect(
    kickCopy({ name: "leadership" }, { name: "Daniel Ortiz" }, "Slack")
  ).toEqual({
    title: "Remove Daniel Ortiz from #leadership?",
    description:
      "They won't be able to see it again unless someone adds them back. Slack posts that they were removed.",
    confirmLabel: "Remove",
  });
});

test("unarchiving says members can post again and that the provider announces it", () => {
  expect(unarchiveCopy({ name: "q3-launch" }, "Slack")).toEqual({
    title: "Unarchive #q3-launch?",
    description:
      "Members can post in it again. Slack posts that you unarchived it.",
    confirmLabel: "Unarchive channel",
  });
});
