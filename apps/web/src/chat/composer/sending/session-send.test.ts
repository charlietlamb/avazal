import { describe, expect, test } from "bun:test";
import type { RecordSentRequest } from "@avazal/schema/chat/api/write";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { DesktopCallRequest } from "@avazal/schema/desktop/desktop";
import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import { pendingId } from "@/chat/composer/outbox/outbox";
import { SentNotStored } from "@/chat/composer/sending/send-failure";
import { sendThroughSession } from "@/chat/composer/sending/session-send";

const UUID = "0b7f2c1e-5d3a-4c8e-9f10-2a3b4c5d6e7f";
const conversationId = ConversationId.make("chcv_1");

const entry = (overrides: Partial<OutboxEntry> = {}): OutboxEntry => ({
  id: pendingId(UUID),
  conversationId,
  workspaceId: ChatWorkspaceId.make("chws_1"),
  threadRootId: null,
  broadcast: false,
  files: [],
  createdAt: new Date("2026-11-04T10:00:00Z"),
  status: { _tag: "Sending" },
  content: {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          { _tag: "MemberMention", memberId: ExternalId.make("U0AUTUMN") },
          { _tag: "Text", text: " ping" },
        ],
      },
    ],
  },
  ...overrides,
});

const SLACK_COPY = { type: "message", ts: "1800000900.000100", user: "U1" };
const stored = { id: "1800000900.000100" } as unknown as ChatMessage;
const fromServer = { id: "server" } as unknown as ChatMessage;

const harness = (answer: (input: unknown) => Promise<unknown>) => {
  const asked: DesktopCallRequest["sendSlackMessage"][] = [];
  const recorded: RecordSentRequest[] = [];
  const serverSends: OutboxEntry[] = [];
  const send = sendThroughSession({
    call: (_channel, input) => {
      asked.push(input as DesktopCallRequest["sendSlackMessage"]);
      return answer(input);
    },
    target: () => ({ externalId: ExternalId.make("C1") }),
    record: (_conversationId, body) => {
      recorded.push(body);
      return Promise.resolve(stored);
    },
    send: (sent) => {
      serverSends.push(sent);
      return Promise.resolve(fromServer);
    },
  });
  return { send, asked, recorded, serverSends };
};

describe("sendThroughSession", () => {
  test("posts through the desktop's Slack session, then has the server read it back", async () => {
    const { send, asked, recorded, serverSends } = harness(() =>
      Promise.resolve({
        _tag: "Sent",
        messageId: "1800000900.000100",
        message: SLACK_COPY,
      })
    );
    expect(await send(entry({ threadRootId: ExternalId.make("1.1") }))).toBe(
      stored
    );
    expect(asked).toEqual([
      {
        workspaceId: "chws_1",
        conversationId: "C1",
        content: entry().content,
        threadRootId: "1.1",
        broadcast: false,
        clientMessageId: UUID,
      } as unknown as DesktopCallRequest["sendSlackMessage"],
    ]);
    expect(recorded).toEqual([{ message: SLACK_COPY }]);
    expect(serverSends).toEqual([]);
  });

  test("when Slack accepted the post but Avazal couldn't store it, it is delivered, not resent", async () => {
    const serverSends: OutboxEntry[] = [];
    const send = sendThroughSession({
      call: () =>
        Promise.resolve({ _tag: "Sent", messageId: "1", message: SLACK_COPY }),
      target: () => ({ externalId: ExternalId.make("C1") }),
      record: () => Promise.reject(new Error("Not Found")),
      send: (sent) => {
        serverSends.push(sent);
        return Promise.resolve(fromServer);
      },
    });
    await expect(send(entry())).rejects.toBeInstanceOf(SentNotStored);
    expect(serverSends).toEqual([]);
  });

  test("when the session didn't post, the server sends instead", async () => {
    const { send, recorded, serverSends } = harness(() =>
      Promise.resolve({ _tag: "NotSent", reason: "no Slack session" })
    );
    expect(await send(entry())).toBe(fromServer);
    expect(recorded).toEqual([]);
    expect(serverSends.length).toBe(1);
  });

  test("when Slack may have posted, nothing else is tried so it can't post twice", async () => {
    const { send, recorded, serverSends } = harness(() =>
      Promise.resolve({ _tag: "Unknown", reason: "http_0" })
    );
    await expect(send(entry())).rejects.toThrow();
    expect(recorded).toEqual([]);
    expect(serverSends).toEqual([]);
  });

  test("an answer the app can't read is treated as maybe posted", async () => {
    const { send, serverSends } = harness(() => Promise.resolve({ ok: 1 }));
    await expect(send(entry())).rejects.toThrow();
    expect(serverSends).toEqual([]);
  });

  test("a desktop app without the session sender falls back to the server", async () => {
    const { send, serverSends } = harness(() =>
      Promise.reject(new Error("No handler registered"))
    );
    expect(await send(entry())).toBe(fromServer);
    expect(serverSends.length).toBe(1);
  });

  test("messages with files, unknown conversations and the browser use the server", async () => {
    const withFiles = harness(() =>
      Promise.resolve({ _tag: "Sent", messageId: "1", message: SLACK_COPY })
    );
    await withFiles.send(entry({ files: [{ fileId: "F1" } as never] }));
    expect([withFiles.asked.length, withFiles.serverSends.length]).toEqual([
      0, 1,
    ]);

    const serverSends: OutboxEntry[] = [];
    const ports = {
      record: () => Promise.resolve(stored),
      send: (sent: OutboxEntry) => {
        serverSends.push(sent);
        return Promise.resolve(fromServer);
      },
    };
    await sendThroughSession({ ...ports, call: undefined, target: () => null })(
      entry()
    );
    await sendThroughSession({
      ...ports,
      call: () =>
        Promise.resolve({ _tag: "Sent", messageId: "1", message: SLACK_COPY }),
      target: () => null,
    })(entry());
    expect(serverSends.length).toBe(2);
  });
});
