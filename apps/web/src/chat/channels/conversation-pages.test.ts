import { describe, expect, test } from "bun:test";
import type {
  MessagePage,
  SidebarPage,
  SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { pagesToLoad, syncPages } from "@/chat/channels/conversation-pages";
import { chatKeys } from "@/chat/data/chat-keys";

const workspaceId = "chws_a" as never;

const row = (id: string, latest: string | null, closed = false) =>
  ({
    conversation: {
      id,
      archived: false,
      latestMessageAt: latest === null ? null : new Date(latest),
    },
    unread: 0,
    mentions: 0,
    muted: false,
    closed,
  }) as unknown as SidebarRow;

const pageAt = (sentAt: string | null) =>
  ({
    messages: sentAt === null ? [] : [{ id: "m", sentAt: new Date(sentAt) }],
  }) as unknown as MessagePage;

const sidebarOf = (...rows: SidebarRow[]) =>
  ({ rows }) as unknown as SidebarPage;

describe("pagesToLoad", () => {
  test("loads uncached and behind channels, skips current, closed and empty ones", () => {
    const cached: Record<string, MessagePage> = {
      chcv_current: pageAt("2026-11-01"),
      chcv_behind: pageAt("2026-10-01"),
      chcv_empty: pageAt(null),
    };
    const sidebar = sidebarOf(
      row("chcv_current", "2026-11-01"),
      row("chcv_behind", "2026-11-02"),
      row("chcv_missing", "2026-09-01"),
      row("chcv_empty", null),
      row("chcv_closed", "2026-11-03", true)
    );
    expect([...pagesToLoad(sidebar, (id) => cached[id])] as string[]).toEqual([
      "chcv_behind",
      "chcv_missing",
    ]);
  });
});

describe("syncPages", () => {
  test("forgets cached channels that left the sidebar unless they are on screen", async () => {
    const queryClient = new QueryClient();
    const key = (id: string) =>
      chatKeys.messages(workspaceId, id as ConversationId);
    queryClient.setQueryData(key("chcv_kept"), pageAt("2026-11-01"));
    queryClient.setQueryData(key("chcv_gone"), pageAt("2026-11-01"));
    queryClient.setQueryData(key("chcv_open"), pageAt("2026-11-01"));
    const observer = new QueryObserver(queryClient, {
      queryKey: key("chcv_open"),
      enabled: false,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await syncPages(
      queryClient,
      workspaceId,
      sidebarOf(row("chcv_kept", "2026-11-01"))
    );
    unsubscribe();
    expect(
      ["chcv_kept", "chcv_gone", "chcv_open"].map(
        (id) => queryClient.getQueryData(key(id)) !== undefined
      )
    ).toEqual([true, false, true]);
  });
});
