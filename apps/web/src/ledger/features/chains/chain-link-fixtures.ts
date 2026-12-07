import type { EventView } from "@/ledger/api/contract/event";

let seq = 0;

export const event = (
  type: string,
  subject: string,
  data: EventView["data"] = {},
  url?: string
): EventView => {
  seq += 1;
  return {
    id: `evt_${seq}`,
    seq,
    organizationId: "org",
    sourceId: "src",
    type,
    subject,
    title: "Title",
    occurredAt: "2026-12-01T10:00:00Z",
    receivedAt: "2026-12-01T10:00:00Z",
    timeSource: "provided",
    refs: [],
    data,
    ...(url ? { url } : {}),
  };
};

export const REPO = "autumn/autumn";
export const PR = `github:${REPO}/pull/6864`;
export const PR_URL = "https://github.com/autumn/autumn/pull/6864";
export const HEADS = ["9510d43aa", "b7edc22bb", "454238dcc", "a11ce00dd"];
const MERGE = "183c92bee";
export const PASSED = ["success", "success", "success"];

export const pull = (type: string, data: EventView["data"]) =>
  event(
    `github.pull_request.${type}`,
    PR,
    { repo: REPO, number: 6864, headRef: "aut-40", base: "dev", ...data },
    PR_URL
  );

export const suites = (
  sha: string | undefined,
  conclusions: readonly string[],
  branch = "aut-40"
) =>
  conclusions.map((conclusion, index) =>
    event(
      "github.check_suite.completed",
      `github:${REPO}/check_suite/${sha}${index}`,
      { repo: REPO, sha: sha ?? "", branch, conclusion },
      `https://github.com/${REPO}/runs/${sha}${index}`
    )
  );

export const deploy = (kind: string, environment: string, sha: string) =>
  event(
    `github.${kind}.success`,
    `github:${REPO}/deployments/${environment}${sha}`,
    { repo: REPO, sha, environment },
    `https://${environment.replaceAll(" ", "")}.example/${sha}`
  );

export const pushed = (sha: string, branch: string) =>
  event(
    "github.commit.pushed",
    `github:${REPO}/commit/${sha}`,
    { repo: REPO, sha, branch },
    `https://github.com/${REPO}/commit/${sha}`
  );

export const autumnChain = [
  event("linear.issue.moved", "linear:AUT-40", {
    state: "In Progress",
    stateType: "started",
  }),
  event("slack.message.posted", "slack:T1/C1/1", { channelName: "team" }),
  ...HEADS.flatMap((headSha, index) => [
    pull(index === 0 ? "opened" : "pushed", { headSha, state: "open" }),
    ...suites(headSha, PASSED),
    ...(index < 2 ? [deploy("preview", "Preview – autumn-vite", headSha)] : []),
  ]),
  pull("merged", {
    headSha: HEADS[3] ?? "",
    mergeCommitSha: MERGE,
    state: "merged",
  }),
  pushed(MERGE, "dev"),
  ...suites(MERGE, PASSED, "dev"),
  deploy("preview", "staging - apps/docs", MERGE),
  deploy("preview", "staging – autumn-vite", MERGE),
];
