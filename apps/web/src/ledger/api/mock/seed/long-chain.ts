import type { ChainSummary } from "@/ledger/api/contract/chain";
import type { EventId } from "@/ledger/api/contract/event";
import { at } from "@/ledger/api/mock/clock";
import {
  type EventSpec,
  ticketRef,
} from "@/ledger/api/mock/seed/event-builder";
import { charlie, dan, priya } from "@/ledger/api/mock/seed/people";

const KEY = "ENG-433";
const TITLE = "Bill one-off seat licenses as one-time charges";
const REPO = "avazal/avazal";
const NUMBER = 1196;
const SHA = "4c42ba1e6f0d9b8a7c6d5e4f3a2b1c0d9e8f7a6b";
const PUSHES = 20;
const COMMENTS = 20;
const CHECKS = 6;

const pr = {
  subject: `github:pr/${REPO}/${NUMBER}`,
  url: `https://github.com/${REPO}/pull/${NUMBER}`,
  refs: [ticketRef(KEY, "fixes")],
};

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const repeated = (
  count: number,
  daysAgo: number,
  from: number,
  spec: (index: number) => Omit<EventSpec, "id" | "at">,
  id: string
): EventSpec[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `evt_${id}${index}` as EventId,
    at: at(daysAgo, clock(from + index * 9)),
    ...spec(index),
  }));

export const longChain: ChainSummary = {
  id: KEY,
  key: KEY,
  title: TITLE,
  state: "shipped",
  sources: ["linear", "slack", "github"],
  people: [priya, dan, charlie],
  lastEventAt: at(0, "14:27"),
};

export const seedLongChain = (): EventSpec[] => [
  {
    id: "evt_long_todo" as EventId,
    at: at(2, "22:18"),
    sourceId: "src_slack",
    type: "slack.message.posted",
    person: priya,
    subject: "slack:T01/C02/long",
    title: "Message",
    text: `New todo assigned to @dan: Fix checkout failing for one-off plans with seat licenses (${KEY})`,
    refs: [ticketRef(KEY, "mentions")],
    data: { channel: "team" },
  },
  {
    id: "evt_long_opened" as EventId,
    at: at(1, "09:02"),
    sourceId: "src_github",
    type: "github.pull_request.opened",
    actor: "github:user:danokafor",
    person: dan,
    title: TITLE,
    ...pr,
    data: { repo: REPO, number: NUMBER, key: KEY, state: "merged" },
  },
  ...repeated(
    PUSHES,
    1,
    9 * 60 + 10,
    (index) => ({
      sourceId: "src_github",
      type: "github.commit.pushed",
      actor: "github:user:danokafor",
      person: dan,
      subject: `github:${REPO}/commit/long${index}`,
      title: `Charge seat licenses once, step ${index + 1}`,
      refs: [ticketRef(KEY, "contains")],
      data: {
        repo: REPO,
        sha: `${index}a${SHA.slice(2)}`,
        branch: "dan/seats",
      },
    }),
    "long_push"
  ),
  ...repeated(
    COMMENTS,
    1,
    13 * 60 + 15,
    (index) => ({
      sourceId: "src_github",
      type: "github.comment.created",
      actor: index % 2 ? "github:user:priyar" : "github:user:charlietlamb",
      person: index % 2 ? priya : charlie,
      title: `Review note ${index + 1}`,
      ...pr,
      data: { repo: REPO, number: NUMBER },
    }),
    "long_comment"
  ),
  ...repeated(
    CHECKS,
    0,
    13 * 60 + 40,
    () => ({
      sourceId: "src_github",
      type: "github.check_suite.completed",
      actor: "github:user:danokafor",
      person: dan,
      subject: `github:${REPO}/checks/${SHA}`,
      title: `Checks on ${SHA.slice(0, 7)}`,
      refs: [ticketRef(KEY, "about")],
      data: { repo: REPO, sha: SHA, conclusion: "skipped" },
    }),
    "long_checks"
  ),
  {
    id: "evt_long_merged" as EventId,
    at: at(0, "14:27"),
    sourceId: "src_github",
    type: "github.pull_request.merged",
    actor: "github:user:charlietlamb",
    person: charlie,
    title: TITLE,
    ...pr,
    data: { repo: REPO, number: NUMBER, base: "main" },
  },
];
