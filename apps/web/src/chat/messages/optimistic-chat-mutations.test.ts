import { describe, expect, test } from "bun:test";
import type { SidebarPage } from "@avazal/schema/chat/api/read";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import {
  type ChatPreferences,
  DEFAULT_CHAT_PREFERENCES,
} from "@avazal/schema/chat/messages/saved";
import {
  DEFAULT_SECTIONS,
  SidebarSectionId,
} from "@avazal/schema/chat/sidebar/sections";
import type { Bookmark, BookmarkList } from "@avazal/schema/chat/surfaces";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { blankMessage } from "@/chat/messages/blank-message";
import { forwardMessageMutation } from "@/chat/messages/message-mutations";
import { markConversationReadMutation } from "@/chat/messages/use-mark-conversation-read";
import { sidebarEditMutation } from "@/chat/sidebar/use-sidebar-sections";
import { bookmarkMutation } from "@/chat/surfaces/surfaces-mutations";
import { preferencesMutation } from "@/chat/view/use-chat-preferences";

const workspaceId = ChatWorkspaceId.make("chws_a");
const conversationId = ConversationId.make("chcv_c");
const offline = () => Promise.reject(new Error("offline"));

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

test("forwarding makes a warm Sent list stale before realtime arrives", async () => {
  const client = new QueryClient();
  const key = chatKeys.sent(workspaceId);
  const target = ConversationId.make("chcv_target");
  const message = blankMessage({
    conversationId,
    id: ExternalId.make("1762336800.000300"),
    sentAt: new Date("2026-11-05T10:00:00Z"),
    author: { _tag: "Member", memberId: ExternalId.make("U1") },
    content: textSection("A message to forward"),
  });
  client.setQueryData(key, { messages: [] });

  await new MutationObserver(
    client,
    forwardMessageMutation(client, workspaceId, () =>
      Promise.resolve({ ...message, conversationId: target })
    )
  ).mutate({ message, target, note: null });

  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
});

describe("preferences", () => {
  test("patch at once, keep the server value, roll back a failure", async () => {
    const client = new QueryClient();
    client.setQueryData(chatKeys.preferences, DEFAULT_CHAT_PREFERENCES);
    const saved = deferred<ChatPreferences>();
    const pending = new MutationObserver(
      client,
      preferencesMutation(client, () => saved.promise)
    ).mutate({ showPreview: false });
    await tick();
    expect(
      client.getQueryData<ChatPreferences>(chatKeys.preferences)?.showPreview
    ).toBe(false);
    const server = { ...DEFAULT_CHAT_PREFERENCES, showPreview: false };
    saved.resolve(server);
    await pending;
    expect(client.getQueryData(chatKeys.preferences)).toEqual(server);
    await new MutationObserver(client, preferencesMutation(client, offline))
      .mutate({ showPreview: true })
      .catch(() => undefined);
    expect(client.getQueryData(chatKeys.preferences)).toEqual(server);
  });
});

describe("sidebar sections", () => {
  test("a failed edit restores the sections; no workspace rejects", async () => {
    const client = new QueryClient();
    const { queryKey } = sidebarQuery(workspaceId);
    const page = {
      rows: [],
      sections: DEFAULT_SECTIONS,
    } as unknown as SidebarPage;
    client.setQueryData(queryKey, page);
    const collapse = {
      _tag: "Collapse" as const,
      sectionId: DEFAULT_SECTIONS[0]?.id ?? SidebarSectionId.make("chss_x"),
      collapsed: true,
    };
    let fail: (error: Error) => void = () => undefined;
    const failing = new MutationObserver(
      client,
      sidebarEditMutation(
        client,
        workspaceId,
        () =>
          new Promise((_resolve, reject) => {
            fail = reject;
          })
      )
    ).mutate(collapse);
    await tick();
    expect(client.getQueryData(queryKey)).not.toEqual(page);
    fail(new Error("offline"));
    await failing.catch(() => undefined);
    expect(client.getQueryData(queryKey)).toEqual(page);
    await expect(
      new MutationObserver(
        client,
        sidebarEditMutation(client, null, () => Promise.resolve([]))
      ).mutate(collapse)
    ).rejects.toMatchObject({
      _tag: "ChatWorkspaceRequired",
      reason: "EditSidebar",
      message: "No chat workspace",
    });
  });
});

describe("mark conversation read", () => {
  const sidebar = (unread: number) =>
    ({
      rows: [{ conversation: { id: conversationId }, unread, mentions: 1 }],
    }) as unknown as SidebarPage;
  const unreadOf = (client: QueryClient) =>
    client.getQueryData<SidebarPage>(sidebarQuery(workspaceId).queryKey)
      ?.rows[0]?.unread;

  test("clears unread at once and restores it when the write fails", async () => {
    const client = new QueryClient();
    client.setQueryData(sidebarQuery(workspaceId).queryKey, sidebar(3));
    const done = deferred<void>();
    const pending = new MutationObserver(
      client,
      markConversationReadMutation(client, () => done.promise)
    ).mutate({ conversationId, workspaceId });
    await tick();
    expect(unreadOf(client)).toBe(0);
    done.resolve();
    await pending;
    client.setQueryData(sidebarQuery(workspaceId).queryKey, sidebar(2));
    await new MutationObserver(
      client,
      markConversationReadMutation(client, offline)
    )
      .mutate({ conversationId, workspaceId })
      .catch(() => undefined);
    expect(unreadOf(client)).toBe(2);
  });
});

describe("bookmarks", () => {
  const link = (id: string): Bookmark => ({
    id: ExternalId.make(id),
    kind: "link",
    title: id,
    url: `https://example.com/${id}`,
    emoji: null,
    iconUrl: null,
    parentId: null,
  });
  const backend = (added: Promise<Bookmark>) => ({
    addBookmark: () => added,
    editBookmark: offline,
    removeBookmark: offline,
  });
  const ids = (client: QueryClient) =>
    client
      .getQueryData<BookmarkList>(
        chatKeys.bookmarks(workspaceId, conversationId)
      )
      ?.bookmarks.map((entry) => String(entry.id));

  test("a draft is swapped for the saved bookmark; a failed remove restores", async () => {
    const client = new QueryClient();
    client.setQueryData(chatKeys.bookmarks(workspaceId, conversationId), {
      bookmarks: [link("a")],
    });
    const options = bookmarkMutation(
      client,
      backend(Promise.resolve(link("b"))),
      workspaceId,
      conversationId
    );
    await new MutationObserver(client, options).mutate({
      kind: "add",
      body: { title: "b", url: "https://example.com/b" },
      draftId: ExternalId.make("pending:1"),
    });
    expect(ids(client)).toEqual(["a", "b"]);
    await new MutationObserver(client, options)
      .mutate({
        kind: "remove",
        id: ExternalId.make("a"),
        draftId: ExternalId.make("pending:2"),
      })
      .catch(() => undefined);
    expect(ids(client)).toEqual(["a", "b"]);
  });
});
