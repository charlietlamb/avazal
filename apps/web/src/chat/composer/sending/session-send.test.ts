import { describe, expect, test } from "bun:test";
import type { RecordSentRequest } from "@avazal/schema/chat/api/write";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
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
const sentAnswer = (messageId: string) => ({
  _tag: "Success",
  value: { messageId, message: SLACK_COPY },
});
const failedAnswer = (tag: string, reason: string) => ({
  _tag: "Failure",
  cause: { _tag: "Fail", error: { _tag: tag, reason } },
});
const stored = { id: "1800000900.000100" } as unknown as ChatMessage;
const fromServer = { id: "server" } as unknown as ChatMessage;

const harness = (answer: (input: unknown) => Promise<unknown>) => {
  const asked: unknown[] = [];
  const recorded: RecordSentRequest[] = [];
  const serverSends: OutboxEntry[] = [];
  const steps: string[] = [];
  const sendVia = sendThroughSession({
    call: (_channel, input) => {
      asked.push(input);
      return answer(input);
    },
    target: () => ({ externalId: ExternalId.make("C1") }),
    record: (_conversationId, body) => {
      steps.push("record");
      recorded.push(body);
      return Promise.resolve(stored);
    },
    send: (sent) => {
      serverSends.push(sent);
      return Promise.resolve(fromServer);
    },
  });
  const send = (sent: OutboxEntry) =>
    sendVia(sent, () => steps.push("delivered"));
  return { send, asked, recorded, serverSends, steps };
};

const unused = () => undefined;

describe("sendThroughSession", () => {
  test("posts through the desktop's Slack session, then has the server read it back", async () => {
    const { send, asked, recorded, serverSends } = harness(() =>
      Promise.resolve(sentAnswer("1800000900.000100"))
    );
    expect(await send(entry({ threadRootId: ExternalId.make("1.1") }))).toBe(
      stored
    );
    expect(asked).toEqual([
      {
        _tag: "SendMessage",
        workspaceId: "chws_1",
        conversationId: "C1",
        content: entry().content,
        threadRootId: "1.1",
        broadcast: false,
        clientMessageId: UUID,
      },
    ]);
    expect(recorded).toEqual([{ message: SLACK_COPY }]);
    expect(serverSends).toEqual([]);
  });

  test("shows as delivered once Slack accepts the post, without waiting for Avazal to store it", async () => {
    let delivered = false;
    const send = sendThroughSession({
      call: () => Promise.resolve(sentAnswer("1")),
      target: () => ({ externalId: ExternalId.make("C1") }),
      record: () => new Promise<ChatMessage>(unused),
      send: () => Promise.resolve(fromServer),
    });
    send(entry(), () => {
      delivered = true;
    });
    await Bun.sleep(0);
    expect(delivered).toBe(true);
  });

  test("when Slack accepted the post but Avazal couldn't store it, it is delivered, not resent", async () => {
    const serverSends: OutboxEntry[] = [];
    const send = sendThroughSession({
      call: () => Promise.resolve(sentAnswer("1")),
      target: () => ({ externalId: ExternalId.make("C1") }),
      record: () => Promise.reject(new Error("Not Found")),
      send: (sent) => {
        serverSends.push(sent);
        return Promise.resolve(fromServer);
      },
    });
    await expect(send(entry(), unused)).rejects.toBeInstanceOf(SentNotStored);
    expect(serverSends).toEqual([]);
  });

  test("when the session didn't post, the server sends instead", async () => {
    const { send, recorded, serverSends, steps } = harness(() =>
      Promise.resolve(failedAnswer("SlackNotDone", "no Slack session"))
    );
    expect(await send(entry())).toBe(fromServer);
    expect(recorded).toEqual([]);
    expect(serverSends.length).toBe(1);
    expect(steps).toEqual([]);
  });

  test("when Slack may have posted, nothing else is tried so it can't post twice", async () => {
    const { send, recorded, serverSends, steps } = harness(() =>
      Promise.resolve(failedAnswer("SlackUnconfirmed", "http_0"))
    );
    await expect(send(entry())).rejects.toThrow();
    expect(recorded).toEqual([]);
    expect(serverSends).toEqual([]);
    expect(steps).toEqual([]);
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
    const withFiles = harness(() => Promise.resolve(sentAnswer("1")));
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
      entry(),
      unused
    );
    await sendThroughSession({
      ...ports,
      call: () => Promise.resolve(sentAnswer("1")),
      target: () => null,
    })(entry(), unused);
    expect(serverSends.length).toBe(2);
  });
});
