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
