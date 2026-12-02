import { beforeEach, describe, expect, test } from "bun:test";
import type { OutboxUpdate } from "@avazal/schema/mail/sending/outbox";
import { QueryClient } from "@tanstack/react-query";
import {
  forgetResumes,
  resumeRestored,
  savedResumes,
} from "@/data/device-cache/resume-points";
import { type ActionFailed, makeMailFeed } from "@/mail/data/mail-feed";
import type { MailScope } from "@/mail/data/mail-queries";

const ACCOUNT = "macc_1";

const event = (seq: number, payload: Record<string, unknown>) => ({
  seq,
  type: String(payload._tag),
  payload: { accountId: ACCOUNT, ...payload },
  createdAt: new Date(0),
});

const changed = (seq: number, threadId: string) =>
  event(seq, { _tag: "thread.changed", threadId });

const synced = (seq: number, threadId?: string) =>
  event(seq, { _tag: "message.synced", messageId: `mmsg_${seq}`, threadId });

const sent = (seq: number) =>
  event(seq, {
    _tag: "outbox.updated",
    outboxId: `mout_${seq}`,
    status: "sent",
    sendAt: "1970-01-01T00:00:05.000Z",
    attempts: 1,
  });

const hint = (seq: number) => JSON.stringify({ accountId: ACCOUNT, seq });

const restore = (through: Record<string, number>) =>
  resumeRestored(new QueryClient(), [
    { scope: "mail", since: 1, through, hashes: [] },
  ]);

const tracked = () => savedResumes([]).find(({ scope }) => scope === "mail");

const harness = (log: ReturnType<typeof event>[], page = 500) => {
  const refreshes: MailScope[] = [];
  const reads: number[] = [];
  const updates: OutboxUpdate[] = [];
  const failures: ActionFailed[] = [];
  const failing = { next: 0 };
  let heads = 0;
  const feed = makeMailFeed({
    fetchHeads: () => {
      heads += 1;
      return Promise.resolve({
        asked: 0,
        heads: { [ACCOUNT]: log.at(-1)?.seq ?? 0 },
      });
    },
    fetchEvents: (_accountId, after) => {
      reads.push(after);
      if (failing.next > 0) {
        failing.next -= 1;
        return Promise.reject(new Error("502"));
      }
      return Promise.resolve({
        events: log.filter((row) => row.seq > after).slice(0, page),
      });
    },
    listener: {
      failed: (failure) => failures.push(failure),
      updated: (update) => updates.push(update),
    },
    refresh: (_olderThan, scope) => refreshes.push(scope),
  });
  return {
    feed,
    refreshes,
    reads,
    failing,
    failures,
    heads: () => heads,
    sends: () => updates.map(({ outboxId }) => String(outboxId)),
  };
};

const threads = (scope: MailScope | undefined) =>
  scope === "all" || scope === undefined ? scope : [...scope].sort();

beforeEach(forgetResumes);

