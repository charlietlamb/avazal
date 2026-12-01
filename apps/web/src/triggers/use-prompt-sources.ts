import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { agentOptions } from "@/agents/composer/agent-choices";
import type { PromptSources } from "@/prompt/prompt-suggestions";
import { placesFor } from "@/triggers/places";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";

export function usePromptSources(scope: TriggerScope): PromptSources {
  const { channels, lists, people } = useTriggerFields(scope);
  const { credentials } = useTriggerMeta();
  const usable = agentOptions(
    scope === "personal"
      ? credentials
      : credentials.filter((credential) => credential.shared)
  );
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
    places: placesFor(scope),
  };
}
