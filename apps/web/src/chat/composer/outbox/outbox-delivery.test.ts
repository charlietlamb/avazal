import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  createOutbox,
  type OutboxEntry,
  pendingId,
  pendingMessage,
} from "@/chat/composer/outbox/outbox";
import {
  createOutboxDelivery,
  resendOnReconnect,
} from "@/chat/composer/outbox/outbox-delivery";
import type { SendFailureStatus } from "@/chat/composer/sending/send-failure";

const me = ExternalId.make("U0CHARLIE");

const entry = (id: string): OutboxEntry => ({
  id: pendingId(id),
  conversationId: ConversationId.make("chcv_design"),
  workspaceId: ChatWorkspaceId.make("chws_board"),
  threadRootId: null,
  broadcast: false,
  content: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: id }] }],
  },
  files: [],
  createdAt: new Date("2026-10-25T11:05:00Z"),
  status: { _tag: "Sending" },
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const harness = (
  failWith: unknown = null,
  failure: SendFailureStatus = { _tag: "Unconfirmed" }
) => {
  const outbox = createOutbox();
  const sent: string[] = [];
  const landed: string[] = [];
  const reconnects: string[] = [];
  const network = { online: true };
  const clock = { now: new Date("2026-10-25T11:05:00Z") };
  const delivery = createOutboxDelivery({
    outbox,
    isOnline: () => network.online,
    now: () => clock.now,
    classify: () => failure,
    needsReconnect: () => {
      reconnects.push("workspaces");
    },
    landed: (delivered) => {
      landed.push(delivered.id);
      outbox.remove(delivered.id);
    },
    send: (queued): Promise<ChatMessage> => {
      sent.push(queued.id);
      return failWith === null
        ? Promise.resolve(pendingMessage(queued, me))
        : Promise.reject(failWith);
    },
  });
  const queue = (id: string) => delivery.queue(entry(id));
  const advance = (ms: number) => {
    clock.now = new Date(clock.now.getTime() + ms);
  };
  return {
    advance,
    delivery,
    landed,
    network,
    outbox,
    queue,
    reconnects,
    sent,
  };
};

const statusOf = (
  entries: readonly OutboxEntry[],
  id: string
): string | undefined =>
  entries.find((queued) => queued.id === pendingId(id))?.status._tag;

describe("outbox delivery", () => {
  test("waits without sending while offline", () => {
    const { network, outbox, queue, sent } = harness();
    network.online = false;
    queue("a");
    expect(sent).toEqual([]);
    expect(statusOf(outbox.entries(), "a")).toBe("Waiting");
  });

  test("a queued message deleted before reconnecting is never sent", async () => {
    const { delivery, network, outbox, queue, sent } = harness();
    const browser = new EventTarget();
    const stop = resendOnReconnect(browser, delivery.resendQueued);
    network.online = false;
    queue("kept");
    queue("deleted");
    outbox.remove(pendingId("deleted"));
    network.online = true;
    browser.dispatchEvent(new Event("online"));
    await flush();
    stop();
    expect(sent).toEqual([pendingId("kept")]);
    expect(outbox.entries()).toEqual([]);
  });

  test("resends each queued message once, however often the connection returns", async () => {
    const { delivery, landed, network, queue, sent } = harness();
    network.online = false;
    queue("a");
    network.online = true;
    delivery.resendQueued();
    delivery.resendQueued();
    await flush();
    expect(sent).toEqual([pendingId("a")]);
    expect(landed).toEqual([pendingId("a")]);
  });

  test("stops listening for reconnects once cleaned up", async () => {
    const { delivery, network, queue, sent } = harness();
    const browser = new EventTarget();
    const stop = resendOnReconnect(browser, delivery.resendQueued);
    network.online = false;
    queue("a");
    stop();
    network.online = true;
    browser.dispatchEvent(new Event("online"));
    await flush();
    expect(sent).toEqual([]);
  });

  test("a failed send takes the classified status", async () => {
    const { outbox, queue } = harness(new Error("timeout"));
    queue("a");
    await flush();
    expect(statusOf(outbox.entries(), "a")).toBe("Unconfirmed");
  });

  test("a send that needs a reconnect asks the workspace to show it", async () => {
    const { outbox, queue, reconnects } = harness(new Error("revoked"), {
      _tag: "Reconnect",
      reason: "Reconnect Slack to keep going",
    });
    queue("a");
    await flush();
    expect(statusOf(outbox.entries(), "a")).toBe("Reconnect");
    expect(reconnects).toEqual(["workspaces"]);
  });

  test("other failures leave the workspace alone", async () => {
    const { queue, reconnects } = harness(new Error("timeout"));
    queue("a");
    await flush();
    expect(reconnects).toEqual([]);
  });
});

