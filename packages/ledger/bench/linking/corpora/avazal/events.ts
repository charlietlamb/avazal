import {
  type FixtureEvent,
  fixtureEvent,
} from "../../../fixtures/fixture-event";
import type {
  SnapshotCommit,
  SnapshotIssue,
  SnapshotPullRequest,
} from "./snapshot-schema";

export const AVAZAL_ORG = "org_avazal";
export const REPO = "charlietlamb/avazal";
const TITLE_LIMIT = 300;
const SLACK_TEAM = "TAVZ";
const ENG = { id: "CENG", name: "eng" };

export const prSubject = (number: number) => `github:${REPO}/pull/${number}`;
const issueSubject = (number: number) => `github:${REPO}/issues/${number}`;
export const commitSubject = (sha: string) => `github:${REPO}/commit/${sha}`;

export const org = (event: FixtureEvent): FixtureEvent => ({
  ...event,
  orgId: AVAZAL_ORG,
});
const at = (iso: string) => Date.parse(iso);
const firstLine = (message: string) => message.split("\n")[0] ?? message;
const clip = (value: string) => value.slice(0, TITLE_LIMIT);
const optionalText = (text: string) => (text.length > 0 ? { text } : {});
export const githubActor = (login: string | null) =>
  `github:user:${login ?? "ghost"}`;

const commitActor = ({ authorLogin, authorName }: SnapshotCommit) =>
  `git:author:${authorLogin ?? authorName.replace(/\s+/gu, "-")}`;

const commitEvent = (commit: SnapshotCommit, branch: string) => {
  const { sha, message, authoredDate, authorName } = commit;
  return org(
    fixtureEvent(0, "github", `commit-${sha}`, at(authoredDate), {
      type: "github.commit.pushed",
      subject: commitSubject(sha),
      actor: commitActor(commit),
      title: clip(firstLine(message)),
      url: `https://github.com/${REPO}/commit/${sha}`,
      data: { sha, branch, authorName },
    })
  );
};

export const pullRequestEvents = (
  pr: SnapshotPullRequest,
  ownedCommits: readonly SnapshotCommit[]
): FixtureEvent[] => {
  const { number, title, body, author, mergedAt, closedAt, mergeCommit } = pr;
  const url = `https://github.com/${REPO}/pull/${number}`;
  const common = {
    subject: prSubject(number),
    actor: githubActor(author),
    url,
  };
  const ended = mergedAt ?? closedAt;
  return [
    org(
      fixtureEvent(0, "github", `pr-${number}-opened`, at(pr.createdAt), {
        ...common,
        type: "github.pull_request.opened",
        title: clip(title),
        ...optionalText(body),
        data: {
          number,
          repo: REPO,
          headRef: pr.headRef,
          baseRef: pr.baseRef,
          files: pr.files,
          commits: pr.commits
            .filter(({ authoredDate }) => authoredDate <= pr.createdAt)
            .map(({ message }) => firstLine(message)),
        },
      })
    ),
    ...(ended
      ? [
          org(
            fixtureEvent(0, "github", `pr-${number}-ended`, at(ended), {
              ...common,
              type: mergedAt
                ? "github.pull_request.merged"
                : "github.pull_request.closed",
              title: clip(
                `${mergedAt ? "Merged" : "Closed"} #${number}: ${title}`
              ),
              data: {
                number,
                repo: REPO,
                ...(mergeCommit ? { mergeCommitSha: mergeCommit } : {}),
              },
            })
          ),
        ]
      : []),
    ...ownedCommits.map((commit) => commitEvent(commit, pr.headRef)),
  ];
};

export const issueEvent = ({
  author,
  body,
  createdAt,
  number,
  title,
}: SnapshotIssue) =>
  org(
    fixtureEvent(0, "github", `issue-${number}`, at(createdAt), {
      type: "github.issue.opened",
      subject: issueSubject(number),
      actor: githubActor(author),
      title: clip(title),
      ...optionalText(body),
      url: `https://github.com/${REPO}/issues/${number}`,
      data: { number, repo: REPO },
    })
  );

export const slackTs = (createdAt: string, sequence: number) =>
  `${Math.floor(at(createdAt) / 1000)}.${String(sequence).padStart(6, "0")}`;

export const slackMessage = (
  kind: "posted" | "replied",
  login: string | null,
  ts: string,
  occurredAt: number,
  text: string,
  threadTs?: string,
  channel = ENG
) =>
  org(
    fixtureEvent(0, "slack", `slack-${ts}`, occurredAt, {
      type: `slack.message.${kind}`,
      subject: `slack:${SLACK_TEAM}/${channel.id}/${ts}`,
      actor: `slack:user:${SLACK_TEAM}:${login ?? "ghost"}`,
      title: `#${channel.name} · ${kind === "posted" ? "message" : "reply"}`,
      text,
      data: {
        channel: channel.name,
        channelId: channel.id,
        ts,
        displayName: login ?? "ghost",
        ...(threadTs ? { threadTs } : {}),
      },
    })
  );
