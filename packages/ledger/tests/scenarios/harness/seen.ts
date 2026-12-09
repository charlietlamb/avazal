import { expect } from "bun:test";
import { sql } from "drizzle-orm";
import { Clock, Duration, Effect, TestClock, TestContext } from "effect";
import { execute, rows } from "../../support/test-store";
import type { Roots, Row, Scenario } from "../catalogue/scenario";
import { everyone, type Who } from "../org/cast";
import { applyMarks, detailsOf, viewOf, waitingOf } from "./inbox-view";
import { run } from "./play";
import { type Org, syntheticOrg } from "./synthetic-org";

const HOUR = Duration.toMillis(Duration.hours(1));

const later =
  (hours: number | undefined) =>
  <A, E, R>(read: Effect.Effect<A, E, R>) =>
    hours === undefined
      ? read
      : Effect.flatMap(Clock.currentTimeMillis, (now) =>
          TestClock.setTime(now + hours * HOUR).pipe(
            Effect.zipRight(read),
            Effect.provide(TestContext.TestContext)
          )
        );

const exhaustSafeguard = (org: Org) =>
  execute(
    sql`insert into ledger.usage (org_id, day, meter, safeguard_usd) values (${org.id}, (now() at time zone 'utc')::date, 'asks', 0)`
  );

const askIds = (org: Org) =>
  rows<{ id: string }>(
    sql`select id from ledger.asks where org_id = ${org.id} order by id`
  );

const views = (org: Org, roots: Roots) =>
  Effect.forEach(everyone, (who) => viewOf(org, who, roots));

const replayAsks = (org: Org, roots: Roots) =>
  Effect.gen(function* () {
    const before = yield* askIds(org);
    const seenBefore = yield* views(org, roots);
    expect(before.length).toBeGreaterThan(0);
    yield* execute(sql`delete from ledger.asks where org_id = ${org.id}`);
    yield* execute(
      sql`delete from ledger.ask_cursors where org_id = ${org.id}`
    );
    yield* org.transport.settle;
    expect(yield* askIds(org)).toEqual(before);
    expect(yield* views(org, roots)).toEqual(seenBefore);
  });

export const seen = (scenario: Scenario, name: string) =>
  Effect.gen(function* () {
    const org = yield* syntheticOrg(name, scenario.org);
    if (scenario.judge === "safeguard") {
      yield* exhaustSafeguard(org);
    }
    const roots = yield* run(scenario, org, (found) =>
      applyMarks(org, scenario, found)
    );
    if (scenario.replay === true) {
      yield* replayAsks(org, roots);
    }
    const at = later(scenario.hoursLater);
    for (const [who, view] of Object.entries(scenario.sees(roots))) {
      expect({
        who,
        ...(yield* at(viewOf(org, who as Who, roots))),
      }).toMatchObject({
        who,
        ...Object.fromEntries(
          Object.entries(view).map(
            ([stage, rows]: [string, readonly Row[]]) => [
              stage,
              rows.map(({ lane: _, ...row }) => row),
            ]
          )
        ),
      });
    }
    const details = yield* detailsOf(org);
    expect(
      details.map(({ owner, who, stage }) => ({ owner, who, stage }))
    ).toEqual(
      details.map(({ owner, who, listed }) => ({ owner, who, stage: listed }))
    );
    if (scenario.waiting !== undefined) {
      const { chain, rows: expected } = scenario.waiting(roots);
      expect(yield* waitingOf(org, chain, roots)).toEqual([...expected]);
    }
  });
