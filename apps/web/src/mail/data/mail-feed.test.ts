import { describe, expect, test } from "bun:test";
import type { OutboxUpdate } from "@avazal/schema/mail/sending/outbox";
import { type ActionFailed, makeMailFeed } from "@/mail/data/mail-feed";

const event = (seq: number, payload: unknown) => ({
  seq,
  type: "x",
  payload,
  createdAt: new Date(0),
});

const outboxEvent = (seq: number, outboxId: string) =>
  event(seq, {
    _tag: "outbox.updated",
    accountId: "macc_1",
    outboxId,
    status: "sent",
    sendAt: "1970-01-01T00:00:05.000Z",
    attempts: 1,
  });

const hint = (seq: number) => JSON.stringify({ accountId: "macc_1", seq });

const harness = (watching: boolean, page = 2) => {
  const log = Array.from({ length: 130 }, (_, index) =>
    index % 5 === 4
      ? outboxEvent(index + 1, `mout_${index + 1}`)
      : event(index + 1, { _tag: "message.synced" })
  );
  const updates: OutboxUpdate[] = [];
  const failures: ActionFailed[] = [];
  const fetched: number[] = [];
  const failing = { next: 0 };
  const feed = makeMailFeed(
    {
      failed: (failure) => failures.push(failure),
      updated: (update) => updates.push(update),
      watching: () => watching,
    },
    (_accountId, after) => {
      fetched.push(after);
      if (failing.next > 0) {
        failing.next -= 1;
        return Promise.reject(new Error("502"));
      }
      return Promise.resolve({
        events: log.filter((row) => row.seq > after).slice(0, page),
      });
    }
  );
  const sent = () => updates.map(({ outboxId }) => String(outboxId));
  return {
    feed: feed.hint,
    resume: feed.resume,
    fetched,
    sent,
    failing,
    failures,
    log,
  };
};

describe("makeMailFeed", () => {
  test("pages through every event up to the hinted seq", async () => {
    const { feed, fetched, sent } = harness(true);
    await feed(hint(8));
    await feed(hint(12));
    await feed(hint(12));

    expect(fetched).toEqual([0, 2, 4, 6, 8, 10]);
    expect(sent()).toEqual(["mout_5", "mout_10"]);
  });

  test("looks back over coalesced hints the first time an account speaks", async () => {
    const { feed, fetched, sent } = harness(true, 500);
    await feed(hint(107));

    expect(fetched).toEqual([7]);
    expect(sent().slice(0, 2)).toEqual(["mout_10", "mout_15"]);
  });

  test("retries events a failed fetch missed on the next hint", async () => {
    const { feed, fetched, sent, failing } = harness(true);
    failing.next = 1;
    await expect(feed(hint(10))).rejects.toThrow("502");
    await feed(hint(11));

    expect(fetched).toEqual([0, 0, 2, 4, 6, 8, 10]);
    expect(sent()).toEqual(["mout_5", "mout_10"]);
  });

  test("reads hints for one account one at a time", async () => {
    const { feed, fetched, sent } = harness(true);
    await Promise.all([feed(hint(4)), feed(hint(4))]);

    expect(fetched).toEqual([0, 2]);
    expect(sent()).toEqual([]);
  });

  test("hands a rejected thread action to the listener", async () => {
    const { feed, failures, log } = harness(true, 500);
    log.push(
      event(131, {
        _tag: "thread.action_failed",
        accountId: "macc_1",
        threadId: "mthr_1",
        action: "archive",
      })
    );
    await feed(hint(131));

    expect(failures).toEqual([
      { _tag: "thread.action_failed", threadId: "mthr_1", action: "archive" },
    ]);
  });

  test("resume delivers the update a failed catch-up missed", async () => {
    const { feed, resume, sent, failing } = harness(true);
    failing.next = 1;
    await expect(feed(hint(10))).rejects.toThrow("502");
    await resume();

    expect(sent().slice(0, 2)).toEqual(["mout_5", "mout_10"]);
  });

  test("resume reads past a stale cursor until a page comes back empty", async () => {
    const { feed, resume, fetched, sent } = harness(true);
    await feed(hint(4));
    await resume();

    expect(fetched.slice(0, 3)).toEqual([0, 2, 4]);
    expect(fetched.at(-1)).toBe(130);
    expect(sent()).toHaveLength(26);
  });

  test("resume reads nothing while no send is being watched", async () => {
    const { feed, resume, fetched } = harness(false);
    await feed(hint(3));
    await resume();

    expect(fetched).toEqual([]);
  });

  test("only follows the cursor while no send is being watched", async () => {
    const { feed, fetched } = harness(false);
    await feed(hint(3));
    await feed("not json");

    expect(fetched).toEqual([]);
  });
});
