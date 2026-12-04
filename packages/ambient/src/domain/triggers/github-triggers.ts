import {
  sourceOf,
  type Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import { githubMatches } from "@avazal/triggers/github/github-match";
import type { GithubEvent } from "@avazal/triggers/schema/github-event";
import { Option } from "effect";

const isLive = ({ enabled, paused, agent }: Trigger) =>
  enabled && paused === null && agent !== null;

export const githubTriggers = (
  triggers: readonly Trigger[],
  event: GithubEvent
): readonly Trigger[] =>
  triggers.filter(
    (trigger) =>
      isLive(trigger) &&
      Option.exists(sourceOf(trigger.when, "Github"), (source) =>
        githubMatches(source, event)
      )
  );
