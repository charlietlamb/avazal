import { expect, test } from "bun:test";
import { Effect } from "effect";
import type { EventInput } from "../../src/event";
import { EventStore } from "../../src/store";
import {
  createdEvent,
  eventInput,
  newTestOrg,
  runPostgres,
} from "../../tests/postgres-fixture";
import { projectionKey } from "./projection-schema";
import { makeScenarioProjection } from "./scenario-projection";

const postgres = process.env.LEDGER_TEST_POSTGRES === "1" ? test : test.skip;

const ingest = (draft: EventInput) =>
  Effect.gen(function* () {
    const store = yield* EventStore;
    const { items } = yield* store.append("src_projection_test", [draft]);
    return createdEvent(items[0]);
  });

postgres(
  "pins revisions and retains machine votes under a sticky human decision",
  () =>
    runPostgres(
      Effect.gen(function* () {
        const projection = yield* makeScenarioProjection(newTestOrg());
        const other = yield* makeScenarioProjection(newTestOrg());
        const pr = yield* ingest(
          eventInput("pr", {
            type: "github.pull_request.opened",
            subject: "github:pr",
          })
        );
        const ticket = yield* ingest(
          eventInput("ticket", {
            type: "linear.issue.created",
            subject: "linear:ticket",
          })
        );
        const edge = { from: pr.subject, to: ticket.subject, rel: "fixes" };
        const recordRevision = yield* projection.recordEvent(pr);
        expect(yield* projection.recordEvent(pr)).toBe(recordRevision);
        yield* projection.recordEvent(ticket);
        const inferredRevision = yield* projection.appendLink({
          ...edge,
          tier: "inferred",
          op: "assert",
        });
        const confirmedRevision = yield* projection.appendLink({
          ...edge,
          tier: "confirmed",
          op: "assert",
        });
        yield* projection.appendLink({
          ...edge,
          tier: "verified",
          op: "retract",
        });
        const rejectedRevision = yield* projection.appendLink({
          ...edge,
          tier: "rejected",
          op: "retract",
        });
        yield* projection.appendLink({
          ...edge,
          tier: "asserted",
          op: "assert",
        });

        const history = yield* projection.history();
        expect(history.map(({ tier }) => tier)).toEqual([
          "inferred",
          "confirmed",
          "verified",
          "rejected",
          "asserted",
        ]);
        expect(history[0]?.key).toBe(
          projectionKey(edge.from, edge.to, edge.rel)
        );
        expect(yield* projection.history(inferredRevision)).toEqual(
          history.slice(0, 1)
        );

        const inferred = yield* projection.snapshot(inferredRevision);
        const confirmed = yield* projection.snapshot(confirmedRevision);
        const rejected = yield* projection.snapshot();
        expect(inferred.workItems).toHaveLength(2);
        expect(confirmed.workItems).toHaveLength(1);
        expect(confirmed.workItems[0]?.id).toBe(inferred.workItems[0]?.id);
        expect(rejected.links[0]).toMatchObject({
          tier: "rejected",
          active: false,
          revision: rejectedRevision,
        });
        expect(rejected.workItems).toEqual(inferred.workItems);
        expect(yield* other.snapshot()).toEqual({
          revision: 0,
          links: [],
          workItems: [],
        });
        expect(yield* projection.snapshot(0)).toEqual({
          revision: 0,
          links: [],
          workItems: [],
        });
      })
    )
);

postgres(
  "resolves native event IDs, lets shared deployments touch without merging and tracks close and reopen",
  () =>
    runPostgres(
      Effect.gen(function* () {
        const projection = yield* makeScenarioProjection(newTestOrg());
        const ticketEvent = (suffix: string, action: string, day: string) =>
          eventInput(suffix, {
            type: `linear.issue.${action}`,
            subject: "linear:ticket",
            occurredAt: `2025-01-${day}T00:00:00Z`,
          });
        const ticket = yield* ingest(ticketEvent("ticket", "created", "05"));
        const pr = yield* ingest(
          eventInput("pr", {
            type: "github.pull_request.opened",
            subject: "github:pr",
          })
        );
        const decoy = yield* ingest(
          eventInput("decoy", {
            type: "github.pull_request.opened",
            subject: "github:decoy",
            refs: [{ to: pr.subject, rel: "mentions" }],
          })
        );
        const deploy = yield* ingest(
          eventInput("deploy", {
            type: "github.deployment.succeeded",
            subject: "github:deploy",
            refs: [
              { to: ticket.id, rel: "contains" },
              { to: decoy.subject, rel: "contains" },
            ],
          })
        );
        yield* projection.recordEvent(deploy, ["verified", "verified"]);
        const pending = yield* projection.snapshot();
        expect(pending.workItems).toEqual([]);
        yield* projection.recordEvent(ticket);
        yield* projection.recordEvent(pr);
        yield* projection.recordEvent(decoy);
        const beforeMerge = yield* projection.snapshot();
        expect(beforeMerge.workItems).toHaveLength(3);
        expect(beforeMerge.workItems[0]?.sharedTouches).toEqual([
          deploy.subject,
        ]);
        expect(beforeMerge.workItems[2]?.sharedTouches).toEqual([
          deploy.subject,
        ]);
        expect(beforeMerge.links).toContainEqual(
          expect.objectContaining({
            fromSubject: deploy.subject,
            to: ticket.id,
            toSubject: ticket.subject,
            tier: "verified",
          })
        );

        yield* projection.appendLink({
          from: pr.id,
          to: ticket.subject,
          rel: "fixes",
          tier: "verified",
          op: "assert",
        });
        const closedTicket = yield* ingest({
          ...ticketEvent("close", "updated", "12"),
          data: { status: "done" },
        });
        const merged = yield* ingest(
          eventInput("merge", {
            type: "github.pull_request.merged",
            subject: pr.subject,
            occurredAt: "2025-01-13T00:00:00Z",
          })
        );
        yield* projection.recordEvent(closedTicket);
        yield* projection.recordEvent(merged);
        const closed = yield* projection.snapshot();
        expect(closed.workItems).toHaveLength(2);
        expect(closed.workItems[0]).toMatchObject({
          id: beforeMerge.workItems[0]?.id,
          anchor: ticket.subject,
          members: [pr.subject, ticket.subject],
          sharedTouches: [deploy.subject],
          lifecycle: {
            state: "closed",
            openedAtSeq: ticket.seq,
            closedAtSeq: merged.seq,
          },
        });
        const lateOpen = yield* ingest(
          ticketEvent("late-open", "reopened", "06")
        );
        yield* projection.recordEvent(lateOpen);
        expect((yield* projection.snapshot()).workItems).toEqual(
          closed.workItems
        );

        const reopened = yield* ingest(ticketEvent("reopen", "reopened", "14"));
        yield* projection.recordEvent(reopened);
        expect(
          (yield* projection.snapshot()).workItems[0]?.lifecycle.state
        ).toBe("open");
        expect(yield* projection.snapshot(beforeMerge.revision)).toEqual(
          beforeMerge
        );
      })
    )
);