describe("makeMailFeed", () => {
  test("a reload with nothing new since the save refetches nothing", async () => {
    restore({ [ACCOUNT]: 2 });
    const { feed, refreshes, reads, heads } = harness([
      changed(1, "mthr_a"),
      changed(2, "mthr_b"),
    ]);
    await feed.open();

    expect([heads(), reads, refreshes]).toEqual([1, [], []]);
    expect(tracked()?.through).toEqual({ [ACCOUNT]: 2 });
  });

  test("a reload refetches only the threads that changed since the save", async () => {
    restore({ [ACCOUNT]: 1 });
    const { feed, refreshes, reads } = harness([
      changed(1, "mthr_a"),
      changed(2, "mthr_b"),
      synced(3, "mthr_c"),
      sent(4),
    ]);
    await feed.open();

    expect(reads).toEqual([1]);
    expect(refreshes.map(threads)).toEqual([["mthr_b", "mthr_c"]]);
    expect(tracked()?.through).toEqual({ [ACCOUNT]: 4 });
  });

  test("pages through a long gap before refreshing", async () => {
    restore({ [ACCOUNT]: 0 });
    const { feed, refreshes, reads } = harness(
      [changed(1, "mthr_a"), changed(2, "mthr_b"), changed(3, "mthr_c")],
      2
    );
    await feed.open();

    expect(reads).toEqual([0, 2]);
    expect(refreshes.map(threads)).toEqual([["mthr_a", "mthr_b", "mthr_c"]]);
  });

  test("refetches everything when the log no longer reaches back to the save", async () => {
    restore({ [ACCOUNT]: 1 });
    const { feed, refreshes } = harness([changed(5, "mthr_a")]);
    await feed.open();

    expect(refreshes).toEqual(["all"]);
    expect(tracked()?.through).toEqual({ [ACCOUNT]: 5 });
  });

  test("refetches everything for a change that does not name its thread", async () => {
    restore({ [ACCOUNT]: 0 });
    const { feed, refreshes } = harness([synced(1)]);
    await feed.open();

    expect(refreshes).toEqual(["all"]);
  });

  test("refetches everything when a mailbox was added since the save", async () => {
    restore({ macc_gone: 3 });
    const { feed, refreshes } = harness([changed(1, "mthr_a")]);
    await feed.open();

    expect(refreshes).toEqual(["all"]);
    expect(tracked()?.through).toEqual({ [ACCOUNT]: 1 });
  });

  test("without a saved position it refetches everything and starts from the head", async () => {
    const { feed, refreshes, reads } = harness([changed(7, "mthr_a")]);
    await feed.open();

    expect([refreshes, reads]).toEqual([["all"], []]);
    expect(tracked()?.through).toEqual({ [ACCOUNT]: 7 });
  });

  test("a hint refetches only the threads its events touch", async () => {
    const log = [changed(1, "mthr_a")];
    const { feed, refreshes, sends } = harness(log);
    await feed.open();
    log.push(changed(2, "mthr_b"), sent(3));
    await feed.hint(hint(3));
    await feed.hint(hint(3));

    expect(refreshes.map(threads)).toEqual(["all", ["mthr_b"]]);
    expect(sends()).toEqual(["mout_3"]);
  });

  test("a change naming no thread refreshes the lists but no thread", async () => {
    const log = [changed(1, "mthr_a")];
    const { feed, refreshes } = harness(log);
    await feed.open();
    log.push(sent(2));
    await feed.hint(hint(2));

    expect(refreshes.map(threads)).toEqual(["all", []]);
  });

  test("a failed read keeps its position so the retry misses nothing", async () => {
    const log = [changed(1, "mthr_a")];
    const { feed, refreshes, failing } = harness(log);
    await feed.open();
    log.push(changed(2, "mthr_b"));
    failing.next = 1;
    await expect(feed.hint(hint(2))).rejects.toThrow("502");
    log.push(changed(3, "mthr_c"));
    await feed.open();

    expect(refreshes.map(threads)).toEqual(["all", ["mthr_b", "mthr_c"]]);
  });

  test("hands a rejected thread action to the listener", async () => {
    const log = [changed(1, "mthr_a")];
    const { feed, failures } = harness(log);
    await feed.open();
    log.push(
      event(2, {
        _tag: "thread.action_failed",
        threadId: "mthr_1",
        action: "archive",
      })
    );
    await feed.hint(hint(2));

    expect(failures).toEqual([
      { _tag: "thread.action_failed", threadId: "mthr_1", action: "archive" },
    ]);
  });

  test("reopening after a close catches up from where the feed stopped", async () => {
    const log = [changed(1, "mthr_a")];
    const { feed, refreshes, reads } = harness(log);
    await feed.open();
    feed.close();
    log.push(changed(2, "mthr_b"));
    await feed.open();

    expect(reads).toEqual([1]);
    expect(refreshes.map(threads)).toEqual(["all", ["mthr_b"]]);
    expect(tracked()?.through).toEqual({ [ACCOUNT]: 2 });
  });
});

