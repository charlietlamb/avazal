import { describe, expect, test } from "bun:test";
import type { OutboxUpdate } from "@avazal/schema/outbox";
import { makeOutboxFeed } from "@/mail/outbox-feed";

const event = (seq: number, payload: unknown) => ({
  seq,
  type: "x",
  payload,
  createdAt: new Date(0),
});

const outboxEvent = (seq: number, status: string) =>
  event(seq, {
    _tag: "outbox.updated",
    accountId: "macc_1",
    outboxId: "mout_1",
    status,
    sendAt: "1970-01-01T00:00:05.000Z",
    attempts: 1,
  });

const hint = (seq: number) => JSON.stringify({ accountId: "macc_1", seq });

const harness = (watching: boolean) => {
  const updates: OutboxUpdate[] = [];
  const fetched: number[] = [];
  const feed = makeOutboxFeed(
    { updated: (update) => updates.push(update), watching: () => watching },
    (_accountId, after) => {
      fetched.push(after);
      return Promise.resolve({
        events: [
          event(after + 1, { _tag: "message.synced" }),
          outboxEvent(after + 2, "sent"),
        ],
      });
    }
  );
  return { feed, fetched, updates };
};

describe("makeOutboxFeed", () => {
  test("reads outbox events after the last hint it saw for the account", async () => {
    const { feed, fetched, updates } = harness(true);
    await feed(hint(120));
    await feed(hint(124));
    await feed(hint(124));

    expect(fetched).toEqual([20, 120]);
    expect(
      updates.map(({ outboxId, status, sendAt }) => [
        String(outboxId),
        status,
        sendAt.getTime(),
      ])
    ).toEqual([
      ["mout_1", "sent", 5000],
      ["mout_1", "sent", 5000],
    ]);
  });

  test("looks back over coalesced hints the first time an account speaks", async () => {
    const { feed, fetched } = harness(true);
    await feed(hint(7));

    expect(fetched).toEqual([0]);
  });

  test("only follows the cursor while no send is being watched", async () => {
    const { feed, fetched } = harness(false);
    await feed(hint(3));
    await feed("not json");

    expect(fetched).toEqual([]);
  });
});
