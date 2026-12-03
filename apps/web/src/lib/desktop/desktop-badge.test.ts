import { expect, test } from "bun:test";
import {
  NO_SIDEBAR_THREADS,
  type SidebarPage,
  type SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { QueryClient } from "@tanstack/react-query";
import { messagesQuery, sidebarQuery } from "@/chat/data/chat-queries";
import { isDirect } from "@/chat/directory/chat-directory";
import { chatFixtureData } from "@/components/dev/chat/fixtures/chat-fixtures";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail/fixtures/mail-fixtures";
import {
  affectsBadge,
  badgeTotal,
  NO_BADGE_PARTS,
  readBadgeParts,
} from "@/lib/desktop/desktop-badge";
import { inboxQuery } from "@/mail/data/mail-queries";

const fixtureSidebar = (): SidebarPage => {
  const page = chatFixtureData("design", { kind: "activity", tab: "all" })
    .sidebar.data;
  if (page === null) {
    throw new Error("the design fixture has a sidebar");
  }
  return page;
};

const sidebar = fixtureSidebar();
const channel = sidebar.rows.find((row) => !isDirect(row.conversation));
const direct = sidebar.rows.find((row) => isDirect(row.conversation));

const withCounts = (
  row: SidebarRow | undefined,
  counts: Pick<SidebarRow, "mentions" | "muted" | "unread">
): SidebarRow => {
  if (row === undefined) {
    throw new Error("the design fixture has channels and DMs");
  }
  return { ...row, ...counts };
};

const inboxWithUnread = (unread: number): InboxPage => {
  const inbox = fixtureInbox("default", { tab: "needs_reply" }, NO_EDITS);
  if (inbox.status !== "ready") {
    throw new Error("the default fixture is ready");
  }
  return {
    ...inbox.page,
    unreadCounts: { needs_reply: 1, updates: unread - 1, other: 0 },
  };
};

const workspaceId = sidebar.workspace.id;

const seeded = () => {
  const client = new QueryClient();
  client.setQueryData(
    inboxQuery({ tab: "needs_reply" }).queryKey,
    inboxWithUnread(4)
  );
  client.setQueryData(sidebarQuery(workspaceId).queryKey, {
    ...sidebar,
    threads: { ...NO_SIDEBAR_THREADS, mentions: 1, unread: 6 },
    rows: [
      withCounts(channel, { mentions: 2, unread: 9, muted: false }),
      withCounts(channel, { mentions: 5, unread: 5, muted: true }),
      withCounts(direct, { mentions: 0, unread: 3, muted: false }),
      withCounts(direct, { mentions: 2, unread: 2, muted: true }),
      withCounts(channel, { mentions: 0, unread: 9, muted: true }),
    ],
  });
  return client;
};

test("the badge sums unread mail with Slack's highlights: mentions, unread DMs and threads", () => {
  const parts = readBadgeParts(seeded(), NO_BADGE_PARTS);
  expect(parts).toEqual({ mail: 4, chat: 19 });
  expect(badgeTotal(parts)).toBe(23);
});

test("a surface whose queries left the cache keeps its last count", () => {
  const client = seeded();
  const known = readBadgeParts(client, NO_BADGE_PARTS);
  client.removeQueries({ queryKey: sidebarQuery(workspaceId).queryKey });
  client.setQueryData(
    inboxQuery({ tab: "needs_reply" }).queryKey,
    inboxWithUnread(1)
  );
  expect(readBadgeParts(client, known)).toEqual({ mail: 1, chat: 19 });
});

test("nothing loaded yet shows no badge", () => {
  expect(badgeTotal(readBadgeParts(new QueryClient(), NO_BADGE_PARTS))).toBe(0);
});

test("only sidebar and inbox queries can change the badge", () => {
  expect(affectsBadge(sidebarQuery(workspaceId).queryKey)).toBe(true);
  expect(affectsBadge(inboxQuery({ tab: "needs_reply" }).queryKey)).toBe(true);
  expect(affectsBadge(messagesQuery(workspaceId, null).queryKey)).toBe(false);
});
