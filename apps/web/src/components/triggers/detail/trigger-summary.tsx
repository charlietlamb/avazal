import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Button } from "@avazal/ui/components/buttons/button";
import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import { PromptText } from "@/components/prompt/prompt-text";
import { WhenChip } from "@/components/triggers/when/when-chip";
import { valuesOf } from "@/triggers/trigger-draft";
import { useWhenOptions } from "@/triggers/use-when-options";

export function TriggerSummary({
  onEdit,
  trigger,
}: {
  readonly onEdit: (() => void) | null;
  readonly trigger: Trigger;
}) {
  const { names } = useWhenOptions(trigger.scope);
  return (
    <ComposerFrame data-design="trigger-summary">
      <ComposerFrame.Field label="When">
        <WhenChip
          className="pointer-events-none"
          disabled
          names={names}
          when={valuesOf(trigger).when}
        />
      </ComposerFrame.Field>
      <ComposerFrame.Prompt>
        <PromptText
          className="text-ink text-title leading-5.5"
          value={{ refs: trigger.refs ?? [], text: trigger.prompt }}
        />
      </ComposerFrame.Prompt>
      {onEdit === null ? null : (
        <ComposerFrame.Bar>
          <ComposerFrame.Spacer />
          <Button onClick={onEdit} size="mail-sm" variant="outline">
            Edit
          </Button>
        </ComposerFrame.Bar>
      )}
    </ComposerFrame>
  );
}
