import { fixtureEvent } from "../../../fixtures/fixture-event";
import type { Org, Person, Repo } from "./types";

export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

export const eventKey = (org: Org, ...parts: (string | number)[]) =>
  [org.slug, ...parts].join("|");

export const ticketUrl = (org: Org, ticket: string, title: string) =>
  `https://linear.app/${org.workspace}/issue/${ticket}/${slug(title)}`;

export const prUrl = (repo: Repo, number: number) =>
  `https://github.com/${repo.full}/pull/${number}`;

export const prSubject = (repo: Repo, number: number) =>
  `github:${repo.full}/pull/${number}`;

export interface TicketDraft {
  readonly actor: Person;
  readonly assignee: Person;
  readonly creator: Person;
  readonly key: string;
  readonly kind: "created" | "updated";
  readonly state: string;
  readonly t: number;
  readonly text?: string;
  readonly title: string;
}

export const linearEvent = (org: Org, d: TicketDraft) =>
  fixtureEvent(org.n, "generic", eventKey(org, "linear", d.key, d.state), d.t, {
    type: `linear.issue.${d.kind}`,
    subject: `linear:${d.key}`,
    actor: d.actor.linear,
    title: d.title,
    text: d.text,
    url: ticketUrl(org, d.key, d.title),
    data: {
      identifier: d.key,
      title: d.title,
      team: d.key.split("-")[0],
      state: d.state,
      creatorEmail: d.creator.email,
      assigneeEmail: d.assignee.email,
      actor: { name: d.actor.name, email: d.actor.email },
    },
  });

export interface PrDraft {
  readonly author: Person;
  readonly body?: string;
  readonly branch: string;
  readonly kind: "opened" | "merged";
  readonly number: number;
  readonly repo: Repo;
  readonly sha?: string;
  readonly t: number;
  readonly title: string;
}

export const prEvent = (org: Org, d: PrDraft) => {
  const subject = prSubject(d.repo, d.number);
  const base = { number: d.number, repo: d.repo.full };
  return fixtureEvent(
    org.n,
    "github",
    eventKey(org, "pr", d.kind, subject),
    d.t,
    {
      subject,
      type: `github.pull_request.${d.kind}`,
      actor: d.author.github,
      title: d.kind === "merged" ? `Merged #${d.number}: ${d.title}` : d.title,
      text: d.body,
      url: prUrl(d.repo, d.number),
      data:
        d.kind === "merged"
          ? { ...base, mergeCommitSha: d.sha }
          : { ...base, headRef: d.branch, baseRef: "main" },
    }
  );
};

export interface CommitDraft {
  readonly branch: string;
  readonly by: Person;
  readonly message: string;
  readonly repo: Repo;
  readonly sha: string;
  readonly t: number;
}

export const commitEvent = (org: Org, d: CommitDraft) => {
  const author =
    d.by.git[Number.parseInt(d.sha.slice(0, 2), 16) % d.by.git.length];
  return fixtureEvent(org.n, "github", eventKey(org, "commit", d.sha), d.t, {
    type: "github.commit.pushed",
    subject: `github:${d.repo.full}/commit/${d.sha}`,
    actor: author?.key,
    title: d.message,
    url: `https://github.com/${d.repo.full}/commit/${d.sha}`,
    data: {
      sha: d.sha,
      branch: d.branch,
      authorName: d.by.name,
      authorEmail: author?.email,
    },
  });
};
