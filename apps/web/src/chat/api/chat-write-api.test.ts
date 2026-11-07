import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { scheduleMessage } from "@/chat/api/chat-write-api";

const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
beforeEach(() => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
});
afterEach(() => {
  if (original) {
    Object.defineProperty(globalThis, "localStorage", original);
  } else {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("scheduleMessage posts the encoded schedule request", async () => {
  const bodies: unknown[] = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (url: RequestInfo | URL, init?: RequestInit) => {
        if (url === "/api/auth/get-session") {
          return Promise.resolve(Response.json({ user: { id: "actor-1" } }));
        }
        bodies.push(JSON.parse(String(init?.body)));
        return Promise.resolve(
          Response.json({
            id: "Q1",
            conversationId: "chcv_c",
            threadRootId: null,
            sendAt: "2026-11-05T09:30:00.000Z",
            content: { blocks: [] },
          })
        );
      },
      { preconnect: globalThis.fetch.preconnect }
    )
  );
  try {
    const content = {
      blocks: [
        {
          _tag: "Section" as const,
          inlines: [{ _tag: "Text" as const, text: "hi" }],
        },
      ],
    };
    await scheduleMessage(ConversationId.make("chcv_c"), {
      content,
      sendAt: new Date("2026-11-05T09:30:00.000Z"),
      threadRootId: ExternalId.make("1.2"),
    });
    expect(bodies).toEqual([
      {
        content,
        threadRootId: "1.2",
        broadcast: false,
        fileIds: [],
        sendAt: "2026-11-05T09:30:00.000Z",
      },
    ]);
  } finally {
    fetch.mockRestore();
  }
});
