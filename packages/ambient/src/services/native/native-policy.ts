import type { SlackNativeSettings } from "@avazal/schema/ambient/triggers/native-slack";
import type {
  Trigger,
  TriggerDraft,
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
    (when._tag === "Schedule" && agent.slack.recipe === "forward")
  ) {
    return;
  }
  return agent.slack;
};
