import { describe, expect, test } from "bun:test";
import { bytea } from "@avazal/db/schema/crypto/columns";
import { pgTable, text } from "drizzle-orm/pg-core";
import { Duration, Schema } from "effect";
import {
  planRotation,
  type RotationState,
} from "../src/rotation/rotation-plan";
import { chatScope, mailScope, orgScope } from "../src/scopes/scope";
import { holdsScope, sealedRegistry } from "../src/sealing/sealed-registry";
import { sealedTable } from "../src/sealing/sealed-table";

const RETIRED_AT = new Date("2026-10-25T10:00:00Z");
const minutesAfter = (minutes: number) =>
  new Date(RETIRED_AT.getTime() + minutes * 60_000);

const state = (overrides: Partial<RotationState>): RotationState => ({
  key: { _tag: "Retired", retiredAt: RETIRED_AT },
  now: minutesAfter(5),
  referenced: false,
  resealed: 0,
  retained: false,
  ...overrides,
});

const describePlan = (input: Partial<RotationState>) => {
  const plan = planRotation(state(input));
  if (plan._tag === "DestroyOldKey") {
    return "destroy";
  }
  const step = plan.step;
  switch (step._tag) {
    case "Resealed":
      return `resealed ${step.rows}`;
    case "Waiting":
      return `wait ${Duration.toMinutes(step.after)} min`;
    default:
      return `finished ${step.outcome}`;
  }
};

describe("rotation plan", () => {
  test("reseals first, waits out other processes' key caches, then destroys the old key", () => {
    expect({
      resealing: describePlan({ resealed: 200 }),
      lockedRowsLeft: describePlan({ referenced: true }),
      draining: describePlan({ now: minutesAfter(12) }),
      drained: describePlan({ now: minutesAfter(30) }),
      long: describePlan({ now: minutesAfter(90) }),
    }).toEqual({
      resealing: "resealed 200",
      lockedRowsLeft: "wait 0.5 min",
      draining: "wait 18 min",
      drained: "destroy",
      long: "destroy",
    });
  });

  test("keeps keys that sealed blobs still need, and stops on keys that are current or gone", () => {
    expect({
      retained: describePlan({ retained: true, now: minutesAfter(90) }),
      current: describePlan({ key: { _tag: "Current" }, resealed: 3 }),
      gone: describePlan({ key: { _tag: "Gone" }, referenced: true }),
    }).toEqual({
      retained: "finished kept",
      current: "finished not retired",
      gone: "finished destroyed",
    });
  });
});

const notes = pgTable("notes", {
  orgId: text("org_id").notNull(),
  id: text("id").notNull(),
  title: bytea("title").notNull(),
  body: bytea("body"),
});

const Notes = sealedTable(notes, {
  scope: ["orgId", orgScope],
  rowId: ["orgId", "id"],
  cells: { title: Schema.String },
});

const NoteBodies = sealedTable(notes, {
  scope: ["orgId", orgScope],
  rowId: ["orgId", "id"],
  cells: { body: Schema.String },
});

describe("sealed registry", () => {
  test("a table holds only scopes of its own kind", () => {
    expect([
      holdsScope(orgScope, orgScope("org_1")),
      holdsScope(orgScope, chatScope("chws_1")),
      holdsScope(mailScope, mailScope("macc_1")),
      holdsScope(chatScope, mailScope("macc_1")),
    ]).toEqual([true, false, true, false]);
  });

  test("refuses a sealed column registered twice", () => {
    expect(() => sealedRegistry([Notes, Notes])).toThrow(
      "notes.title is registered twice"
    );
    expect(
      sealedRegistry([Notes, NoteBodies]).tables.map((table) => table.name)
    ).toEqual(["notes", "notes"]);
  });
});
