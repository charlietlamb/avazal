import { canRunTriggers } from "@avazal/schema/ambient/triggers/trigger";
import { TRIGGER_NAME_MAX } from "@avazal/triggers/schema/trigger-text";
import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import type { ComposerFrameVariant } from "@avazal/ui/components/composer-frame/composer-frame-variant";
import { Input } from "@avazal/ui/components/inputs/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { PlugIcon } from "@phosphor-icons/react";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { PromptInput } from "@/components/prompt/prompt-input";
import { ComposeNotes } from "@/components/triggers/compose/compose-notes";
import { TimePicker } from "@/components/triggers/compose/time-picker";
import { TriggerConditionField } from "@/components/triggers/compose/trigger-condition-field";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { AgentIcon, agentName } from "@/components/triggers/pills/agent-icon";
import { WhenMenu } from "@/components/triggers/when/when-menu";
import { shownModel } from "@/triggers/agent-menu";
import { IN_AVAZAL_LABEL } from "@/triggers/gmail-trigger";
import { useTriggerFeature } from "@/triggers/triggers-backend";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerComposer({
  className,
  compose,
  variant = "card",
}: {
  readonly className?: string;
  readonly compose: TriggerCompose;
  readonly variant?: ComposerFrameVariant;
}) {
  const { actions, meta, prompt, state } = compose;
  const { harnessOf, shownOf } = useTriggerMeta();
  const agents = useTriggerFeature("agents");
  const { agent } = state.values;
  const runnable = canRunTriggers(agent);
  const harness = shownOf(agent);
  const model = shownModel(harnessOf(agent), agent);
  const hint = state.clarify;
  return (
    <div className={cn("flex w-full flex-col", className)}>
      <ComposerFrame
        className="w-full"
        data-design="trigger-composer"
        variant={variant}
      >
        <ComposerFrame.Field label="When">
          <WhenMenu
            allowGmail={!meta.editing && state.scope === "personal"}
            onChange={actions.when}
            readOnly={state.savedGmail}
            scope={state.scope}
            when={state.values.when}
          />
        </ComposerFrame.Field>
        {state.gmail ? (
          <>
            {meta.editing ? (
              <ComposerFrame.Field label="Name">
                <Input
                  aria-label="Name"
                  className="w-full"
                  maxLength={TRIGGER_NAME_MAX}
                  onChange={(event) => actions.name(event.currentTarget.value)}
                  value={state.values.name}
                />
              </ComposerFrame.Field>
            ) : null}
            <ComposerFrame.Field label="Then">
              <span className="text-ink text-label">{IN_AVAZAL_LABEL}</span>
            </ComposerFrame.Field>
          </>
        ) : (
          <>
            <TriggerConditionField
              edited={state.editedCondition}
              field={state.condition}
              onChange={actions.condition}
            />
            <ComposerFrame.Prompt>
              <PromptInput className="text-title leading-5.5" prompt={prompt} />
            </ComposerFrame.Prompt>
          </>
        )}
        <ComposeNotes compose={compose} />
        {variant === "well" ? null : (
          <ComposerFrame.Bar data-design="compose-bar">
            {agents ? (
              <AgentPicker
                onChange={actions.pinAgent}
                options={meta.agents}
                scope={state.scope}
                trigger={
                  <ComposerFrame.Chip aria-label="Model">
                    {runnable ? (
                      <AgentIcon harness={harness} size={12} />
                    ) : (
                      <PlugIcon className="size-3 text-icon" />
                    )}
                    <ComposerFrame.ChipLabel>
                      {runnable
                        ? (model ?? agentName(harness))
                        : "Connect an agent"}
                    </ComposerFrame.ChipLabel>
                    <ComposerFrame.Caret />
                  </ComposerFrame.Chip>
                }
                value={agent}
              />
            ) : null}
            <ComposerFrame.Spacer />
            <Tooltip disabled={hint === null}>
              <TooltipTrigger
                render={
                  <span
                    className={`rounded-sm outline-none ${FOCUS_RING} [&_button:disabled]:pointer-events-none`}
                    data-design="create-hint"
                    tabIndex={hint === null ? undefined : 0}
                  />
                }
              >
                <SendButton
                  keys="enter"
                  label={meta.editing ? "Save" : "Create"}
                  onSubmit={actions.submit}
                  ready={state.ready}
                />
              </TooltipTrigger>
              <TooltipContent data-design="create-tooltip">
                {hint}
              </TooltipContent>
            </Tooltip>
          </ComposerFrame.Bar>
        )}
      </ComposerFrame>
      {state.gmail ? null : <TimePicker prompt={prompt} zone={meta.zone} />}
    </div>
  );
}
