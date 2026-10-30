import { expect, test } from "bun:test";
import type { PageResult } from "./slack-page";
import { syncFollowedThreads, toSnapshot } from "./sync";

const ORIGIN = "http://avazal.test";
const connection = (
  externalId: string,
  memberId: string,
  status = "active"
) => ({
  workspace: { id: `chws_${externalId}`, provider: "slack", externalId },
  account: { memberId, status },
});
const imported = { following: 1, unfollowed: 0, fetching: 1, skipped: 0 };

const harness = (
  connections: readonly unknown[],
  pages: Record<string, PageResult>
) => {
  const requests: { url: string; method: string; body?: unknown }[] = [];
  const outcome = syncFollowedThreads({
    origin: ORIGIN,
    readPage: (teamId) =>
      Promise.resolve(pages[teamId] ?? { ok: false, error: "signed_out" }),
    fetch: (url, init) => {
      requests.push({
        url,
        method: init?.method ?? "GET",
        ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}),
      });
      return Promise.resolve(
        Response.json(url.endsWith("/workspaces") ? connections : imported)
      );
    },
  });
  return { outcome, requests };
};

test("snapshot drops duplicates and treats zero last_read as unread", () => {
  expect<unknown>(
    toSnapshot({
      ok: true,
      teamId: "T1",
      userId: "U1",
      threads: [
        { channel_id: "C1", timestamp: "1.1", last_read: "0000000000.000000" },
        { channel_id: "C1", timestamp: "1.1", last_read: "1.2" },
        { channel_id: "C2", timestamp: "2.1" },
      ],
    })
  ).toEqual({
    memberId: "U1",
    threads: [
      { conversationId: "C1", rootId: "1.1", lastReadId: "1.2" },
      { conversationId: "C2", rootId: "2.1", lastReadId: null },
    ],
  });
});

test("syncs matching Slack accounts and skips mismatched, signed-out and inactive ones", async () => {
  const { outcome, requests } = harness(
    [
      connection("T1", "U1"),
      connection("T2", "U2"),
      connection("T3", "U3"),
      connection("T4", "U4", "reauth"),
    ],
    {
      T1: {
        ok: true,
        teamId: "T1",
        userId: "U1",
        threads: [{ channel_id: "C1", timestamp: "1.1", last_read: "1.1" }],
      },
      T2: { ok: true, teamId: "T2", userId: "U9", threads: [] },
    }
  );
  expect(await outcome).toEqual([
    { teamId: "T1", status: "synced", result: imported },
    { teamId: "T2", status: "skipped", reason: "different_account" },
    { teamId: "T3", status: "skipped", reason: "signed_out" },
  ]);
  expect(requests).toEqual([
    { url: `${ORIGIN}/v1/chat/workspaces`, method: "GET" },
    {
      url: `${ORIGIN}/v1/chat/workspaces/chws_T1/followed-threads`,
      method: "PUT",
      body: {
        memberId: "U1",
        threads: [{ conversationId: "C1", rootId: "1.1", lastReadId: "1.1" }],
      },
    },
  ]);
});

test("an incomplete Slack read never sends a snapshot that would unfollow threads", async () => {
  const { outcome, requests } = harness([connection("T1", "U1")], {
    T1: { ok: false, error: "too_many_threads" },
  });
  expect(await outcome).toEqual([
    { teamId: "T1", status: "skipped", reason: "too_many_threads" },
  ]);
  expect(requests).toHaveLength(1);
});

test("signed out of Avazal fails the whole sync", async () => {
  await expect(
    syncFollowedThreads({
      origin: ORIGIN,
      readPage: () => Promise.reject(new Error("unreachable")),
      fetch: () => Promise.resolve(new Response(null, { status: 401 })),
    })
  ).rejects.toThrow("avazal_signed_out");
});
