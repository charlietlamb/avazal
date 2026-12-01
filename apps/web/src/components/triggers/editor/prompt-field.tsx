import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { PromptInput } from "@/components/prompt/prompt-input";
import type { PromptValue } from "@/prompt/prompt-dom";
import { usePromptInput } from "@/prompt/use-prompt-input";
import { usePromptSources } from "@/triggers/use-prompt-sources";

export function PromptField({
  initial,
  onChange,
  scope,
}: {
  readonly initial: PromptValue;
  readonly onChange: (value: PromptValue) => void;
  readonly scope: TriggerScope;
}) {
  const prompt = usePromptInput({
    initial,
    label: "Prompt",
    onChange,
    placeholder:
      "What should the agent do? Type # or @ to pick a channel, person, agent or list",
    sources: usePromptSources(scope),
  });
  return (
    <PromptInput
      className="min-h-28 p-3.5 text-ink-body text-sm leading-5.5"
      prompt={prompt}
    />
  );
}
