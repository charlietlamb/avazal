import { expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { repliesQuery } from "@/chat/data/chat-queries";
import { membersById } from "@/chat/directory/chat-directory";
import {
  edited,
  patchCachedMessage,
  tombstoned,
} from "@/chat/messages/message-cache";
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
import { MessagePreviewBody } from "@/components/tasks/messages/message-preview-body";
import {
  ChannelPill,
  MessagePill,
} from "@/components/tasks/messages/message-refs";
import {
  MessagePreviewSourceContext,
  useMessagePreviewSource,
} from "@/components/tasks/messages/use-message-preview-source";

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
  source?: ChatMessage,
  known: ChatMessage | null = null,
  Pill = MessagePill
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
      repliesQuery(channel.workspaceId, channel.id, id).queryKey,
      { root: source, replies: [], members: [] }
    );
  }
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <ChatDirectoryContext value={directory}>
        <MessagePreviewSourceContext value={known}>
          <Pill done={false} refValue={ref} />
          <Preview refValue={ref} />
        </MessagePreviewSourceContext>
      </ChatDirectoryContext>
    </QueryClientProvider>
  );
  expect(client.isFetching()).toBe(0);
  client.clear();
  return html;
};

function Preview({ refValue }: { readonly refValue: TaskRef }) {
  const { conversation, query } = useMessagePreviewSource(refValue);
  return (
    <MessagePreviewBody conversation={conversation} message={query.data} />
  );
}

test("cached source messages label the chip with author in channel without a request", () => {
  const html = render(channel, message);
  expect(html).toContain('aria-label="Charlie Lamb in #team"');
  expect(html).toContain("any new avazal features ppl want");
  expect(html).toContain("dateTime=");
});

test("the table channel pill names only the source channel while the preview keeps the message", () => {
  const html = render(channel, message, null, ChannelPill);
  expect(html).toContain('aria-label="#team"');
  expect(html).not.toContain("Charlie Lamb in");
  expect(html).toContain("any new avazal features ppl want");
  expect(render(undefined, undefined, null, ChannelPill)).toContain(
    'aria-label="Message"'
  );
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
        memberId: null,
      },
    })
  ).toContain("Helper in #team");
});

test("the current source wins over an older canonical root and needs no permalink fetch", () => {
  const latest = {
    ...message,
    content: {
      blocks: [
        {
          _tag: "Section" as const,
          inlines: [{ _tag: "Text" as const, text: "Updated source body" }],
        },
      ],
    },
    editedAt: new Date(TODO_SHEET_TODAY.getTime() + 1000),
  };
  expect(render(channel, message, latest)).toContain("Updated source body");
  expect(render(channel, undefined, latest)).toContain("Updated source body");
  expect(render(channel, latest, message)).toContain("Updated source body");
});

test("canonical message edits and tombstones reach the preview", () => {
  const client = new QueryClient();
  const options = repliesQuery(channel.workspaceId, channel.id, id);
  client.setQueryData(options.queryKey, {
    root: message,
    replies: [],
    members: [],
  });
  const key = { conversationId: channel.id, messageId: id };
  const updated = {
    blocks: [
      {
        _tag: "Section" as const,
        inlines: [{ _tag: "Text" as const, text: "Edited from chat" }],
      },
    ],
  };
  patchCachedMessage(
    client,
    channel.workspaceId,
    key,
    edited(updated, new Date())
  );
  const current = client.getQueryData(options.queryKey)?.root;
  expect(render(channel, current)).toContain("Edited from chat");
  patchCachedMessage(client, channel.workspaceId, key, tombstoned(new Date()));
  expect(
    render(channel, client.getQueryData(options.queryKey)?.root, message)
  ).toContain("Message unavailable");
  client.clear();
});
