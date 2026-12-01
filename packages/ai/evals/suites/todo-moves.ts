import {
  type ListItem,
  shortlist,
} from "@avazal/ambient/domain/triggers/item-match";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Clock, Effect } from "effect";
import { jevState } from "../../src/domain/ambient/chat-input";
import {
  ambientQuestions,
  itemVerdicts,
} from "../../src/domain/ambient/questions";
import { Jev, jevCostUsd } from "../../src/services/jev/jev";
import { perfBars } from "../perf";
import { barTable } from "../report";
import { defineSuite, everyBarPasses, readCases } from "../suite";
import { type TodoMoveCase, TodoMoveCaseFile } from "../todo-move-case";
import {
  type TodoMoveResult,
  todoMoveBars,
  wrongMoves,
} from "../todo-move-scorecard";
import { caseArrival, MESSAGE_ID } from "./ambient";

const BACKLOG = [
  "Plan the Q1 roadmap review",
  "Clean up stale feature flags",
  "Interview backend candidates",
  "Refresh the status page design",
  "Audit admin access to production",
  "Draft the customer newsletter",
  "Fix flaky checkout test",
  "Order new laptops for the design team",
  "Upgrade Postgres to 17",
  "Write the incident review for the outage",
];

const CONVERSATION = ConversationId.make("chcv_eval");
const LIST = ExternalId.make("F0EVAL");

export const listOf = (testCase: TodoMoveCase): readonly ListItem[] =>
  [...testCase.todos, ...BACKLOG.map((title) => ({ title, done: false }))].map(
    ({ title, done }, index) => ({
      conversationId: CONVERSATION,
      listId: LIST,
      itemId: `Rec0${index}`,
      title,
      done,
      updatedAt: new Date(index * 60_000),
    })
  );

const runCase = (testCase: TodoMoveCase) =>
  Effect.gen(function* () {
    const arrival = caseArrival({
      ...testCase,
      author: "teammate",
      shared: false,
      expected: {},
    });
    const items = shortlist(listOf(testCase), {
      message: { source: "chat", conversationId: CONVERSATION, id: MESSAGE_ID },
      text: testCase.text,
      urls: [],
    });
    const jev = yield* Jev;
    const started = yield* Clock.currentTimeMillis;
    const decision = yield* jev.decide(
      jevState(arrival, MESSAGE_ID, items),
      ambientQuestions([], [], items)
    );
    const finished = yield* Clock.currentTimeMillis;
    return {
      case: testCase,
      shortlisted: items.map(({ title }) => title),
      verdicts: itemVerdicts(items, decision.answers),
      latencyMs: finished - started,
      costUsd: jevCostUsd(decision.usage),
    } satisfies TodoMoveResult;
  }).pipe(Effect.annotateLogs({ caseId: testCase.id }));

const score = (results: readonly TodoMoveResult[]) => {
  const bars = todoMoveBars(results);
  const perf = perfBars(
    { title: "Todo moves", costPerThousandUsd: 0.1, unit: "messages" },
    results
  );
  return {
    bars: [...bars, ...perf],
    report: [
      "# Todo status moves",
      "",
      `${results.length} labelled messages from \`packages/ai/evals/todo-moves/\`, each against its todos plus a ${BACKLOG.length}-item backlog. A status change counts as right only when it lands on the labelled todo in the labelled direction; precision is gated at each trigger sensitivity's target.`,
      "",
      "## Bars",
      "",
      barTable(bars),
      "",
      "## Perf",
      "",
      barTable(perf),
      "",
      "## Wrong status changes (relaxed)",
      "",
      wrongMoves(results),
      "",
    ].join("\n"),
  };
};

export const todoMoveCases = readCases(
  TodoMoveCaseFile,
  "todo-moves",
  "cases.json"
);

export const todoMovesSuite = defineSuite({
  name: "todo-moves",
  title: "Todo status moves",
  concurrency: 6,
  cases: todoMoveCases,
  idOf: (testCase) => testCase.id,
  run: runCase,
  score,
  gate: everyBarPasses,
});
