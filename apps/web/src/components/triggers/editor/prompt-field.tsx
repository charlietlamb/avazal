import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { PromptInput } from "@/components/prompt/prompt-input";
import type { PromptValue } from "@/prompt/prompt-dom";
import { usePromptInput } from "@/prompt/use-prompt-input";
import { useTriggersBackend } from "@/triggers/triggers-backend";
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
  const { copy } = useTriggersBackend();
  const prompt = usePromptInput({
    initial,
    label: copy.promptLabel,
    onChange,
    placeholder: copy.prompt,
    sources: usePromptSources(scope),
  });
  return (
    <PromptInput
      className="min-h-28 p-3.5 text-ink-body text-sm leading-5.5"
      prompt={prompt}
    />
  );
}
