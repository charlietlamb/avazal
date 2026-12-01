import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Exit, Layer } from "effect";
import { runWithTestClock, testWeb } from "../bridge/bridge-testing";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import { DISPOSABLE_LIST, runColumnChecks } from "./column-checks";
import { saveColumnChecks } from "./column-checks-report";

const BOT = "U0BOTVALUE";
const ROW = "Rec0VALUE";

const setup = () => {
  const slack = makeFakeSlack({
    channels: [],
    users: [{ id: BOT, is_bot: true }],
    lists: [
      {
        id: DISPOSABLE_LIST,
        views: ["View0ALL", "View0BOARD"],
        rows: [ROW],
      },
    ],
  });
  const layer = Layer.merge(
    testWeb(slack.transport),
    makeFakeServer({ channels: [] }).layer
  );
  const run = (listId: string) =>
    runWithTestClock(Effect.exit(runColumnChecks(listId, "0.1.0")), layer);
  return { slack, run };
};

describe("Slack column checks", () => {
  test("refuses any list but the disposable one, before calling Slack", async () => {
    const { slack, run } = setup();
    const exit = await run("F0REALLIST");
    expect(Exit.isFailure(exit)).toBe(true);
    expect(JSON.stringify(exit)).toContain("ColumnChecksRefused");
    expect(slack.calls).toEqual([]);
  });

  test("runs the session checks, cleans up, and writes a report without the token or any value", async () => {
    const { slack, run } = setup();
    const exit = await run(DISPOSABLE_LIST);
    if (!Exit.isSuccess(exit)) {
      throw new Error("checks failed");
    }
    const report = exit.value;
    expect(report.session).toBe(true);
    expect(report.left).toEqual([]);
    expect(slack.listColumns(DISPOSABLE_LIST)).toEqual([]);
    expect(report.notRun.map(({ check }) => check)).toEqual([4, 6]);
    expect(
      report.steps
        .filter((step) => step.method === "lists.columns.create")
        .map((step) => step.ok)
    ).toEqual([true, true, true, true, true]);
    expect(report.steps.find((step) => step.check === 3)?.observed).toEqual({
      views: [
        { view: 0, present: 5, visible: 5 },
        { view: 1, present: 0, visible: 0 },
      ],
    });
    expect(
      report.steps.find((step) => step.method === "slackLists.items.info")
        ?.observed
    ).toEqual({ stored: true });
    expect(
      report.steps
        .filter((step) => step.method === "lists.columns.delete")
        .slice(0, 2)
        .map(({ ok, error }) => ({ ok, error }))
    ).toEqual([
      { ok: true, error: undefined },
      { ok: false, error: "column_not_found" },
    ]);

    const dir = await mkdtemp(join(tmpdir(), "column-checks-"));
    const file = await Effect.runPromise(saveColumnChecks(dir, report));
    expect(file).toBe(join(dir, "slack-column-checks-1970-01-01.json"));
    const saved = await readFile(file, "utf8");
    for (const secret of ["xoxc-1", BOT, ROW, "Avazal check"]) {
      expect(saved).not.toContain(secret);
    }
  });
});
