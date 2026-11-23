import { expect, mock, spyOn, test } from "bun:test";
import { RemoteMessagePage } from "@avazal/schema/chat/api/search";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Schema } from "effect";
import { act } from "react";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { useMessageSearch } from "@/components/tasks/messages/message-search-state";
import { renderHook, withDom } from "@/testing/render-hook";

const message = {
  conversationId: ExternalId.make("C123"),
  channelName: "general",
  messageId: ExternalId.make("1720000000.123456"),
  authorId: ExternalId.make("U123"),
  sentAt: new Date("2024-07-03"),
  content: { blocks: [] },
  threadRootId: null,
  url: "https://example.slack.com/archives/C123/p1720000000123456",
};
const response = () =>
  Response.json(
    Schema.encodeSync(RemoteMessagePage)({ message, provider: "searched" })
  );
const tick = () => new Promise<void>((resolve) => setTimeout(resolve));

const mount = async () => {
  const client = new QueryClient();
  const selectedA = mock();
  const selectedB = mock();
  let onSelect = selectedA;
  let directory = {
    workspaceId: ChatWorkspaceId.make("chws_a"),
    me: ExternalId.make("UA"),
    members: new Map(),
    conversations: new Map(),
  } as unknown as ChatDirectory;
  const hook = await renderHook(
    () => useMessageSearch(onSelect, false),
    (children) => (
      <QueryClientProvider client={client}>
        <ChatDirectoryContext value={directory}>
          {children}
        </ChatDirectoryContext>
      </QueryClientProvider>
    )
  );
  return {
    hook,
    client,
    selectedA,
    selectedB,
    change: async (patch: Partial<ChatDirectory>) => {
      directory = { ...directory, ...patch };
      onSelect = selectedB;
      await hook.rerender();
    },
    close: async () => {
      await hook.unmount();
      client.clear();
    },
  };
};

test.each([
  "input",
  "workspace",
  "identity",
  "unmount",
] as const)("ignores delayed selection after %s changes", (change) =>
  withDom(async () => {
    const pending = Promise.withResolvers<Response>();
    const fetch = spyOn(globalThis, "fetch").mockReturnValue(pending.promise);
    const view = await mount();
    try {
      await act(async () => {
        view.hook.current().actions.pick(message);
        await tick();
      });
      expect(fetch).toHaveBeenCalledTimes(1);
      if (change === "input") {
        await act(() => view.hook.current().actions.setInput("x"));
        await view.change({});
      } else if (change === "workspace") {
        await view.change({ workspaceId: ChatWorkspaceId.make("chws_b") });
      } else if (change === "identity") {
        await view.change({ me: ExternalId.make("UB") });
      } else {
        await view.hook.unmount();
      }
      await act(async () => {
        pending.resolve(response());
        await tick();
      });
      expect(view.selectedA).not.toHaveBeenCalled();
      expect(view.selectedB).not.toHaveBeenCalled();
    } finally {
      await view.close();
      fetch.mockRestore();
    }
  }));

test.each(["authorized", "rejected"] as const)(
  "revalidates the same reference independently after identity changes when the new identity is %s",
  (outcome) =>
    withDom(async () => {
      const pendingA = Promise.withResolvers<Response>();
      const pendingB = Promise.withResolvers<Response>();
      const fetch = spyOn(globalThis, "fetch")
        .mockReturnValueOnce(pendingA.promise)
        .mockReturnValueOnce(pendingB.promise);
      const view = await mount();
      try {
        await act(async () => {
          view.hook.current().actions.pick(message);
          await tick();
        });
        expect(fetch).toHaveBeenCalledTimes(1);
        await view.change({ me: ExternalId.make("UB") });
        await act(async () => {
          view.hook.current().actions.pick(message);
          await tick();
        });
        await act(async () => {
          pendingA.resolve(response());
          await tick();
        });
        expect(view.selectedA).not.toHaveBeenCalled();
        expect(view.selectedB).not.toHaveBeenCalled();
        expect(view.hook.current().state.select.isPending).toBe(true);
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(fetch.mock.calls[1]?.[0]).toBe(fetch.mock.calls[0]?.[0]);
        await act(async () => {
          pendingB.resolve(
            outcome === "authorized"
              ? response()
              : Response.json({ message: null, provider: "searched" })
          );
          await tick();
        });
        expect(view.selectedA).not.toHaveBeenCalled();
        if (outcome === "authorized") {
          expect(view.selectedB).toHaveBeenCalledTimes(1);
          expect(view.selectedB.mock.calls[0]?.[0]).toEqual({
            kind: "message",
            url: message.url,
            label: null,
          });
          expect(view.hook.current().state.select.isSuccess).toBe(true);
        } else {
          expect(view.selectedB).not.toHaveBeenCalled();
          expect(view.hook.current().state.select.isError).toBe(true);
        }
      } finally {
        pendingA.resolve(response());
        pendingB.resolve(response());
        await view.close();
        fetch.mockRestore();
      }
    })
);

test("authorized selection succeeds and rejected selection retains errors and resets search", () =>
  withDom(async () => {
    const fetch = spyOn(globalThis, "fetch").mockResolvedValue(response());
    const view = await mount();
    const reset = spyOn(view.client, "resetQueries");
    try {
      await act(async () => {
        view.hook.current().actions.pick(message);
        await tick();
      });
      expect(view.selectedA.mock.calls[0]?.[0]).toEqual({
        kind: "message",
        url: message.url,
        label: null,
      });
      expect(view.hook.current().state.select.isSuccess).toBe(true);
      fetch.mockResolvedValue(
        Response.json({ message: null, provider: "searched" })
      );
      await act(async () => {
        view.hook.current().actions.pick(message);
        await tick();
      });
      expect(view.selectedA).toHaveBeenCalledTimes(1);
      expect(view.hook.current().state.select.isError).toBe(true);
      expect(reset).toHaveBeenCalledWith({
        queryKey: ["chat", "chws_a", "search", "todo-message-picker", "", "UA"],
        exact: true,
      });
    } finally {
      await view.close();
      fetch.mockRestore();
    }
  }));
