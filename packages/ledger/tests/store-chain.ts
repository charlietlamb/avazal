import { expect } from "bun:test";
import { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { deployType, matchDeploy } from "../src/postgres/match";
import { EventStore, Viewer } from "../src/store";
import { createdEvent, eventInput, pauseSource } from "./postgres-fixture";

const source = "src_provenance";
const sessionSource = "src_agent_session";
const tokenCostUsd = 1.25;

export const trustedChain = Effect.gen(function* () {
  const sql = yield* PgClient.PgClient;
  const store = yield* EventStore;
  const { orgId } = yield* Viewer;
  const ticket = eventInput("ticket", {
    type: "linear.issue.created",
    data: { priority: "P0" },
  });
  const session = eventInput("session", {
    type: "agent.session.completed",
    data: { tokenCostUsd },
    refs: [{ to: ticket.subject, rel: "for" }],
  });
  const commit = eventInput("commit", { type: "github.commit.pushed" });
  const noise = eventInput("derived-only");
  const pr = eventInput("pr-opened", {
    type: "github.pull_request.opened",
    refs: [
      { to: session.subject, rel: "from" },
      { to: ticket.subject, rel: "fixes" },
    ],
  });
  const merged = eventInput("pr-merged", {
    subject: pr.subject,
    type: "github.pull_request.merged",
    refs: [{ to: commit.subject, rel: "contains" }],
  });
  const deploy = eventInput("deploy", {
    type: deployType,
    refs: [
      { to: commit.subject, rel: "contains" },
      { to: noise.subject, rel: "mentions" },
    ],
  });

  const sessionWrite = yield* store.write({
    sourceId: sessionSource,
    events: [session],
  });
  const agentRun = createdEvent(sessionWrite.items[0]);
  const batch = yield* store.append(
    source,
    [ticket, commit, noise, pr, merged, deploy],
    {
      bases: [
        undefined,
        undefined,
        undefined,
        ["asserted", "derived"],
        ["verified"],
        ["verified", "derived"],
      ],
    }
  );
  const [p0, change, noiseEvent, unverified, merge, deployment] =
    batch.items.map(createdEvent);
  expect(yield* matchDeploy(sql, orgId, deployment)).toEqual([]);

  const verified = yield* store.append(
    source,
    [{ ...pr, idempotencyKey: "pr-verified" }],
    { bases: [["asserted", "verified"]] }
  );
  const trusted = createdEvent(verified.items[0]);
  expect(yield* matchDeploy(sql, orgId, deployment)).toEqual([
    { sessionId: agentRun.id, ticketId: p0.id, tokenCostUsd },
  ]);
  const chain = yield* store.chain({ ref: deployment.id, format: "detailed" });
  expect(chain.truncated).toBe(false);
  expect(chain.items.map(({ id }) => id).sort()).toEqual(
    [p0, change, unverified, merge, deployment, agentRun, trusted]
      .map(({ id }) => id)
      .sort()
  );
  expect(chain.items.map(({ id }) => id)).not.toContain(noiseEvent.id);
  expect(chain.refs).toEqual(
    expect.arrayContaining([
      {
        from: deployment.id,
        to: change.id,
        rel: "contains",
        basis: "verified",
      },
      { from: trusted.id, to: agentRun.id, rel: "from", basis: "asserted" },
      { from: trusted.id, to: p0.id, rel: "fixes", basis: "verified" },
      { from: unverified.id, to: p0.id, rel: "fixes", basis: "derived" },
    ])
  );

  yield* pauseSource(sessionSource);
  expect(yield* matchDeploy(sql, orgId, deployment)).toEqual([]);
  const visible = yield* store.chain({ ref: deployment.id });
  expect(visible.items.map(({ id }) => id)).not.toContain(agentRun.id);
  const hidden = yield* store.search({ source: sessionSource });
  expect(hidden.items).toEqual([]);
  const paused = yield* store.append(sessionSource, [eventInput("paused")]);
  expect(paused.items).toEqual([
    { status: "rejected", reason: "Source is paused" },
  ]);
});
