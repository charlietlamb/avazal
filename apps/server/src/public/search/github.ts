import type { PublicGithubResult } from "@avazal/schema/public/search";
import type { GithubCandidate } from "@avazal/schema/tasks/work";

export const githubResult = (
  candidate: GithubCandidate
): PublicGithubResult => ({
  _tag: "GitHub",
  id: candidate.url,
  url: candidate.url,
  source: "github",
  title: candidate.title,
  kind: candidate.kind === "pull" ? "pull_request" : "branch",
  repository: candidate.repository,
  number: candidate.number,
});

export const matchesQuery = (q: string) => (result: PublicGithubResult) =>
  `${result.title} ${result.repository}`
    .toLowerCase()
    .includes(q.toLowerCase());
