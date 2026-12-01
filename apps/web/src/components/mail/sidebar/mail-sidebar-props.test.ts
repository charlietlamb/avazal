import { describe, expect, test } from "bun:test";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail/fixtures/mail-fixtures";
import {
  type MailSidebarProps,
  sameSidebarProps,
} from "@/components/mail/sidebar/mail-sidebar-props";

const page = (): InboxPage => {
  const inbox = fixtureInbox("default", { tab: "needs_reply" }, NO_EDITS);
  if (inbox.status !== "ready") {
    throw new Error("the default fixture is ready");
  }
  return inbox.page;
};

const props = (inboxPage: InboxPage): MailSidebarProps => ({
  now: new Date(0),
  page: inboxPage,
  scheduled: null,
  user: null,
  view: { tab: "needs_reply" },
});

describe("sameSidebarProps", () => {
  test("an equal page with a new object skips the render", () => {
    expect(sameSidebarProps(props(page()), props(page()))).toBe(true);
  });

  test("a change to the needs-reply count re-renders the rail badge", () => {
    const before = page();
    const after: InboxPage = {
      ...before,
      counts: {
        ...before.counts,
        needs_reply: before.counts.needs_reply + 1,
      },
    };
    expect(sameSidebarProps(props(before), props(after))).toBe(false);
  });

  test("reading a thread re-renders the unread counts", () => {
    const before = page();
    const after: InboxPage = {
      ...before,
      unreadCounts: {
        ...before.unreadCounts,
        updates: before.unreadCounts.updates + 1,
      },
    };
    expect(sameSidebarProps(props(before), props(after))).toBe(false);
  });
});

describe("sameSidebarProps for the mailbox group and scheduled count", () => {
  test("a mailbox needs-reply count re-renders its row", () => {
    const before = page();
    const [first, ...rest] = before.mailboxes;
    if (first === undefined) {
      throw new Error("the default fixture has mailboxes");
    }
    const after: InboxPage = {
      ...before,
      mailboxes: [{ ...first, needsReply: first.needsReply + 1 }, ...rest],
    };
    expect(sameSidebarProps(props(before), props(after))).toBe(false);
  });

  test("a new scheduled count or a selected mailbox re-renders", () => {
    const base = props(page());
    expect([
      sameSidebarProps(base, { ...base, scheduled: 2 }),
      sameSidebarProps(base, {
        ...base,
        view: { tab: "needs_reply", mailbox: "macc_work" },
      }),
    ]).toEqual([false, false]);
  });
});
