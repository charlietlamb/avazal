import type { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import type { GithubWhen } from "@avazal/schema/ambient/triggers/github-when";
import { selects } from "@avazal/schema/ambient/triggers/selection";
import {
  sourceOf,
  type Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import { Option } from "effect";

const watchesEvent = (source: GithubWhen, event: GithubEvent) =>
  event.family === "pullRequests"
    ? source.pullRequests !== undefined &&
      selects(source.pullRequests, event.event)
    : source.issues !== undefined && selects(source.issues, event.event);

const watchesBranch = (source: GithubWhen, event: GithubEvent) =>
  source.branches._tag === "Any" ||
  (event.branch !== null && selects(source.branches, event.branch));

const watches = (source: GithubWhen, event: GithubEvent) =>
  watchesEvent(source, event) &&
  selects(source.repositories, event.repositoryId) &&
  watchesBranch(source, event);

const isLive = ({ enabled, paused, agent }: Trigger) =>
  enabled && paused === null && agent !== null;

export const githubMatches = (
  triggers: readonly Trigger[],
  event: GithubEvent
): readonly Trigger[] =>
  triggers.filter(
    (trigger) =>
      isLive(trigger) &&
      Option.exists(sourceOf(trigger.when, "Github"), (source) =>
        watches(source, event)
      )
  );
