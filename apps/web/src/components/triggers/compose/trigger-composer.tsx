import { canRunTriggers } from "@avazal/schema/ambient/triggers/trigger";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import { PlugIcon } from "@phosphor-icons/react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { PromptInput } from "@/components/prompt/prompt-input";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { ComposeNotes } from "@/components/triggers/compose/compose-notes";
import { ComposePlus } from "@/components/triggers/compose/compose-plus";
import { GithubDraftFields } from "@/components/triggers/compose/github-draft-fields";
import { GithubTriggerSetup } from "@/components/triggers/compose/github-trigger-setup";
import { ScopeMenu } from "@/components/triggers/compose/scope-menu";
import { SensitivityChip } from "@/components/triggers/compose/sensitivity-chip";
import { TimePicker } from "@/components/triggers/compose/time-picker";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { AgentIcon, agentName } from "@/components/triggers/pills/agent-icon";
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
  const runnable = canRunTriggers(state.values.agent);
  const harness = shownOf(state.values.agent);
  const model = shownModel(harnessOf(state.values.agent), state.values.agent);
  const hint = state.clarify;
  return (
    <div className={cn("flex w-full flex-col", className)}>
      <section
        className={cn(COMPOSER_CARD, "w-full rounded-window")}
        data-design="trigger-composer"
      >
        <div
          className={
            state.github === null
              ? "flex min-h-15 px-4 pt-3.5 pb-2"
              : "flex min-h-11 px-3.5 py-3"
          }
        >
          <PromptInput className="text-title leading-5.5" prompt={prompt} />
        </div>
        <ComposeNotes compose={compose} />
        {state.github === null ? (
          <div
            className="flex min-w-0 items-center gap-1 px-2 pb-2"
            data-design="compose-bar"
          >
            <ComposePlus prompt={prompt} />
            <AgentPicker
              onChange={actions.pinAgent}
              options={meta.agents}
              scope={state.scope}
              trigger={
                <ComposeChip
                  aria-label="Agent"
                  empty={!runnable}
                  icon={
                    runnable ? (
                      <AgentIcon harness={harness} size={12} />
                    ) : (
                      <PlugIcon />
                    )
                  }
                >
                  {runnable ? agentName(harness) : "Connect an agent"}
                  {model === null ? null : (
                    <span className="text-ink-faint"> · {model}</span>
                  )}
                </ComposeChip>
              }
              value={state.values.agent}
            />
            {state.values.kind === "message" ? (
              <SensitivityChip compose={compose} />
            ) : null}
            <span className="flex-1" />
            <ScopeMenu
              admin={meta.admin}
              onChange={actions.scope}
              scope={state.scope}
            />
            <Tooltip disabled={hint === null}>
              <TooltipTrigger
                render={
                  <span
                    className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40 [&_button:disabled]:pointer-events-none"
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
          </div>
        ) : (
          <GithubDraftFields
            actions={state.github.actions}
            pending={!state.fresh}
            reply={state.github.reply}
          />
        )}
      </section>
      <GithubTriggerSetup compose={compose} />
      <TimePicker prompt={prompt} zone={meta.zone} />
    </div>
  );
}
