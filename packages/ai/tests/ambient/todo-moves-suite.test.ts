import { describe, expect, test } from "bun:test";
import { shortlist } from "@avazal/ambient/domain/triggers/item-match";
import { makeJevMemory } from "@avazal/jev/jev-memory";
import type { JevAnswers } from "@avazal/jev/jev-reply";
import { titleShare } from "@avazal/schema/refs/title-match";
import { Effect } from "effect";
import { everyBarPasses } from "../../evals/suite";
import {
  listOf,
  todoMoveCases,
  todoMovesSuite,
} from "../../evals/suites/todo-moves";
import type { TodoExpect } from "../../evals/todo-move-case";

const cases = await Effect.runPromise(todoMoveCases);

interface Seen {
  readonly message: { readonly text: string };
  readonly todos: readonly { readonly key: string; readonly title: string }[];
}

const judging =
  (pick: (text: string, title: string) => TodoExpect): JevAnswers =>
  ({ state }) => {
    const { message, todos } = state as Seen;
    return Object.fromEntries(
      todos.map(({ key, title }) => [
        key,
        { [pick(message.text, title)]: 0.99 },
      ])
    );
  };

const labelled = judging(
  (text, title) =>
    cases
      .find((testCase) => testCase.text === text)
      ?.todos.find((todo) => todo.title === title)?.expect ?? "unrelated"
);

const wordOverlap = judging((text, title) =>
  titleShare(title, text) >= 0.5 ? "done" : "unrelated"
);

const barsWith = (answers: JevAnswers) =>
  Effect.forEach(cases, todoMovesSuite.run).pipe(
    Effect.map((results) => todoMovesSuite.score(results).bars),
    Effect.provide(makeJevMemory(answers).layer),
    Effect.runPromise
  );

describe("todo-moves eval", () => {
  test("TM-01 has at least 40 uniquely named cases covering every direction and the audit messages", () => {
    const labels = new Set(
      cases.flatMap(({ todos }) => todos.map(({ expect }) => expect))
    );
    expect(cases.length).toBeGreaterThanOrEqual(40);
    expect(new Set(cases.map(({ id }) => id)).size).toBe(cases.length);
    expect([...labels].toSorted()).toEqual([
      "blocked",
      "doing",
      "done",
      "none",
      "reopen",
      "unrelated",
    ]);
    expect(cases.map(({ text }) => text)).toEqual(
      expect.arrayContaining([
        "the export btn works again",
        "onboarding list went out",
        "launched the new user checklist",
        "导出按钮修好了",
        "Fixed the login redirect on desktop, mobile still open",
        "The export button is NOT fixed yet",
        "Write the parity report again, it's stale",
      ])
    );
  });

  test("TM-02 every labelled todo reaches the model's shortlist among the backlog", () => {
    const missed = cases.flatMap((testCase) => {
      const kept = shortlist(listOf(testCase), {
        message: { source: "chat", conversationId: "chcv_eval", id: "1" },
        text: testCase.text,
        urls: [],
      }).map(({ title }) => title);
      return testCase.todos
        .filter(
          ({ expect: label, title }) =>
            label !== "unrelated" && !kept.includes(title)
        )
        .map(({ title }) => `${testCase.id}: ${title}`);
    });
    expect(missed).toEqual([]);
  });

  test("TM-03 the gate passes when the model's judgments match the labels", async () => {
    expect(everyBarPasses(await barsWith(labelled))).toBe(true);
  });

  test("TM-04 the gate fails on word-overlap judgments like the old matcher's", async () => {
    const bars = await barsWith(wordOverlap);
    expect(
      bars
        .filter(({ pass }) => !pass)
        .map(({ name }) => name.split(":")[0])
        .toSorted()
    ).toEqual(["relaxed", "standard", "strict"]);
  });
});
