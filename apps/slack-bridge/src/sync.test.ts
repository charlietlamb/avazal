import { expect, test } from "bun:test";
import { Effect } from "effect";
import type { PageRead } from "./page-read";
import { syncFollowedThreads } from "./sync";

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
const read = (
  teamId: string,
  userId: string,
  subscriptions: readonly unknown[] = [],
  extra: Record<string, string> = {}
): PageRead => ({
  ok: true,
  auth: { ok: true, team_id: teamId, user_id: userId, ...extra },
  pages: [{ ok: true, subscriptions }],
  complete: true,
});

const harness = (
  connections: readonly unknown[],
  pages: Record<string, PageRead | Error>,
  status: (url: string) => number = () => 200
) => {
  const requests: { url: string; method: string; body?: unknown }[] = [];
  const outcome = Effect.runPromise(
    Effect.either(
      syncFollowedThreads({
        origin: ORIGIN,
        readPage: (teamId) => {
          const page = pages[teamId] ?? { ok: false, error: "signed_out" };
          return page instanceof Error
            ? Promise.reject(page)
            : Promise.resolve(page);
        },
        fetch: (url, init) => {
          requests.push({
            url,
            method: init?.method ?? "GET",
            ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}),
          });
          const body = url.endsWith("/workspaces") ? connections : imported;
          return Promise.resolve(Response.json(body, { status: status(url) }));
        },
      })
    )
  );
  return { outcome, requests };
};

test("syncs matching accounts and skips mismatched, signed-out and inactive ones", async () => {
  const { outcome, requests } = harness(
    [
      connection("T1", "U1"),
      connection("T2", "U2"),
      connection("T3", "U3"),
      connection("T4", "U4", "reauth"),
    ],
    {
      T1: read("T1", "U1", [
        { channel_id: "C1", timestamp: "1.1", last_read: "0000000000.000000" },
        { channel_id: "C1", timestamp: "1.1", last_read: "1.2" },
      ]),
      T2: read("T2", "U9"),
    }
  );
  expect(await outcome).toEqual(
    expect.objectContaining({
      right: [
        { teamId: "T1", status: "synced", result: imported },
        { teamId: "T2", status: "skipped", reason: "account_mismatch" },
        { teamId: "T3", status: "skipped", reason: "signed_out" },
      ],
    })
  );
  expect(requests).toEqual([
    { url: `${ORIGIN}/v1/chat/workspaces`, method: "GET" },
    {
      url: `${ORIGIN}/v1/chat/workspaces/chws_T1/followed-threads`,
      method: "PUT",
      body: {
        memberId: "U1",
        threads: [{ conversationId: "C1", rootId: "1.1", lastReadId: "1.2" }],
      },
    },
  ]);
});

test("an Enterprise Grid session matches its enterprise id", async () => {
  const { outcome } = harness([connection("E1", "U1")], {
    E1: read("T7", "U1", [], { enterprise_id: "E1" }),
  });
  expect(await outcome).toEqual(
    expect.objectContaining({
      right: [{ teamId: "E1", status: "synced", result: imported }],
    })
  );
});

test("an incomplete Slack read never sends a snapshot that would unfollow threads", async () => {
  const { outcome, requests } = harness([connection("T1", "U1")], {
    T1: { ok: true, auth: {}, pages: [], complete: false },
  });
  expect(await outcome).toEqual(
    expect.objectContaining({
      right: [{ teamId: "T1", status: "skipped", reason: "too_many_threads" }],
    })
  );
  expect(requests).toHaveLength(1);
});

test("one failing workspace does not stop the others", async () => {
  const { outcome } = harness(
    [connection("T1", "U1"), connection("T2", "U2"), connection("T3", "U3")],
    {
      T1: new Error("tab crashed"),
      T2: { ok: true, auth: { nope: true }, pages: [], complete: true },
      T3: read("T3", "U3"),
    },
    (url) => (url.includes("chws_T3") ? 500 : 200)
  );
  expect(await outcome).toEqual(
    expect.objectContaining({
      right: [
        { teamId: "T1", status: "skipped", reason: "slack_tab_unavailable" },
        { teamId: "T2", status: "skipped", reason: "invalid_auth" },
        { teamId: "T3", status: "skipped", reason: "avazal_500" },
      ],
    })
  );
});

test("a 401 on a workspace import skips only that workspace", async () => {
  const { outcome } = harness(
    [connection("T1", "U1")],
    { T1: read("T1", "U1") },
    (url) => (url.endsWith("/workspaces") ? 200 : 401)
  );
  expect(await outcome).toEqual(
    expect.objectContaining({
      right: [{ teamId: "T1", status: "skipped", reason: "avazal_signed_out" }],
    })
  );
});

test("signed out of Avazal fails the whole sync", async () => {
  const { outcome } = harness([], {}, () => 401);
  expect(await outcome).toEqual(
    expect.objectContaining({
      left: expect.objectContaining({ reason: "avazal_signed_out" }),
    })
  );
});
