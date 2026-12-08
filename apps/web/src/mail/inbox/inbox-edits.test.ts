import { describe, expect, test } from "bun:test";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { MailThreadWireId } from "@avazal/schema/mail/wire-ids";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail/fixtures/mail-fixtures";
import {
  alreadyApplied,
  PAGE_EDITS,
  withoutThread,
} from "@/mail/inbox/inbox-edits";
import type { MailView } from "@/mail/state/mail-view";

const pageFor = (view: MailView): InboxPage => {
  const inbox = fixtureInbox("default", view, NO_EDITS);
  if (inbox.status !== "ready") {
    throw new Error("the default fixture is ready");
  }
  return inbox.page;
};

const rowOf = (page: InboxPage, threadId: string) =>
  page.threads.find((thread) => thread.id === threadId) ?? null;

const needsReply = pageFor({ tab: "needs_reply" });
const updates = pageFor({ tab: "updates" });

const summary = (page: InboxPage) => ({
  subjects: page.threads.map((thread) => thread.subject),
  counts: page.counts,
  drafts: page.drafts,
});

describe("withoutThread", () => {
  test("drops an archived thread with a draft and its counts from its own tab", () => {
    const row = rowOf(needsReply, needsReply.threads[0]?.id ?? "");
    expect(row?.subject).toBe("Partner meeting next week?");
    expect(row && summary(withoutThread(needsReply, row))).toEqual({
      subjects: [
        "Pilot contract redlines",
        "Intro: Avazal and Lumen Health",
        "Harbor PM call notes",
        "Renewal pricing for 2027",
        "Can we move our onboarding?",
      ],
      counts: { needs_reply: 5, updates: 4, other: 3 },
      drafts: 3,
    });
  });

  test("updates the counts on pages of other tabs that do not list the thread", () => {
    const row = rowOf(needsReply, needsReply.threads[0]?.id ?? "");
    expect(row && summary(withoutThread(updates, row))).toEqual({
      subjects: [
        "Payout of $18,420.00 is on the way",
        "Weekly digest for Avazal",
        "Deployment ready for avazal",
        "How the best teams run pricing",
      ],
      counts: { needs_reply: 5, updates: 4, other: 3 },
      drafts: 3,
    });
  });
});

const unreadSummary = (page: InboxPage) => ({
  unread: page.threads.filter((thread) => thread.unread).map(({ id }) => id),
  unreadCounts: page.unreadCounts,
});

describe("read state edits", () => {
  const unreadRow = needsReply.threads.find((thread) => thread.unread);

  test("marking read clears the dot and drops the unread counts", () => {
    expect(unreadRow?.id).toBe(MailThreadWireId.make("mthr_maya"));
    expect(unreadSummary(needsReply)).toEqual({
      unread: [
        MailThreadWireId.make("mthr_maya"),
        MailThreadWireId.make("mthr_daniel"),
        MailThreadWireId.make("mthr_priya"),
        MailThreadWireId.make("mthr_omar"),
      ],
      unreadCounts: { needs_reply: 4, updates: 0, other: 1 },
    });
    expect(
      unreadRow && unreadSummary(PAGE_EDITS.markRead(needsReply, unreadRow))
    ).toEqual({
      unread: ["mthr_daniel", "mthr_priya", "mthr_omar"].map((id) =>
        MailThreadWireId.make(id)
      ),
      unreadCounts: { needs_reply: 3, updates: 0, other: 1 },
    });
  });

  test("marking unread again restores the page", () => {
    const read = unreadRow && PAGE_EDITS.markRead(needsReply, unreadRow);
    const readRow = read && rowOf(read, unreadRow?.id ?? "");
    expect(
      read && readRow && unreadSummary(PAGE_EDITS.markUnread(read, readRow))
    ).toEqual(unreadSummary(needsReply));
  });

  test("the read state of a thread decides whether an action is a no-op", () => {
    const row = needsReply.threads[0] ?? null;
    expect([
      alreadyApplied("markRead", row && { ...row, unread: false }),
      alreadyApplied("markRead", row && { ...row, unread: true }),
      alreadyApplied("markUnread", row && { ...row, unread: true }),
      alreadyApplied("archive", row),
      alreadyApplied("markRead", null),
    ]).toEqual([true, false, true, false, false]);
  });
});
