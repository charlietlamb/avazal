import type { EventInput } from "../../src/event";
import { deliver } from "./delivery";

const githubUrl = (repo: string) => `https://github.com/${repo}`;

export const pull = (repo: string, number: number) => ({
  repo,
  number,
  subject: `github:${repo}/pull/${number}`,
  url: `${githubUrl(repo)}/pull/${number}`,
});

type Pull = ReturnType<typeof pull>;

interface PullUpdate {
  readonly action?: "opened" | "synchronize" | "closed";
  readonly body: string;
  readonly commitMessage?: string;
  readonly occurredAt: string;
  readonly sha?: string;
  readonly title: string;
  readonly user?: number;
}

export const pullRequest = (
  id: string,
  pr: Pull,
  {
    action = "opened",
    occurredAt,
    title,
    body,
    user = 27_610,
    sha,
    commitMessage,
  }: PullUpdate
) => {
  const merged = action === "closed";
  const type = merged ? "merged" : action;
  const sender = { id: user, login: `orchid-user-${user}` };
  const data = sha ? { sha } : undefined;
  return deliver(
    id,
    "github",
    {
      type: `github.pull_request.${type}`,
      subject: pr.subject,
      occurredAt,
      actor: `github:user:${user}`,
      title,
      text: commitMessage ?? body,
      url: pr.url,
      ...(data ? { data } : {}),
    },
    {
      event: "pull_request",
      payload: {
        action,
        number: pr.number,
        repository: { full_name: pr.repo, html_url: githubUrl(pr.repo) },
        sender,
        pull_request: {
          number: pr.number,
          title,
          body,
          html_url: pr.url,
          user: sender,
          updated_at: occurredAt,
          merged,
          merged_at: merged ? occurredAt : null,
          ...(action === "opened" ? { created_at: occurredAt } : {}),
          ...(sha ? { head: { sha } } : {}),
        },
      },
    }
  );
};

export const deployment = (
  id: string,
  repo: string,
  number: number,
  occurredAt: string,
  pulls: readonly Pull[]
) => {
  const subject = `github:${repo}/deployments/${number}`;
  const environment = "production";
  const sha = number.toString(16).padStart(40, "0");
  const manifest = pulls.map(({ url }) => url);
  const refs: EventInput["refs"] = pulls.map((pr) => ({
    to: pr.subject,
    rel: "contains",
  }));
  return deliver(
    id,
    "github",
    {
      type: "github.deployment.succeeded",
      subject,
      occurredAt,
      actor: "github:bot:release",
      title: `Production deploy ${number}`,
      data: { sha, environment, pullRequests: manifest },
      refs,
    },
    {
      event: "deployment_status",
      payload: {
        repository: { full_name: repo, html_url: githubUrl(repo) },
        deployment: {
          id: number,
          sha,
          ref: "main",
          environment,
          payload: { pull_requests: manifest },
        },
        deployment_status: {
          id: number * 10,
          state: "success",
          environment,
          created_at: occurredAt,
        },
        sender: { id: 9701, login: "release[bot]", type: "Bot" },
      },
    }
  );
};
