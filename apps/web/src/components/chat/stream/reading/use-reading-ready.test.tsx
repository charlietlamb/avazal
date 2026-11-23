import { expect, spyOn, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  dehydrate,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act } from "react";
import { chatKeys } from "@/chat/data/chat-keys";
import { useReadingReady } from "@/components/chat/stream/reading/use-reading-ready";
import { fixtureConversation } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { hydrateQueries } from "@/data/device-cache/persist";
import { renderHook, withDom } from "@/testing/render-hook";

const board = chatBoard(new Date("2026-10-21T10:15:00Z"));
const entry = board.conversations.find(
  (candidate) => candidate.fields.kind === "channel"
);
if (entry === undefined) {
  throw new Error("The board has a channel.");
}
const conversation = fixtureConversation(entry);
const key = chatKeys.messages(conversation.workspaceId, conversation.id);
const page: MessagePage = {
  conversation,
  messages: [],
  members: [],
  readCursor: null,
  hasOlder: false,
  hasNewer: false,
  backfilling: false,
  historyCut: false,
};

const clientForTest = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  });

const restore = async (client: QueryClient) => {
  const source = clientForTest();
  source.setQueryData(key, page);
  const queries = dehydrate(source).queries;
  await hydrateQueries(
    client,
    queries,
    new Set(queries.map((query) => query.queryHash))
  );
  source.clear();
};

const probeFor = (client: QueryClient, targetMessage?: string) =>
  renderHook(
    () => useReadingReady(conversation, targetMessage),
    (children) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
  );

test("reading waits for an authoritative cursor even when restored messages are fresh", () =>
  withDom(async () => {
    const client = clientForTest();
    await restore(client);
    let finish: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const fetch = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(() => pending, { preconnect: globalThis.fetch.preconnect })
    );
    const probe = await probeFor(client);
    try {
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(probe.current()).toBe(false);
      await act(() => {
        client.setQueryData(key, { ...page, hasOlder: true });
      });
      expect(probe.current()).toBe(false);
      const readCursor = {
        conversationId: conversation.id,
        messageId: ExternalId.make("1800000001.000100"),
        at: new Date("2026-10-21T10:15:00Z"),
      };
      await act(async () => {
        finish(Response.json({ ...page, readCursor }));
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
      expect(probe.current()).toBe(true);
      expect(client.getQueryData<MessagePage>(key)?.readCursor).toEqual(
        readCursor
      );
      await probe.rerender();
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      await probe.unmount();
      client.clear();
      fetch.mockRestore();
    }
  }));

test("a fixture stream without a cached server query does not fetch", () =>
  withDom(async () => {
    const client = clientForTest();
    const fetch = spyOn(globalThis, "fetch");
    const probe = await probeFor(client);
    try {
      expect(probe.current()).toBe(true);
      await probe.rerender();
      expect(probe.current()).toBe(true);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      await probe.unmount();
      client.clear();
      fetch.mockRestore();
    }
  }));

test("reading shares the screen's in-flight message reconciliation", () =>
  withDom(async () => {
    const client = clientForTest();
    await restore(client);
    let finish: (value: MessagePage) => void = () => undefined;
    const pending = client.fetchQuery({
      queryKey: key,
      staleTime: 0,
      queryFn: () =>
        new Promise<MessagePage>((resolve) => {
          finish = resolve;
        }),
    });
    const fetch = spyOn(globalThis, "fetch");
    const probe = await probeFor(client);
    try {
      expect(probe.current()).toBe(false);
      await act(async () => {
        finish(page);
        await pending;
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
      expect(probe.current()).toBe(true);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      await probe.unmount();
      client.clear();
      fetch.mockRestore();
    }
  }));

test("warm channel mounts do not refetch or pause reading during later reconciliation", () =>
  withDom(async () => {
    const client = clientForTest();
    client.setQueryData(key, page);
    const fetch = spyOn(globalThis, "fetch");
    const probe = await probeFor(client);
    try {
      expect(probe.current()).toBe(true);
      let finish: (value: MessagePage) => void = () => undefined;
      const pending = client.fetchQuery({
        queryKey: key,
        staleTime: 0,
        queryFn: () =>
          new Promise<MessagePage>((resolve) => {
            finish = resolve;
          }),
      });
      await probe.rerender();
      expect(probe.current()).toBe(true);
      await act(async () => {
        finish(page);
        await pending;
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
      await probe.unmount();
      const reopened = await probeFor(client);
      expect(reopened.current()).toBe(true);
      expect(fetch).not.toHaveBeenCalled();
      await reopened.unmount();
    } finally {
      client.clear();
      fetch.mockRestore();
    }
  }));

test("an anchored stream reconciles only its restored anchored query", () =>
  withDom(async () => {
    const anchor = ExternalId.make("1800000001.000100");
    const anchoredKey = chatKeys.messages(
      conversation.workspaceId,
      conversation.id,
      anchor
    );
    const source = clientForTest();
    source.setQueryData(anchoredKey, page);
    const client = clientForTest();
    const queries = dehydrate(source).queries;
    await hydrateQueries(
      client,
      queries,
      new Set(queries.map((query) => query.queryHash))
    );
    let finish: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const fetch = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(() => pending, { preconnect: globalThis.fetch.preconnect })
    );
    const probe = await probeFor(client, anchor);
    try {
      expect(probe.current()).toBe(false);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(String(fetch.mock.calls[0]?.[0])).toContain(`around=${anchor}`);
      expect(client.getQueryData(key)).toBeUndefined();
      await act(async () => {
        finish(Response.json(page));
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
      expect(probe.current()).toBe(true);
      expect(client.getQueryData(anchoredKey)).toEqual(page);
      expect(client.getQueryData(key)).toBeUndefined();
    } finally {
      await probe.unmount();
      source.clear();
      client.clear();
      fetch.mockRestore();
    }
  }));
