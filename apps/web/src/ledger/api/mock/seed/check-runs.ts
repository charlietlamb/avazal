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
  subject: `github:${REPO}/check_suite/${id}`,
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

export const CHECK_RUNS: readonly EventSpec[] = [
  ...OUTCOMES.map(([minute, conclusion], index) =>
    suite(`head${index}`, `10:${minute}`, HEAD, conclusion, "ENG-418")
  ),
  suite("other", "10:40", OTHER, "success", "ENG-409"),
  suite("late0", "10:41", HEAD, "skipped", "ENG-418"),
  suite("late1", "10:41", HEAD, "success", "ENG-418"),
];
