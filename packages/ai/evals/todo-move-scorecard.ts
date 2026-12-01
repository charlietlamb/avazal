import { judgedItems } from "@avazal/ambient/domain/triggers/item-match";
import {
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import type { ItemVerdict } from "@avazal/schema/ambient/triggers/item-list";
import type { Timed } from "./perf";
import { type Bar, percent, ratio, wilson } from "./suite";
import type { TodoExpect, TodoMoveCase } from "./todo-move-case";

export interface TodoMoveResult extends Timed {
  readonly case: TodoMoveCase;
  readonly shortlisted: readonly string[];
  readonly verdicts: readonly ItemVerdict[];
}

interface Moved {
  readonly caseId: string;
  readonly expected: TodoExpect;
  readonly move: string;
  readonly p: number;
  readonly title: string;
}

const STATUS_MOVES: readonly TodoExpect[] = [
  "done",
  "doing",
  "blocked",
  "reopen",
];

const expectedOf = (result: TodoMoveResult, title: string): TodoExpect =>
  result.case.todos.find((todo) => todo.title === title)?.expect ?? "unrelated";

const movedAt = (
  results: readonly TodoMoveResult[],
  sensitivity: TriggerSensitivity
): readonly Moved[] =>
  results.flatMap((result) =>
    judgedItems(result.verdicts, true)
      .filter(({ p }) => p >= TRIGGER_SENSITIVITY[sensitivity].about)
      .map(({ title, move, p }) => ({
        caseId: result.case.id,
        title,
        move,
        p,
        expected: expectedOf(result, title),
      }))
  );

const expectedMoves = (results: readonly TodoMoveResult[]) =>
  results.flatMap(({ case: testCase }) =>
    testCase.todos.filter(({ expect }) => STATUS_MOVES.includes(expect))
  ).length;

const right = ({ move, expected }: Moved) => move === expected;

const levelBars = (
  results: readonly TodoMoveResult[],
  sensitivity: TriggerSensitivity
): readonly Bar[] => {
  const moved = movedAt(results, sensitivity);
  const hits = moved.filter(right).length;
  const precision = ratio(hits, moved.length);
  const { low, high } = wilson(hits, moved.length);
  const target = TRIGGER_SENSITIVITY[sensitivity].precision;
  const expected = expectedMoves(results);
  return [
    {
      name: `${sensitivity}: status changes on the right todo in the right direction`,
      target: `>= ${percent(target)}`,
      value: `${percent(precision)} (${hits}/${moved.length}; 95% CI ${percent(low)}–${percent(high)})`,
      pass: precision >= target,
    },
    {
      name: `${sensitivity}: status changes caught (reported)`,
      target: "report",
      value: `${percent(ratio(hits, expected))} (${hits}/${expected})`,
      pass: true,
    },
  ];
};

const shortlistBar = (results: readonly TodoMoveResult[]): Bar => {
  const related = results.flatMap((result) =>
    result.case.todos
      .filter(({ expect }) => expect !== "unrelated")
      .map(({ title }) => result.shortlisted.includes(title))
  );
  const kept = related.filter(Boolean).length;
  return {
    name: "Related todos reach the model's shortlist",
    target: "100.0%",
    value: `${percent(ratio(kept, related.length))} (${kept}/${related.length})`,
    pass: kept === related.length,
  };
};

export const todoMoveBars = (results: readonly TodoMoveResult[]) => [
  shortlistBar(results),
  ...TriggerSensitivity.literals.flatMap((sensitivity) =>
    levelBars(results, sensitivity)
  ),
];

export const wrongMoves = (results: readonly TodoMoveResult[]) => {
  const wrong = movedAt(results, "relaxed").filter((moved) => !right(moved));
  return wrong.length === 0
    ? "None."
    : [
        "| Case | Todo | Expected | Moved | p |",
        "|---|---|---|---|---|",
        ...wrong.map(
          ({ caseId, title, expected, move, p }) =>
            `| ${caseId} | ${title} | ${expected} | ${move} | ${p.toFixed(2)} |`
        ),
      ].join("\n");
};
