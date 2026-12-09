import type { EventId } from "@/ledger/api/contract/event";
import { at } from "@/ledger/api/mock/clock";
import {
  type EventSpec,
  ticketRef,
} from "@/ledger/api/mock/seed/event-builder";
import { charlie } from "@/ledger/api/mock/seed/people";

const REPO = "avazal/avazal";
const HEAD = "02f29da7c41e8b9d3f6a5c2e1b0d9f8e7a6c5b4d";
const OTHER = "e088093b5d4c3a2f1e0d9c8b7a6f5e4d3c2b1a09";

const suite = (
  id: string,
  time: string,
  sha: string,
  conclusion: string,
  key: string
): EventSpec => ({
  id: `evt_checks_${id}` as EventId,
  at: at(0, time),
  sourceId: "src_github",
  type: "github.check_suite.completed",
  actor: "github:user:charlietlamb",
  person: charlie,
  subject: `github:${REPO}/check_suite/${Number.parseInt(sha.slice(0, 6), 16)}`,
  title: `Checks ${conclusion} on ${sha.slice(0, 7)}`,
  refs: [ticketRef(key, "about")],
  data: { repo: REPO, sha, conclusion, status: "completed" },
});

const OUTCOMES = [
  ["38", "success"],
  ["38", "success"],
  ["38", "failure"],
  ["38", "success"],
  ["39", "success"],
  ["39", "success"],
  ["39", "success"],
  ["39", "skipped"],
  ["39", "success"],
  ["40", "success"],
  ["40", "success"],
] as const;

const FAILING = "9c1e7b2f04d6a8c3e5b7d9f1a2c4e6b8d0f2a4c6";
const PASSING = "7d41c0e9b2f4a6c8e0d2b4f6a8c0e2d4b6f8a0c2";

const SECOND = 1000;

const stamp = (time: string) =>
  new Date(
    Date.parse(at(0, time.slice(0, 5))) + Number(time.slice(6)) * SECOND
  ).toISOString();

const run = (
  base: number,
  sha: string,
  [name, app, conclusion, start, end]: readonly [
    string,
    string,
    string,
    string,
    string,
  ],
  index: number
): EventSpec => ({
  id: `evt_checkrun_${base + index}` as EventId,
  at: stamp(end),
  sourceId: "src_github",
  type: "github.check_run.completed",
  actor: `github:bot:${app}[bot]`,
  subject: `github:${REPO}/check_run/${base + index}`,
  url: `https://github.com/${REPO}/runs/${base + index}`,
  title: `${name} ${conclusion} on ${sha.slice(0, 7)}`,
  refs: [ticketRef("ENG-418", "about")],
  data: {
    repo: REPO,
    sha,
    name,
    app,
    conclusion,
    status: "completed",
    startedAt: stamp(start),
    completedAt: stamp(end),
  },
});

const RUNS = [
  [
    8100,
    FAILING,
    [
      ["CI / lint", "github-actions", "success", "10:30:00", "10:30:48"],
      ["CI / typecheck", "github-actions", "success", "10:30:00", "10:31:12"],
      ["CI / test", "github-actions", "failure", "10:30:00", "10:32:51"],
      ["CI / build", "github-actions", "success", "10:30:00", "10:32:31"],
      ["autumn-dashboard", "vercel", "success", "10:30:00", "10:31:05"],
      ["CI / test", "github-actions", "failure", "10:33:00", "10:36:04"],
    ],
  ],
  [
    8200,
    PASSING,
    [
      ["CI / lint", "github-actions", "success", "10:44:00", "10:44:46"],
      ["CI / typecheck", "github-actions", "success", "10:44:00", "10:45:09"],
      ["CI / test", "github-actions", "failure", "10:44:00", "10:46:58"],
      ["autumn-dashboard", "vercel", "success", "10:44:00", "10:45:02"],
      ["CI / test", "github-actions", "success", "10:47:00", "10:49:41"],
    ],
  ],
] as const;

export const CHECK_RUNS: readonly EventSpec[] = [
  ...RUNS.flatMap(([base, sha, runs]) =>
    runs.map((spec, index) => run(base, sha, spec, index))
  ),
  ...OUTCOMES.map(([minute, conclusion], index) =>
    suite(`head${index}`, `10:${minute}`, HEAD, conclusion, "ENG-418")
  ),
  suite("other", "10:40", OTHER, "success", "ENG-409"),
  suite("late0", "10:41", HEAD, "skipped", "ENG-418"),
  suite("late1", "10:41", HEAD, "success", "ENG-418"),
];