test("an unknown send outcome cannot be sent again", async () => {
  const { delivery, queue, outbox, sent } = harness(new Error("lost response"));
  queue("a");
  await flush();
  const queued = outbox.entries()[0];
  if (!queued) {
    throw new Error("pending message missing");
  }
  delivery.deliver(queued);
  await flush();
  expect(sent).toEqual([pendingId("a")]);
});

test("retrying a message that is still sending does not send it twice", async () => {
  const outbox = createOutbox();
  const sent: string[] = [];
  const delivery = createOutboxDelivery({
    outbox,
    isOnline: () => true,
    now: () => new Date("2026-10-25T11:05:00Z"),
    classify: () => ({ _tag: "Unconfirmed" }),
    needsReconnect: () => undefined,
    landed: () => undefined,
    send: (queued) => {
      sent.push(queued.id);
      return new Promise<ChatMessage>(() => undefined);
    },
  });
  delivery.queue(entry("a"));
  const queued = outbox.entries()[0];
  if (!queued) {
    throw new Error("pending message missing");
  }
  delivery.deliver(queued);
  delivery.deliver(queued);
  await flush();
  expect(sent).toEqual([pendingId("a")]);
});

test("a message Slack accepted shows as delivered while Avazal stores it, and is never resent", async () => {
  const outbox = createOutbox();
  const sent: string[] = [];
  const delivery = createOutboxDelivery({
    outbox,
    isOnline: () => true,
    now: () => new Date("2026-10-25T11:05:00Z"),
    classify: () => ({ _tag: "Unconfirmed" }),
    needsReconnect: () => undefined,
    landed: () => undefined,
    send: (queued, delivered) => {
      sent.push(queued.id);
      delivered();
      return new Promise<ChatMessage>(() => undefined);
    },
  });
  delivery.queue(entry("a"));
  await flush();
  expect(statusOf(outbox.entries(), "a")).toBe("Delivered");
  const queued = outbox.entries()[0];
  if (!queued) {
    throw new Error("pending message missing");
  }
  delivery.deliver(queued);
  expect(sent).toEqual([pendingId("a")]);
});

describe("messages queued while offline", () => {
  test("send on reconnect within five minutes", async () => {
    const { advance, delivery, network, queue, sent } = harness();
    network.online = false;
    queue("a");
    advance(4 * 60_000);
    network.online = true;
    delivery.resendQueued();
    await flush();
    expect(sent).toEqual([pendingId("a")]);
  });

  test("wait for a manual retry after more than five minutes offline", async () => {
    const { advance, delivery, network, outbox, queue, sent } = harness();
    network.online = false;
    queue("a");
    advance(5 * 60_000 + 1);
    network.online = true;
    delivery.resendQueued();
    await flush();
    expect(sent).toEqual([]);
    expect(statusOf(outbox.entries(), "a")).toBe("Failed");
    const held = outbox.entries()[0];
    if (!held) {
      throw new Error("pending message missing");
    }
    delivery.deliver(held);
    await flush();
    expect(sent).toEqual([pendingId("a")]);
  });
});
