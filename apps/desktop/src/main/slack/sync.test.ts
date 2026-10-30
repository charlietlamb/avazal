import { describe, expect, test } from "bun:test";
import type { SlackConnection, SnapshotInput } from "./api";
import { makeSlackSync, type SlackRead, type SlackThreadsApi } from "./sync";

const imported = {
  following: 1,
  unfollowed: 0,
  fetching: 1,
  skipped: 0,
} as const;

const fakeApi = (
  connections: readonly SlackConnection[]
): SlackThreadsApi & {
  readonly puts: { workspaceId: string; snapshot: SnapshotInput }[];
} => {
  const puts: { workspaceId: string; snapshot: SnapshotInput }[] = [];
  return {
    puts,
    slackConnections: () => Promise.resolve(connections),
    importThreads: (workspaceId, snapshot) => {
      puts.push({ workspaceId, snapshot });
      return Promise.resolve(imported);
    },
  };
};

const conn = (teamId: string, memberId: string): SlackConnection => ({
  workspaceId: `chws_${teamId}`,
  teamId,
  memberId,
});

const okRead = (memberId: string): SlackRead => ({
  ok: true,
  memberId,
  teamId: "ignored",
  threads: [{ conversationId: "C1", rootId: "1.1", lastReadId: "1.1" }],
});

describe("slack sync", () => {
  test("syncs each matching connection and sends its snapshot", async () => {
    const api = fakeApi([conn("T1", "U1"), conn("T2", "U2")]);
    const reads: Record<string, SlackRead> = {
      T1: okRead("U1"),
      T2: okRead("U2"),
    };
    const sync = makeSlackSync({ api, read: (t) => Promise.resolve(reads[t]) });
    const result = await sync.sync(true);
    expect(result.outcomes.map((o) => [o.teamId, o.status])).toEqual([
      ["T1", "synced"],
      ["T2", "synced"],
    ]);
    expect(api.puts.map((p) => p.workspaceId)).toEqual(["chws_T1", "chws_T2"]);
  });

  test("skips signed-out reads and account mismatches without importing", async () => {
    const api = fakeApi([conn("T1", "U1"), conn("T2", "U2")]);
    const reads: Record<string, SlackRead> = {
      T1: { ok: false, error: "signed_out" },
      T2: okRead("U9"),
    };
    const sync = makeSlackSync({ api, read: (t) => Promise.resolve(reads[t]) });
    const result = await sync.sync(true);
    expect(result.outcomes).toEqual([
      { teamId: "T1", status: "skipped", reason: "signed_out" },
      { teamId: "T2", status: "skipped", reason: "account_mismatch" },
    ]);
    expect(api.puts).toHaveLength(0);
  });

  test("throttles non-forced runs within the interval", async () => {
    const api = fakeApi([conn("T1", "U1")]);
    let clock = 1000;
    const sync = makeSlackSync({
      api,
      read: () => Promise.resolve(okRead("U1")),
      now: () => clock,
      minIntervalMs: 5000,
    });
    await sync.sync(false);
    clock = 3000;
    const second = await sync.sync(false);
    expect(second.throttled).toBe(true);
    expect(api.puts).toHaveLength(1);
    clock = 7000;
    await sync.sync(false);
    expect(api.puts).toHaveLength(2);
  });

  test("a forced run coalesces with an in-flight run", async () => {
    const api = fakeApi([conn("T1", "U1")]);
    let resolveRead: (value: SlackRead) => void = () => undefined;
    const sync = makeSlackSync({
      api,
      read: () => new Promise<SlackRead>((r) => (resolveRead = r)),
    });
    const first = sync.sync(true);
    const second = sync.sync(true);
    await new Promise((r) => setTimeout(r, 0));
    resolveRead(okRead("U1"));
    await Promise.all([first, second]);
    expect(api.puts).toHaveLength(1);
  });
});
