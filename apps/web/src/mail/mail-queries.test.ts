import { describe, expect, test } from "bun:test";
import { DraftId, ThreadId } from "@avazal/schema/mail";
import {
  dehydrate,
  hydrate,
  QueryClient,
  type QueryKey,
  QueryObserver,
  type QueryObserverOptions,
} from "@tanstack/react-query";
import { DateTime } from "effect";
import {
  composeListQuery,
  composeQuery,
  countsQuery,
  mailClient,
  openThreadQuery,
  threadQuery,
  viewThreadsQuery,
} from "@/mail/mail-queries";
import { summarize } from "@/mail/thread-summary";
import type { ViewId } from "@/mail/views";

const VIEWS: readonly ViewId[] = ["needs-reply", "waiting", "updates"];
const PARTNER_MEETING = ThreadId.make("thr_partner_meeting");
const NORTHWIND_CALL = DraftId.make("drf_northwind_call");

const hydratedClient = async () => {
  const server = new QueryClient();
  await Promise.all([
    ...VIEWS.map((view) => server.ensureQueryData(viewThreadsQuery(view))),
    server.ensureQueryData(threadQuery(PARTNER_MEETING)),
    server.ensureQueryData(countsQuery),
    server.ensureQueryData(composeListQuery),
    server.ensureQueryData(composeQuery(NORTHWIND_CALL)),
  ]);
  const client = new QueryClient();
  hydrate(client, JSON.parse(JSON.stringify(dehydrate(server))));
  return client;
};

const read = <TQueryFnData, TData, TQueryKey extends QueryKey>(
  client: QueryClient,
  options: QueryObserverOptions<
    TQueryFnData,
    Error,
    TData,
    TQueryFnData,
    TQueryKey
  >
) => new QueryObserver(client, options).getCurrentResult().data;

const summaryTimes = (client: QueryClient, view: ViewId) =>
  Object.fromEntries(
    (read(client, viewThreadsQuery(view)) ?? []).map((thread) => {
      const summary = summarize(thread, mailClient.self, mailClient.now());
      return [summary.name, summary.time];
    })
  );

describe("mail query cache survives SSR serialization", () => {
  test("thread lists render time labels after a JSON round trip", async () => {
    const client = await hydratedClient();
    expect(summaryTimes(client, "needs-reply")["Maya Chen"]).toBe("9:58");
    expect(summaryTimes(client, "updates").Stripe).toBe("8:31");
    expect(summaryTimes(client, "waiting")["Tom Becker"]).toBe("3d");
  });

  test("a single thread decodes back to DateTime values", async () => {
    const client = await hydratedClient();
    const thread = read(client, threadQuery(PARTNER_MEETING));
    const open = read(client, openThreadQuery(PARTNER_MEETING));
    const sentAt = thread?.messages.at(-1)?.sentAt;
    expect(sentAt && DateTime.formatIso(sentAt)).toBe(
      "2025-10-18T09:58:00.000Z"
    );
    expect(open).toEqual(thread);
  });

  test("counts and compose drafts survive the round trip", async () => {
    const client = await hydratedClient();
    expect(read(client, countsQuery)?.needsReply).toBeGreaterThan(0);
    expect(
      read(client, composeListQuery)?.map((draft) => draft.status._tag)
    ).toEqual(["editing", "editing"]);
    expect(read(client, composeQuery(NORTHWIND_CALL))?.subject).toBe(
      "Northwind partner call"
    );
  });
});
