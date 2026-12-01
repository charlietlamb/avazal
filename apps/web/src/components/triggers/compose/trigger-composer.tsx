import { canRunTriggers } from "@avazal/schema/ambient/triggers/trigger";
import { cn } from "@avazal/ui/lib/utils";
import { RobotIcon } from "@phosphor-icons/react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { PromptInput } from "@/components/prompt/prompt-input";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { ComposeNotes } from "@/components/triggers/compose/compose-notes";
import { ComposePlus } from "@/components/triggers/compose/compose-plus";
import { PinnedNote } from "@/components/triggers/compose/pinned-note";
import { ScopeMenu } from "@/components/triggers/compose/scope-menu";
import { TimePicker } from "@/components/triggers/compose/time-picker";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { AgentIcon, agentName } from "@/components/triggers/pills/agent-icon";
import { resolvedLabel } from "@/triggers/trigger-compose";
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
  const { shownOf } = useTriggerMeta();
  const runnable = canRunTriggers(state.values.agent);
  const resolved =
    prompt.state.value.text.trim() === ""
      ? ""
      : resolvedLabel(state.values, meta.fields);
  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      <section
        className={cn(COMPOSER_CARD, "w-full rounded-window")}
        data-design="trigger-composer"
      >
        <div className="flex min-h-15 px-4 pt-3.5 pb-2">
          <PromptInput className="text-body leading-5.5" prompt={prompt} />
        </div>
        <ComposeNotes compose={compose} />
        <div
          className="flex min-w-0 items-center gap-1 px-2 pb-2"
          data-design="compose-bar"
        >
          <ComposePlus prompt={prompt} />
          <AgentPicker
            footer={
              state.pinnedAgent ? (
                <PinnedNote onUnpin={actions.unpinAgent} />
              ) : null
            }
            onChange={actions.pinAgent}
            options={meta.agents}
            trigger={
              <ComposeChip
                aria-label="Agent"
                empty={!runnable}
                icon={
                  runnable ? (
                    <AgentIcon
                      harness={shownOf(state.values.agent)}
                      size={12}
                    />
                  ) : (
                    <RobotIcon />
                  )
                }
                pinned={state.pinnedAgent}
              >
                {runnable ? agentName(shownOf(state.values.agent)) : "Agent?"}
              </ComposeChip>
            }
            value={state.values.agent}
          />
          <span className="flex-1" />
          <ScopeMenu
            admin={meta.admin}
            onChange={actions.scope}
            scope={state.scope}
          />
          <SendButton
            keys="enter"
            label={meta.editing ? "Save" : "Create"}
            onSubmit={actions.submit}
            ready={state.ready}
          />
        </div>
      </section>
      <p
        className={cn(
          "h-4 truncate px-4 text-ink-faint text-xs leading-4 transition-opacity duration-control ease-out",
          !state.fresh && "opacity-60"
        )}
        data-design="trigger-resolved"
      >
        {resolved}
      </p>
      <TimePicker prompt={prompt} zone={meta.zone} />
    </div>
  );
}
