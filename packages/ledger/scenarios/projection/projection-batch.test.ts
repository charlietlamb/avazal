import { expect, test } from "bun:test";
import { Effect, Either } from "effect";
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

postgres(
  "publishes a batch at one revision and keeps prior work groups readable",
  () =>
    runPostgres(
      Effect.gen(function* () {
        const store = yield* EventStore;
        const projection = yield* makeScenarioProjection(newTestOrg());
        const { items } = yield* store.append("src_projection_test", [
          eventInput("pr", {
            type: "github.pull_request.opened",
            subject: "github:pr",
          }),
          eventInput("ticket", {
            type: "linear.issue.created",
            subject: "linear:ticket",
          }),
        ]);
        const pr = createdEvent(items[0]);
        const ticket = createdEvent(items[1]);
        yield* projection.recordEvent(pr);
        yield* projection.recordEvent(ticket);

        const previous = yield* projection.captureRevision();
        const before = yield* projection.groupSnapshot(previous, pr.id);
        const edge = { from: pr.subject, to: ticket.subject, rel: "fixes" };
        const key = projectionKey(edge.from, edge.to, edge.rel);
        const vote = {
          ...edge,
          key: key.slice(0, 32),
          op: "assert",
          tier: "inferred",
          confidence: 0.82,
          method: "caption",
          linkerVersion: "test-v1",
          evidence: [{ eventId: pr.id, excerpt: "Fix the ticket" }],
          decidedBy: { kind: "linker", id: "test" },
        } as const;
        const rejectedBatch = yield* Effect.either(
          projection.appendLinks([vote, { ...vote, key: "f".repeat(32) }])
        );
        expect(Either.isLeft(rejectedBatch)).toBe(true);
        expect(yield* projection.history()).toEqual([]);
        expect(yield* projection.captureRevision()).toBe(previous);

        const revision = yield* projection.appendLinks([
          vote,
          { ...edge, tier: "confirmed", op: "assert" },
        ]);
        expect(revision).toBe(previous + 1);
        expect(yield* projection.appendLinks([])).toBe(revision);
        expect(yield* projection.history(previous)).toEqual([]);
        expect(yield* projection.history(revision)).toEqual([
          { ...vote, key, revision, active: true },
          {
            ...edge,
            key,
            revision,
            active: true,
            tier: "confirmed",
            op: "assert",
          },
        ]);

        const merged = yield* projection.groupSnapshot(
          revision,
          before.workItems[0]?.id
        );
        expect(merged.workItems[0]?.members).toEqual([
          pr.subject,
          ticket.subject,
        ]);
        const splitRevision = yield* projection.appendLinks([
          { ...edge, tier: "rejected", op: "assert" },
        ]);
        const split = yield* projection.snapshot(splitRevision);
        expect(split.links[0]).toMatchObject({
          tier: "rejected",
          op: "assert",
          active: false,
        });
        expect(split.workItems).toHaveLength(2);
        expect(yield* projection.groupSnapshot(previous, pr.id)).toEqual(
          before
        );
        expect(
          yield* projection.groupSnapshot(revision, ticket.subject)
        ).toEqual(merged);
      })
    )
);