describe("reconnect across mailboxes", () => {
  test("bounds concurrent reads, pages each mailbox serially, and delivers in head order", async () => {
    const accounts = ["macc_a", "macc_b", "macc_c", "macc_d"];
    const reads: string[] = [];
    const updates: string[] = [];
    const release = Promise.withResolvers<void>();
    const laterRead = Promise.withResolvers<void>();
    let active = 0;
    let peak = 0;
    restore(Object.fromEntries(accounts.map((id) => [id, 0])));
    const feed = makeMailFeed({
      fetchHeads: () =>
        Promise.resolve({
          asked: 0,
          heads: Object.fromEntries(accounts.map((id) => [id, 2])),
        }),
      fetchEvents: async (id, after) => {
        reads.push(`${id}:${after}`);
        active += 1;
        peak = Math.max(peak, active);
        if (id === "macc_d") {
          laterRead.resolve();
        }
        if (after === 0 && id !== "macc_c" && id !== "macc_d") {
          await release.promise;
        }
        active -= 1;
        const row = sent(after + 1);
        return {
          events: [
            {
              ...row,
              payload: { ...row.payload, outboxId: `mout_${id}_${row.seq}` },
            },
          ],
        };
      },
      listener: {
        failed: () => undefined,
        updated: ({ outboxId }) => updates.push(outboxId),
      },
      refresh: () => undefined,
    });

    const opening = feed.open();
    await laterRead.promise;
    expect(reads).toEqual([
      "macc_a:0",
      "macc_b:0",
      "macc_c:0",
      "macc_c:1",
      "macc_d:0",
    ]);
    expect(updates).toEqual([]);
    release.resolve();
    await opening;
    expect(peak).toBe(3);
    expect(updates).toEqual(
      accounts.flatMap((id) => [`mout_${id}_1`, `mout_${id}_2`])
    );
    expect(tracked()?.through).toEqual(
      Object.fromEntries(accounts.map((id) => [id, 2]))
    );
  });

  test("retries from the saved cursors after a later page fails", async () => {
    const before = { [ACCOUNT]: 0, macc_b: 0 };
    restore(before);
    const reads: string[] = [];
    const updates: string[] = [];
    const refreshes: MailScope[] = [];
    let fail = true;
    const feed = makeMailFeed({
      fetchHeads: () =>
        Promise.resolve({ asked: 0, heads: { [ACCOUNT]: 2, macc_b: 3 } }),
      fetchEvents: (id, after) => {
        reads.push(`${id}:${after}`);
        if (id === ACCOUNT && after === 1 && fail) {
          return Promise.reject(new Error("502"));
        }
        const seq = id === ACCOUNT ? after + 1 : 3;
        return Promise.resolve({ events: [sent(seq)] });
      },
      listener: {
        failed: () => undefined,
        updated: ({ outboxId }) => updates.push(outboxId),
      },
      refresh: (_olderThan, scope) => refreshes.push(scope),
    });

    await expect(feed.open()).rejects.toThrow("502");
    expect(updates).toEqual(["mout_1"]);
    expect(refreshes).toEqual([]);
    fail = false;
    await feed.open();
    expect(reads.filter((request) => request.endsWith(":0"))).toEqual([
      `${ACCOUNT}:0`,
      "macc_b:0",
      `${ACCOUNT}:0`,
      "macc_b:0",
    ]);
    expect(updates).toEqual(["mout_1", "mout_1", "mout_2", "mout_3"]);
    expect(tracked()?.through).toEqual({ [ACCOUNT]: 2, macc_b: 3 });
  });

  test("closing aborts active reads and drops queued hints even after reopening", async () => {
    restore({ [ACCOUNT]: 0, macc_b: 0 });
    const started = Promise.withResolvers<void>();
    const updates: string[] = [];
    const signals: AbortSignal[] = [];
    const refreshes: MailScope[] = [];
    const feed = makeMailFeed({
      fetchHeads: () =>
        Promise.resolve({ asked: 0, heads: { [ACCOUNT]: 1, macc_b: 1 } }),
      fetchEvents: (_id, _after, signal) => {
        signals.push(signal);
        if (signals.length > 2) {
          return Promise.resolve({ events: [sent(1)] });
        }
        if (signals.length === 2) {
          started.resolve();
        }
        return new Promise((resolve) =>
          signal.addEventListener(
            "abort",
            () => resolve({ events: [sent(1)] }),
            { once: true }
          )
        );
      },
      listener: {
        failed: () => undefined,
        updated: ({ outboxId }) => updates.push(outboxId),
      },
      refresh: (_olderThan, scope) => refreshes.push(scope),
    });

    const opening = feed.open();
    await started.promise;
    const queuedHint = feed.hint(hint(2));
    feed.close();
    const reopening = feed.open();
    await Promise.all([opening, queuedHint]);
    await reopening;

    expect(signals.map(({ aborted }) => aborted)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(updates).toEqual(["mout_1", "mout_1"]);
    expect(refreshes).toHaveLength(1);
    expect(tracked()?.through).toEqual({ [ACCOUNT]: 1, macc_b: 1 });
  });
});
