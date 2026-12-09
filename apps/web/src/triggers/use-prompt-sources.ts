import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { agentOptions, fitsScope } from "@/agents/composer/agent-choices";
import type { PromptSources } from "@/prompt/prompt-suggestions";
import { placesFor } from "@/triggers/places";
import { useTriggerFeature } from "@/triggers/triggers-backend";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";

const NO_SOURCES: PromptSources = {
  agents: [],
  channels: [],
  lists: [],
  people: [],
  places: [],
};

export function usePromptSources(
  scope: TriggerScope,
  enabled = true
): PromptSources {
  const { channels, lists, people } = useTriggerFields(scope);
  const { credentials } = useTriggerMeta();
  const mentions = useTriggerFeature("mentions");
  const agents = useTriggerFeature("agents");
  const slack = useTriggerFeature("slack");
  if (!(enabled && mentions)) {
    return NO_SOURCES;
  }
  const usable = agents
    ? agentOptions(credentials).filter(fitsScope(scope))
    : [];
  return {
    agents: usable.map((option) => ({
      detail: option.badge,
      harness: option.harness,
      id: option.id,
      label: option.name,
    })),
    channels,
    lists,
    people,
    places: slack ? placesFor(scope) : [],
  };
}
