import { describe, expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import {
  checkItems,
  checksPhrase,
  tookBetween,
} from "@/ledger/features/timeline/check-list";
import { gatherRuns } from "@/ledger/features/timeline/collapse-events";

let seq = 0;

const event = (type: string, data: EventView["data"] = {}): EventView => {
  seq += 1;
  return {
    id: `evt_${seq}`,
    seq,
    organizationId: "org",
    sourceId: "src",
    type,
    subject: `github:acme/app/${type}/${seq}`,
    title: "Title",
    occurredAt: "2026-12-01T10:00:00Z",
    receivedAt: "2026-12-01T10:00:00Z",
    timeSource: "provided",
    refs: [],
    data,
  };
};

const run = (name: string, conclusion: string, sha = "9c1e7b2aa") =>
  event("github.check_run.completed", {
    sha,
    name,
    conclusion,
    app: "github-actions",
    startedAt: "2026-12-01T10:00:00Z",
    completedAt: "2026-12-01T10:03:04Z",
  });

const suite = (conclusion: string, sha = "9c1e7b2aa") =>
  event("github.check_suite.completed", { sha, conclusion });

const texts = (segments: ReturnType<typeof checksPhrase>) =>
  segments.map(({ text }) => text).join(" ");

describe("checkItems", () => {
  test("names each check once, re-runs fold into a count, failures first", () => {
    const items = checkItems([
      suite("failure"),
      run("CI / lint", "success"),
      run("CI / test", "failure"),
      run("CI / test", "failure"),
      run("CI / build", "skipped"),
    ]);
    expect(
      items.map(({ name, app, outcome, runs, took }) => [
        name,
        app,
        outcome,
        runs,
        took,
      ])
    ).toEqual([
      ["CI / test", "GitHub Actions", "failed", 2, "3m 04s"],
      ["CI / build", "GitHub Actions", "skipped", 1, "3m 04s"],
      ["CI / lint", "GitHub Actions", "passed", 1, "3m 04s"],
    ]);
  });

  test("a re-run that passes takes the latest outcome", () => {
    const [test] = checkItems([
      run("CI / test", "failure"),
      run("CI / test", "success"),
    ]);
    expect(test).toMatchObject({ outcome: "passed", runs: 2 });
  });

  test("older commits with only suites fall back to one row per suite", () => {
    const items = checkItems([
      suite("success"),
      event("github.check_suite.completed", {
        sha: "9c1e7b2aa",
        conclusion: "failure",
        app: "vercel",
      }),
    ]);
    expect(items.map(({ name, outcome }) => [name, outcome])).toEqual([
      ["Vercel", "failed"],
      ["Checks", "passed"],
    ]);
  });
});

describe("checksPhrase", () => {
  test("green stays one quiet sentence, one failure is named", () => {
    const sha = "9c1e7b2";
    const green = checkItems([
      run("CI / lint", "success"),
      run("CI / test", "success"),
    ]);
    expect(texts(checksPhrase(green, sha))).toBe("checks passed on 9c1e7b2");
    const red = checkItems([
      run("CI / lint", "success"),
      run("CI / test", "failure"),
    ]);
    expect(texts(checksPhrase(red, sha))).toBe("CI / test failed on 9c1e7b2");
    const reds = checkItems([
      run("CI / lint", "failure"),
      run("CI / test", "failure"),
    ]);
    expect(texts(checksPhrase(reds, sha))).toBe("2 checks failed on 9c1e7b2");
  });
});

describe("gatherRuns", () => {
  test("every check on a commit moves to its latest place, other events stay", () => {
    const first = run("CI / lint", "success");
    const push = event("github.commit.pushed", { sha: "bbbbbbb" });
    const other = run("CI / lint", "success", "bbbbbbb11");
    const last = run("CI / test", "failure");
    expect(gatherRuns([first, push, other, last])).toEqual([
      push,
      other,
      first,
      last,
    ]);
  });

  test("a production deploy's progress gathers at its latest place as one run", () => {
    const deploy = (type: string) => ({
      ...event(`slack.deployment.${type}`),
      subject: "slack-deploy:CSHIP:1764000000.000100",
    });
    const started = deploy("started");
    const push = event("github.commit.pushed", { sha: "bbbbbbb" });
    const done = deploy("succeeded");
    expect(gatherRuns([started, push, done])).toEqual([push, started, done]);
  });
});

test("tookBetween formats seconds and minutes and rejects bad ranges", () => {
  expect(tookBetween("2026-12-01T10:00:00Z", "2026-12-01T10:00:48Z")).toBe(
    "48s"
  );
  expect(tookBetween("2026-12-01T10:00:00Z", "2026-12-01T10:02:31Z")).toBe(
    "2m 31s"
  );
  expect(tookBetween("2026-12-01T10:05:00Z", "2026-12-01T10:00:00Z")).toBe(
    undefined
  );
  expect(tookBetween(undefined, "2026-12-01T10:00:00Z")).toBe(undefined);
});
