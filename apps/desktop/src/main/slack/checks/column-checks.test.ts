import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DISPOSABLE_SLACK_LIST } from "@avazal/schema/api/chat/slack-column-checks";
import { Effect, Exit, Layer } from "effect";
import { runWithTestClock, testWeb } from "../bridge/bridge-testing";
import { ImportApiFailed } from "../import/import-api-errors";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import { runColumnChecks } from "./column-checks";
import { saveColumnChecks } from "./column-checks-report";

const BOT = "U0BOTVALUE";
const ROW = "Rec0VALUE";

const setup = (
  columnChecks?: (
    slack: ReturnType<typeof makeFakeSlack>
  ) => NonNullable<Parameters<typeof makeFakeServer>[0]["columnChecks"]>
) => {
  const slack = makeFakeSlack({
    channels: [],
    users: [{ id: BOT, is_bot: true }],
    lists: [
      {
        id: DISPOSABLE_SLACK_LIST,
        views: ["View0ALL", "View0BOARD"],
        rows: [ROW],
      },
    ],
  });
  const server = makeFakeServer({
    channels: [],
    columnChecks: columnChecks?.(slack),
  });
  const layer = Layer.merge(testWeb(slack.transport), server.layer);
  const run = (listId: string) =>
    runWithTestClock(Effect.exit(runColumnChecks(listId, "0.1.0")), layer);
  return { slack, server, run };
};

describe("Slack column checks", () => {
  test("refuses any list but the disposable one, before calling Slack", async () => {
    const { slack, server, run } = setup();
    const exit = await run("F0REALLIST");
    expect(Exit.isFailure(exit)).toBe(true);
    expect(JSON.stringify(exit)).toContain("ColumnChecksRefused");
    expect(slack.calls).toEqual([]);
    expect(server.columnChecks).toEqual([]);
  });

  test("runs the session checks, cleans up, and writes a report without the token or any value", async () => {
    const { slack, run } = setup();
    const exit = await run(DISPOSABLE_SLACK_LIST);
    if (!Exit.isSuccess(exit)) {
      throw new Error("checks failed");
    }
    const report = exit.value;
    expect(report.session).toBe(true);
    expect(report.left).toEqual([]);
    expect(slack.listColumns(DISPOSABLE_SLACK_LIST)).toEqual([]);
    expect(report.notRun).toEqual([]);
    expect(
      report.steps
        .filter((step) => step.check === 4 || step.check === 6)
        .map(({ check, method, args, ok, error }) => ({
          check,
          method,
          args,
          ok,
          error,
        }))
    ).toEqual([
      {
        check: 4,
        method: "slackLists.items.update",
        args: ["list_id", "cells"],
        ok: false,
        error: "unknown_column",
      },
      {
        check: 6,
        method: "lists.columns.create",
        args: ["list_id", "view_id", "name", "type", "options"],
        ok: false,
        error: "not_allowed_token_type",
      },
    ]);
    expect(
      report.steps
        .filter(
          (step) => step.check === 1 && step.method === "lists.columns.create"
        )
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

  test("asks the server to run checks 4 and 6 for the connected workspace before the session checks", async () => {
    const { slack, server, run } = setup();
    await run(DISPOSABLE_SLACK_LIST);
    expect(server.columnChecks).toEqual([
      {
        workspaceId: server.connection.workspaceId,
        listId: DISPOSABLE_SLACK_LIST,
      },
    ]);
    expect(slack.calls[0]?.method).toBe("files.info");
  });

  test("lists checks 4 and 6 under notRun, naming the failure, when the server call fails", async () => {
    const { run } = setup(() =>
      Effect.fail(new ImportApiFailed({ path: "column-checks", status: 500 }))
    );
    const exit = await run(DISPOSABLE_SLACK_LIST);
    if (!Exit.isSuccess(exit)) {
      throw new Error("checks failed");
    }
    expect(
      exit.value.notRun.map(({ check, reason }) => ({ check, reason }))
    ).toEqual([
      { check: 4, reason: "not run: the server answered 500" },
      { check: 6, reason: "not run: the server answered 500" },
    ]);
    expect(exit.value.steps.some((step) => step.check === 4)).toBe(false);
    expect(exit.value.left).toEqual([]);
  });

  test("removes a column the server checks created and keeps columns that were already there", async () => {
    const { slack, run } = setup((fake) =>
      Effect.sync(() => {
        fake.listColumns(DISPOSABLE_SLACK_LIST).push({
          id: "Col0ORPHAN",
          key: "col0orphan",
          name: "Text",
          type: "text",
        });
        return [];
      })
    );
    slack.listColumns(DISPOSABLE_SLACK_LIST).push({
      id: "Col0KEPT",
      key: "col0kept",
      name: "Owner notes",
      type: "text",
    });
    const exit = await run(DISPOSABLE_SLACK_LIST);
    if (!Exit.isSuccess(exit)) {
      throw new Error("checks failed");
    }
    expect(exit.value.left).toEqual([]);
    expect(
      slack.listColumns(DISPOSABLE_SLACK_LIST).map((column) => column.key)
    ).toEqual(["col0kept"]);
  });
});
