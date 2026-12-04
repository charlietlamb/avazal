import { canRunTriggers } from "@avazal/schema/ambient/triggers/trigger";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { PlugIcon } from "@phosphor-icons/react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { PromptInput } from "@/components/prompt/prompt-input";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { ComposeNotes } from "@/components/triggers/compose/compose-notes";
import { TimePicker } from "@/components/triggers/compose/time-picker";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { AgentIcon, agentName } from "@/components/triggers/pills/agent-icon";
import { WhenMenu } from "@/components/triggers/when/when-menu";
import { shownModel } from "@/triggers/agent-menu";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerComposer({
  className,
  compose,
}: {
  readonly className?: string;
  readonly compose: TriggerCompose;
}) {
  const { actions, meta, prompt, state } = compose;
  const { harnessOf, shownOf } = useTriggerMeta();
  const { agent } = state.values;
  const runnable = canRunTriggers(agent);
  const harness = shownOf(agent);
  const model = shownModel(harnessOf(agent), agent);
  const hint = state.clarify;
  return (
    <div className={cn("flex w-full flex-col", className)}>
      <section
        className={cn(COMPOSER_CARD, "w-full rounded-window")}
        data-design="trigger-composer"
      >
        <div className="flex items-center gap-1 pt-2.5 pr-2.5 pl-3">
          <span className="pr-0.5 text-ink-faint text-label leading-4.5">
            When
          </span>
          <WhenMenu
            onChange={actions.when}
            scope={state.scope}
            when={state.values.when}
          />
        </div>
        <div className="flex px-4 pt-2 pb-1.5">
          <PromptInput className="text-title leading-5.5" prompt={prompt} />
        </div>
        <ComposeNotes compose={compose} />
        <div
          className="flex min-w-0 items-center gap-1 px-2 pt-1.5 pb-2"
          data-design="compose-bar"
        >
          <AgentPicker
            onChange={actions.pinAgent}
            options={meta.agents}
            scope={state.scope}
            trigger={
              <ComposeChip
                aria-label="Model"
                icon={
                  runnable ? (
                    <AgentIcon harness={harness} size={12} />
                  ) : (
                    <PlugIcon className="size-3 text-icon" />
                  )
                }
              >
                {runnable ? (model ?? agentName(harness)) : "Connect an agent"}
              </ComposeChip>
            }
            value={agent}
          />
          <span className="flex-1" />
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
            <TooltipContent data-design="create-tooltip">{hint}</TooltipContent>
          </Tooltip>
        </div>
      </section>
      <TimePicker prompt={prompt} zone={meta.zone} />
    </div>
  );
}
