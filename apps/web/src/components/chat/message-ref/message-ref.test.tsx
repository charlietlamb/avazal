import { expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat/chat";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageRef } from "@/components/chat/message-ref/message-ref";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";

const directory = {
  emoji: new Map(),
  members: new Map(),
  now: new Date(2026, 10, 22, 20, 0),
} as unknown as ChatDirectory;

const billing = {
  dmMemberId: null,
  kind: "channel",
  name: "billing",
  shared: "none",
} as unknown as Conversation;

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <ChatDirectoryContext value={directory}>{node}</ChatDirectoryContext>
  );

const card = (size: "compact" | "timeline") =>
  render(
    <MessageRef size={size}>
      <MessageRef.Open />
      <MessageRef.Content>
        <MessageRef.Header
          conversation={billing}
          openable
          sentAt={new Date(2026, 10, 22, 19, 48)}
          speaker={{
            id: "U0AYUSH",
            name: "Ayush",
            imageUrl: null,
            emoji: null,
            isApp: false,
          }}
        />
        <MessageRef.Body>Hey guys, did some digging</MessageRef.Body>
      </MessageRef.Content>
    </MessageRef>
  );

const text = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the header reads as one line: author in place, then time", () => {
  for (const size of ["compact", "timeline"] as const) {
    const html = card(size);
    expect(text(html)).toContain("Ayush in # billing 7:48 PM");
    expect(html).toContain("Hey guys, did some digging");
    expect(html).not.toContain("repl");
    expect(html).not.toContain("reaction");
  }
});

test("a message from a conversation you can't see says so in the header", () => {
  const html = render(
    <MessageRef size="timeline">
      <MessageRef.Header
        conversation={undefined}
        inThread
        openable={false}
        sentAt={null}
        speaker={null}
      />
    </MessageRef>
  );
  expect(text(html)).toContain("in a thread in a private conversation");
});

test("the card opens through one labelled control over the whole card", () => {
  const html = card("timeline");
  expect(html).toContain('aria-label="Go to message"');
  expect(html).toContain("absolute inset-0");
});

test("the body clamps hard to three lines, with no fade", () => {
  const html = card("compact");
  expect(html).toContain("line-clamp-3");
  expect(html).not.toContain("gradient");
  expect(html).not.toContain("mask");
});

test("unavailable and private messages say why, and link out only when given a link", () => {
  const deleted = render(<MessageRef.Notice reason="deleted" size="compact" />);
  expect(deleted).toContain("Message unavailable");
  expect(deleted).not.toContain("Open in Slack");
  const hidden = render(
    <MessageRef.Notice
      href="https://acme.slack.com/archives/C1/p1"
      reason="private"
      size="timeline"
    />
  );
  expect(hidden).toContain("Message in a private conversation");
  expect(hidden).toContain("Open in Slack");
});

test("loading keeps the card's box", () => {
  const html = render(<MessageRef.Skeleton size="timeline" />);
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain("w-140");
});
