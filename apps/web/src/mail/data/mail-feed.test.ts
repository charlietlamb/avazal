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
