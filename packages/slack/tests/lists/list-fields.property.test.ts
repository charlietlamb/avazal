import { describe, expect, test } from "bun:test";
import { type FieldValue, Task } from "@avazal/schema/tasks/tasks";
import { Either, FastCheck as fc, Schema } from "effect";
import { slackCell, toTask } from "../../src/mapping/tasks/tasks";
import {
  type SlackListColumn,
  SlackListItem,
} from "../../src/schemas/surfaces";

const RUNS = { numRuns: 300, seed: 20_261_129 };
const TYPES = [
  "text",
  "rich_text",
  "email",
  "phone",
  "select",
  "user",
  "todo_assignee",
  "created_by",
  "date",
  "todo_due_date",
  "created_time",
  "timestamp",
  "number",
  "rating",
  "vote",
  "checkbox",
  "todo_completed",
  "link",
  "message",
  "reference",
  "attachment",
  "channel",
  "canvas",
  "formula",
  "a_type_slack_adds_tomorrow",
];
const HUGE = "𝔘nicode ✓ ".repeat(20_000);

const weirdText = fc.oneof(
  fc.string({ unit: "grapheme" }),
  fc.constantFrom("", " ", HUGE, "\u0000", "‮rtl", "<script>", "=SUM(A1)")
);
const weirdNumber = fc.oneof(
  fc.double(),
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, -0, 1e308, -1e308)
);
const weirdDate = fc.oneof(
  fc.constantFrom("2026-02-30", "2026-13-01", "", "not a date", "0000-00-00"),
  fc.constantFrom("+275760-09-13", "1970-01-01", "2026-11-29T12:00:00Z"),
  weirdText
);
const weird = fc.oneof(
  { weight: 3, arbitrary: fc.anything() },
  weirdText,
  weirdNumber,
  fc.array(fc.oneof(weirdText, weirdNumber, fc.anything()), { maxLength: 4 })
);

const column = (index: number) =>
  fc.record(
    {
      id: fc.constant(`Col${index}`),
      type: fc.oneof(fc.constantFrom(...TYPES), fc.string()),
      name: weirdText,
      is_primary_column: fc.constant(index === 0),
      options: fc.record(
        {
          format: fc.constantFrom("single_select", "multi_select", "x"),
          choices: fc.array(fc.record({ value: weirdText, label: weirdText }), {
            maxLength: 3,
          }),
        },
        { requiredKeys: [] }
      ),
    },
    { requiredKeys: ["id", "type"] }
  );

const cell = (columnIds: readonly string[]) =>
  fc.record(
    {
      column_id: fc.oneof(fc.constantFrom(...columnIds), fc.string()),
      text: fc.oneof(weirdText, weird),
      value: weird,
      select: fc.oneof(fc.array(weirdText, { maxLength: 3 }), weird),
      user: fc.oneof(fc.array(weirdText, { maxLength: 3 }), weird),
      date: fc.oneof(fc.array(weirdDate, { maxLength: 2 }), weird),
      number: fc.oneof(fc.array(weirdNumber, { maxLength: 2 }), weird),
      timestamp: fc.oneof(fc.array(weirdNumber, { maxLength: 2 }), weird),
      checkbox: weird,
      rating: weird,
      rich_text: weird,
      link: weird,
      email: weird,
      phone: weird,
      message: weird,
      reference: weird,
      attachment: weird,
      channel: weird,
      canvas: weird,
    },
    { requiredKeys: ["column_id"] }
  );

const listed = fc
  .integer({ min: 1, max: 6 })
  .chain((count) =>
    fc.tuple(...Array.from({ length: count }, (_, index) => column(index)))
  )
  .chain((columns) =>
    fc.record({
      columns: fc.constant(columns),
      item: fc.record({
        id: fc.constant("Rec1"),
        fields: fc.array(
          fc.oneof(
            { weight: 4, arbitrary: cell(columns.map((entry) => entry.id)) },
            fc.anything()
          ),
          { maxLength: 8 }
        ),
        date_created: weird,
        updated_timestamp: weird,
        position: weird,
        view_positions: weird,
      }),
    })
  );

const decodeItem = Schema.decodeUnknownEither(SlackListItem);
const roundTrip = Schema.decodeUnknownEither(Task);
const encodeTask = Schema.encodeEither(Task);

describe("Slack list fields under fuzzing", () => {
  test("any cell Slack sends decodes to a task the API can serve", () => {
    fc.assert(
      fc.property(listed, ({ columns, item }) => {
        const decoded = decodeItem(item);
        expect(Either.isRight(decoded)).toBe(true);
        if (Either.isLeft(decoded)) {
          return;
        }
        const task = toTask(columns as SlackListColumn[], decoded.right);
        const wire = JSON.parse(
          JSON.stringify(Either.getOrThrow(encodeTask(task)))
        );
        expect(Either.isRight(roundTrip(wire))).toBe(true);
      }),
      RUNS
    );
  });

  test("a garbled timestamp leaves the item undated instead of failing the list", () => {
    const item = Either.getOrThrow(
      decodeItem({
        id: "Rec1",
        fields: [{ column_id: "Col0", timestamp: [1e17] }],
        date_created: "yesterday",
        updated_timestamp: 1e17,
      })
    );
    const task = toTask([{ id: "Col0", type: "timestamp" }], item);
    expect(task.createdAt).toBeNull();
    expect(task.updatedAt).toBeNull();
    expect(task.values.Col0).toEqual({ _tag: "Empty" });
  });

  const writable: readonly {
    readonly column: SlackListColumn;
    readonly value: fc.Arbitrary<FieldValue>;
  }[] = [
    {
      column: { id: "N", type: "number" },
      value: fc
        .double({ noNaN: true, noDefaultInfinity: true })
        .map((value) => ({ _tag: "Number", value })),
    },
    {
      column: { id: "C", type: "checkbox" },
      value: fc.boolean().map((checked) => ({ _tag: "Checkbox", checked })),
    },
    {
      column: { id: "D", type: "date" },
      value: fc
        .date({
          min: new Date("1900-01-01"),
          max: new Date("2200-12-31"),
          noInvalidDate: true,
        })
        .map((date) => ({
          _tag: "Date",
          date: date.toISOString().slice(0, 10),
        })),
    },
    {
      column: {
        id: "S",
        type: "select",
        options: {
          format: "multi_select",
          choices: ["a", "b", "ç", "🙂"].map((value) => ({ value })),
        },
      },
      value: fc
        .uniqueArray(fc.constantFrom("a", "b", "ç", "🙂"), {
          minLength: 1,
          maxLength: 4,
        })
        .map((ids) => ({ _tag: "Choices", ids })),
    },
    {
      column: { id: "E", type: "email" },
      value: fc.emailAddress().map((value) => ({ _tag: "Contact", value })),
    },
    {
      column: { id: "L", type: "link" },
      value: fc.webUrl().map((url) => ({ _tag: "Link", url })),
    },
  ];

  test.each(
    writable.map((entry) => [entry.column.type, entry] as const)
  )("a %s edit reads back from Slack unchanged", (_, { column, value }) => {
    fc.assert(
      fc.property(value, (written) => {
        const plan = slackCell(column, written);
        expect(plan._tag).toBe("Cell");
        if (plan._tag !== "Cell") {
          return;
        }
        const item = decodeItem({ id: "Rec1", fields: [plan.cell] });
        const task = toTask([column], Either.getOrThrow(item));
        expect(task.values[column.id]).toEqual(written);
      }),
      RUNS
    );
  });
});
