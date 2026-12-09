import type { ChainSummary } from "@/ledger/api/contract/chain";
import type { EventData, EventId } from "@/ledger/api/contract/event";
import { at } from "@/ledger/api/mock/clock";
import {
  type EventSpec,
  ticketRef,
} from "@/ledger/api/mock/seed/event-builder";
import { charlie, priya } from "@/ledger/api/mock/seed/people";

const KEY = "AUT-40";
const TITLE = "Usage-based seats for Autumn";
const REPO = "autumn/autumn";
const NUMBER = 6864;
const HEADS = [
  "9510d43a1b2c",
  "b7edc22a1b2c",
  "454238da1b2c",
  "5c0ffeea1b2c",
] as const;
const MERGE = "183c92ba1b2c";
const DAY = 5;
const CHECKS = ["CI / test", "CI / lint", "CI / types"] as const;

const pr = {
  subject: `github:${REPO}/pull/${NUMBER}`,
  url: `https://github.com/${REPO}/pull/${NUMBER}`,
};

const spec = (
  id: string,
  time: string,
  event: Omit<EventSpec, "id" | "at" | "sourceId" | "refs"> & {
    readonly sourceId?: string;
  }
): EventSpec => ({
  id: `evt_aut40_${id}` as EventId,
  at: at(DAY, time),
  sourceId: "src_github",
  refs: [ticketRef(KEY, "fixes")],
  actor: "github:user:charlietlamb",
  person: charlie,
  ...event,
});

const pull = (id: string, time: string, type: string, data: EventData) =>
  spec(id, time, {
    type: `github.pull_request.${type}`,
    title: TITLE,
    ...pr,
    data: {
      repo: REPO,
      number: NUMBER,
      headRef: "aut-40",
      base: "dev",
      ...data,
    },
  });

const checks = (sha: string, time: string, branch = "aut-40") =>
  CHECKS.map((name, index) =>
    spec(`check_${sha}_${index}`, time, {
      type: "github.check_run.completed",
      subject: `github:${REPO}/check_run/${sha}${index}`,
      title: name,
      url: `https://github.com/${REPO}/runs/${sha}${index}`,
      data: {
        repo: REPO,
        sha,
        branch,
        name,
        conclusion: "success",
        app: "github-actions",
      },
    })
  );

const deploy = (
  id: string,
  time: string,
  kind: string,
  environment: string,
  sha: string
) =>
  spec(`deploy_${id}`, time, {
    type: `github.${kind}.success`,
    subject: `github:${REPO}/deployments/${id}`,
    title: `Deployment to ${environment}: success`,
    url: `https://${id}.vercel.app`,
    data: { repo: REPO, sha, environment, state: "success" },
  });

export const autumnChain: ChainSummary = {
  id: KEY,
  key: KEY,
  title: TITLE,
  state: "in_progress",
  sources: ["linear", "slack", "github"],
  people: [charlie, priya],
  lastEventAt: at(DAY, "19:40"),
  url: `https://linear.app/autumn/issue/${KEY}`,
};

export const seedAutumnChain = (): EventSpec[] => [
  spec("moved", "18:01", {
    sourceId: "src_linear",
    type: "linear.issue.moved",
    subject: `linear:${KEY}`,
    title: TITLE,
    url: autumnChain.url,
    data: { key: KEY, state: "In Progress", stateType: "started" },
  }),
  spec("slack", "18:04", {
    sourceId: "src_slack",
    type: "slack.message.posted",
    actor: "slack:user:T01:U02",
    person: priya,
    subject: "slack:T01/C02/aut40",
    title: "Message",
    url: "https://autumn.slack.com/archives/C02/p1765130640000100",
    text: `Picking up ${KEY} now`,
    data: { channel: "team" },
  }),
  pull("opened", "18:10", "opened", { headSha: HEADS[0], state: "open" }),
  ...checks(HEADS[0], "18:16"),
  deploy("preview-1", "18:18", "preview", "Preview – autumn-vite", HEADS[0]),
  pull("pushed1", "18:40", "pushed", { headSha: HEADS[1] }),
  ...checks(HEADS[1], "18:46"),
  deploy("preview-2", "18:48", "preview", "Preview – autumn-vite", HEADS[1]),
  pull("pushed2", "19:02", "pushed", { headSha: HEADS[2] }),
  ...checks(HEADS[2], "19:08"),
  pull("pushed3", "19:15", "pushed", { headSha: HEADS[3] }),
  ...checks(HEADS[3], "19:20"),
  pull("merged", "19:25", "merged", {
    headSha: HEADS[3],
    mergeCommitSha: MERGE,
    state: "merged",
  }),
  spec("push_dev", "19:25", {
    type: "github.commit.pushed",
    subject: `github:${REPO}/commit/${MERGE}`,
    title: `Usage-based seats (#${NUMBER})`,
    url: `https://github.com/${REPO}/commit/${MERGE}`,
    data: { repo: REPO, sha: MERGE, branch: "dev" },
  }),
  ...checks(MERGE, "19:32", "dev"),
  deploy("staging-docs", "19:38", "preview", "staging - apps/docs", MERGE),
  deploy("staging-vite", "19:40", "preview", "staging – autumn-vite", MERGE),
];
