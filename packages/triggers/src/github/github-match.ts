import type { GithubEvent } from "../schema/github-event";
import type { GithubWhen } from "../schema/github-when";
import { selects } from "../schema/selection";

const watchesEvent = (source: GithubWhen, event: GithubEvent) =>
  event.family === "pullRequests"
    ? source.pullRequests !== undefined &&
      selects(source.pullRequests, event.event)
    : source.issues !== undefined && selects(source.issues, event.event);

const watchesBranch = (source: GithubWhen, event: GithubEvent) =>
  source.branches._tag === "Any" ||
  (event.branch !== null && selects(source.branches, event.branch));

export const githubMatches = (source: GithubWhen, event: GithubEvent) =>
  watchesEvent(source, event) &&
  selects(source.repositories, event.repositoryId) &&
  watchesBranch(source, event);
