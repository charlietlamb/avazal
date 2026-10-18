import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { InboxView } from "../src/components/inbox/inbox-view";

const now = new Date("2026-10-18T12:00:00Z");

const render = (inbox: Parameters<typeof InboxView>[0]["inbox"]) =>
  renderToStaticMarkup(
    <InboxView inbox={inbox} now={now} onConnect={() => undefined} />
  );

test("lists threads in the order given, newest first, with a reconnect badge", () => {
  const html = render({
    mailboxes: [
      {
        id: "macc_live",
        email: "owner@example.com",
        status: "Live",
        statusReason: null,
      },
      {
        id: "macc_revoked",
        email: "work@example.com",
        status: "ReauthRequired",
        statusReason: null,
      },
    ],
    threads: [
      {
        id: "mthr_new",
        accountId: "macc_live",
        subject: "Lunch tomorrow?",
        snippet: "Are you free",
        from: "Ada <ada@example.com>",
        unread: true,
        lastMessageAt: new Date("2026-10-18T11:55:00Z"),
      },
      {
        id: "mthr_old",
        accountId: "macc_live",
        subject: "Invoice",
        snippet: "Attached",
        from: "Billing <billing@example.com>",
        unread: false,
        lastMessageAt: new Date("2026-10-16T12:00:00Z"),
      },
    ],
  });

  const threadOrder = [...html.matchAll(/data-thread="([^"]+)"/g)].map(
    (match) => match[1]
  );
  const badges = [...html.matchAll(/data-status="([^"]+)"[^>]*>([^<]+)</g)].map(
    (match) => [match[1], match[2]]
  );

  expect(threadOrder).toEqual(["mthr_new", "mthr_old"]);
  expect(badges).toEqual([
    ["Live", "Up to date"],
    ["ReauthRequired", "Reconnect needed"],
  ]);
  expect(html).toContain(">Reconnect</button>");
  expect(html).toContain(">5m</time>");
  expect(html).toContain(">2d</time>");
});

test("shows the connect prompt when no mailbox is linked", () => {
  const html = render({ mailboxes: [], threads: [] });

  expect(html).toContain("Connect Gmail to see your inbox.");
  expect(html).toContain(">Connect Gmail</button>");
});
