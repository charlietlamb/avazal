import { expect, test } from "bun:test";
import { Schema } from "effect";
import { fits } from "../../src/api/budget";
import { EntityView } from "../../src/schema/entities-get";
import { OMITTED, withinBudget } from "../../src/store/entities/entity-budget";

const WORK = "wrk_3m86gqr4iprv69040wrdx7rlik";
const EVENT = "evt_0000000000000000000000000a";

const decode = Schema.decodeUnknownSync(EntityView);

const workView = (members: number, uri = `avazal://o/entities/work/${WORK}`) =>
  decode({
    entity: {
      ref: { kind: "work", id: WORK },
      uri,
      title: "Ship the importer",
      key: "ENG-1",
      board: "shipped",
      state: "closed",
      members: Array.from({ length: members }, (_, index) => ({
        subject: `slack:C0123456789:1796000000.${String(index).padStart(6, "0")}`,
        kind: "part_of",
      })),
      waiting: [],
    },
    links: [],
    evidence: [
      {
        ref: { kind: "event", id: EVENT },
        uri: `avazal://o/entities/event/${EVENT}`,
        title: "Merged the importer",
        occurredAt: "2026-12-08T22:06:00.000Z",
      },
    ],
  });

test("a work item too big for the budget returns trimmed instead of spinning", () => {
  const view = workView(2169);
  expect(fits(view)).toBe(false);

  const started = performance.now();
  const bounded = withinBudget(view);

  expect(performance.now() - started).toBeLessThan(1000);
  expect(fits(bounded)).toBe(true);
  expect(bounded.omitted).toBe(OMITTED);
  expect(bounded.evidence).toHaveLength(1);
  expect(
    "members" in bounded.entity ? bounded.entity.members.length : 0
  ).toBeGreaterThan(0);
});

test("a view that cannot shrink below the budget still returns", () => {
  const view = workView(0, `avazal://${"x".repeat(40_000)}`);

  const bounded = withinBudget(view);

  expect(fits(bounded)).toBe(false);
  expect(bounded.omitted).toBe(OMITTED);
  expect(bounded.evidence).toHaveLength(0);
});

test("a view within the budget is returned unchanged", () => {
  const view = workView(10);

  expect(withinBudget(view)).toBe(view);
});
