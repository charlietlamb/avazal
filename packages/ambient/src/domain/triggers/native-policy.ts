import type { SlackNativeSettings } from "@avazal/schema/ambient/triggers/native-slack";
import {
  hasSource,
  type Trigger,
  type TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";

export const settingsOf = (
  trigger: Pick<
    Trigger | TriggerDraft,
    "agent" | "scope" | "routes" | "when" | "refs"
  >
): SlackNativeSettings | undefined => {
  const { agent, scope, routes, when, refs } = trigger;
  if (
    agent?._tag !== "Avazal" ||
    agent.slack === undefined ||
    scope !== "personal" ||
    routes?.length !== 1 ||
    routes[0]?._tag !== "Me" ||
    (refs?.length ?? 0) !== 0 ||
    hasSource(when, "Github") ||
    (hasSource(when, "Schedule") && agent.slack.recipe === "forward")
  ) {
    return;
  }
  return agent.slack;
};
