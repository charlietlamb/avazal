import { expect, test } from "bun:test";
import { FastCheck as fc } from "effect";
import { type TaskRow, taskRowsDiff } from "../src/domain/tasks/task-changes";

const ids = ["a", "b", "c", "d", "e", "f"];

const row = (itemId: string) =>
  fc.record({
    itemId: fc.constant(itemId),
    title: fc.oneof(fc.string({ unit: "grapheme" }), fc.constant("")),
    assigneeIds: fc.array(fc.constantFrom("U1", "U2", "U3"), { maxLength: 3 }),
    creatorId: fc.option(fc.constantFrom("U1", "U2"), { nil: null }),
    status: fc.option(fc.constantFrom("s0", "s1"), { nil: null }),
    done: fc.boolean(),
    commentCount: fc.nat(3),
    updatedAt: fc.constantFrom(new Date(0), new Date(1000)),
  });

const rows = fc
  .subarray(ids)
  .chain((present) => fc.tuple(...present.map(row)))
  .map((built): readonly TaskRow[] => built);

test("applying the diff to the stored rows always yields the new snapshot", () => {
  fc.assert(
    fc.property(rows, rows, (before, after) => {
      const { removed, written } = taskRowsDiff({ before, after });
      const stored = new Map(before.map((entry) => [entry.itemId, entry]));
      for (const id of removed) {
        stored.delete(id);
      }
      for (const entry of written) {
        stored.set(entry.itemId, entry);
      }
      expect(new Map(after.map((entry) => [entry.itemId, entry]))).toEqual(
        stored
      );
      expect(written.length).toBeLessThanOrEqual(after.length);
    }),
    { numRuns: 500, seed: 20_261_129 }
  );
});

test("an unchanged snapshot writes nothing", () => {
  fc.assert(
    fc.property(rows, (snapshot) => {
      const copy = snapshot.map((entry) => ({
        ...entry,
        assigneeIds: [...entry.assigneeIds],
        updatedAt: new Date(entry.updatedAt),
      }));
      expect(taskRowsDiff({ before: snapshot, after: copy })).toEqual({
        removed: [],
        written: [],
      });
    }),
    { numRuns: 200, seed: 20_261_129 }
  );
});
