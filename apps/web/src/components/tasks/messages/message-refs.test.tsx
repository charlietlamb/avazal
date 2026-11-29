import { expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { membersById } from "@/chat/directory/chat-directory";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { taskComment } from "@/components/dev/chat/fixtures/chat-task-comments-fixture";
import {
  TODO_SHEET_CHANNELS,
  TODO_SHEET_MEMBERS,
  TODO_SHEET_TODAY,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";
import { linkedMessageQuery } from "@/components/tasks/messages/linked-message-query";
import { MessagePreviewBody } from "@/components/tasks/messages/message-preview-body";
import { MessagePill } from "@/components/tasks/messages/message-refs";

const channel = TODO_SHEET_CHANNELS[0] as Conversation;
const id = ExternalId.make("1793700000.000060");
const ref: TaskRef = {
  kind: "message",
  url: `https://fake.slack.com/archives/${channel.externalId}/p1793700000000060`,
  label: null,
};
const message = taskComment(channel.id, id, "U0CHARLIE", TODO_SHEET_TODAY, {
  blocks: [
    {
      _tag: "Section",
      inlines: [{ _tag: "Text", text: "any new avazal features ppl want" }],
    },
  ],
});

const render = (
  conversation: Conversation | undefined,
  source?: ChatMessage
) => {
  const client = new QueryClient();
  const directory = {
    workspaceId: channel.workspaceId,
    conversations: new Map(
      conversation === undefined
        ? []
        : [[conversation.externalId, conversation]]
    ),
    members: membersById(TODO_SHEET_MEMBERS),
    emoji: new Map(),
    now: TODO_SHEET_TODAY,
  } as unknown as ChatDirectory;
  if (source !== undefined) {
    client.setQueryData(
      linkedMessageQuery(channel.workspaceId, channel.id, id).queryKey,
      source
    );
  }
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <ChatDirectoryContext value={directory}>
        <MessagePill done={false} refValue={ref} />
        <MessagePreviewBody conversation={conversation} message={source} />
      </ChatDirectoryContext>
    </QueryClientProvider>
  );
  expect(client.isFetching()).toBe(0);
  client.clear();
  return html;
};

test("cached source messages label the chip with author in channel without a request", () => {
  const html = render(channel, message);
  expect(html).toContain('aria-label="Charlie Lamb in #team"');
  expect(html).toContain("any new avazal features ppl want");
  expect(html).toContain("dateTime=");
});

test("uncached and unavailable messages keep a useful fallback without loading every row", () => {
  expect(render(channel)).toContain('aria-label="#team"');
  expect(render(channel)).toContain("Message unavailable");
  const unavailable = render(undefined);
  expect(unavailable).toContain('aria-label="Message"');
  expect(unavailable).toContain("Message in a private conversation");
});

test("private and direct conversations do not acquire a public channel hash", () => {
  const privateChannel = render({ ...channel, kind: "private" }, message);
  expect(privateChannel).toContain('aria-label="Charlie Lamb in team"');
  expect(privateChannel).not.toContain("#team");
  const dm = render(
    { ...channel, kind: "dm", dmMemberId: ExternalId.make("U0TANVIR5") },
    message
  );
  expect(dm).toContain('aria-label="Charlie Lamb in Tanvir"');
  expect(dm).not.toContain("#Tanvir");
});

test("unknown authors have an honest fallback and app authors retain their name", () => {
  expect(
    render(channel, { ...message, author: { _tag: "Unknown" } })
  ).toContain("Someone in #team");
  expect(
    render(channel, {
      ...message,
      author: {
        _tag: "App",
        appId: ExternalId.make("A0BOT"),
        name: "Helper",
        iconUrl: null,
        iconEmoji: null,
      },
    })
  ).toContain("Helper in #team");
});
