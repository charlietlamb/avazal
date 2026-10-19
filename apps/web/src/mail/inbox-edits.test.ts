import { describe, expect, test } from "bun:test";
import type { InboxPage } from "@avazal/schema/mail";
import { NO_EDITS } from "@/components/dev/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail-fixtures";
import {
  alreadyApplied,
  findThreadRow,
  PAGE_EDITS,
  withoutThread,
} from "@/mail/inbox-edits";
import type { MailView } from "@/mail/mail-view";

const pageFor = (view: MailView): InboxPage => {
  const inbox = fixtureInbox("default", view, NO_EDITS);
  if (inbox.status !== "ready") {
    throw new Error("the default fixture is ready");
  }
  return inbox.page;
};

const needsReply = pageFor({ tab: "needs_reply" });
const waiting = pageFor({ tab: "waiting" });

const summary = (page: InboxPage) => ({
  subjects: page.threads.map((thread) => thread.subject),
  counts: page.counts,
  labelCounts: Object.entries(page.labelCounts),
  drafts: page.drafts,
});

describe("withoutThread", () => {
  test("drops an archived thread with a draft and its counts from its own tab", () => {
    const row = findThreadRow(
      [waiting, needsReply],
      needsReply.threads[0]?.id ?? ""
    );
    expect(row?.subject).toBe("Partner meeting next week?");
    expect(row && summary(withoutThread(needsReply, row))).toEqual({
      subjects: [
        "Pilot contract redlines",
        "Intro: Avazal and Lumen Health",
        "Harbor PM call notes",
        "Renewal pricing for 2027",
        "Can we move our onboarding?",
      ],
      counts: { needs_reply: 5, waiting: 2, updates: 4, other: 2 },
      labelCounts: [
        ["slbl_investors", 1],
        ["slbl_customers", 4],
        ["slbl_intros", 1],
      ],
      drafts: 3,
    });
  });

  test("updates the counts on pages of other tabs that do not list the thread", () => {
    const row = findThreadRow([needsReply], needsReply.threads[0]?.id ?? "");
    expect(row && summary(withoutThread(waiting, row))).toEqual({
      subjects: ["Re: Usage-based pricing questions", "Data room access"],
      counts: { needs_reply: 5, waiting: 2, updates: 4, other: 2 },
      labelCounts: [
        ["slbl_investors", 1],
        ["slbl_customers", 4],
        ["slbl_intros", 1],
      ],
      drafts: 3,
    });
  });

  test("finds no row for a thread no page lists", () => {
    expect(findThreadRow([needsReply, waiting], "mthr_gone")).toBeNull();
  });
});

const unreadSummary = (page: InboxPage) => ({
  unread: page.threads.filter((thread) => thread.unread).map(({ id }) => id),
  unreadCounts: page.unreadCounts,
  labelUnreadCounts: Object.entries(page.labelUnreadCounts),
});

describe("read state edits", () => {
  const unreadRow = needsReply.threads.find((thread) => thread.unread);

  test("marking read clears the dot and drops the unread counts", () => {
    expect(unreadRow && [unreadRow.id, ...unreadRow.labels]).toEqual([
      "mthr_maya",
      "slbl_investors",
    ]);
    expect(unreadSummary(needsReply)).toEqual({
      unread: ["mthr_maya", "mthr_daniel", "mthr_priya", "mthr_omar"],
      unreadCounts: { needs_reply: 4, waiting: 0, updates: 0, other: 1 },
      labelUnreadCounts: [
        ["slbl_investors", 1],
        ["slbl_customers", 2],
        ["slbl_intros", 1],
      ],
    });
    expect(
      unreadRow && unreadSummary(PAGE_EDITS.markRead(needsReply, unreadRow))
    ).toEqual({
      unread: ["mthr_daniel", "mthr_priya", "mthr_omar"],
      unreadCounts: { needs_reply: 3, waiting: 0, updates: 0, other: 1 },
      labelUnreadCounts: [
        ["slbl_investors", 0],
        ["slbl_customers", 2],
        ["slbl_intros", 1],
      ],
    });
  });

  test("marking unread again restores the page", () => {
    const read = unreadRow && PAGE_EDITS.markRead(needsReply, unreadRow);
    const readRow = read && findThreadRow([read], unreadRow?.id ?? "");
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
