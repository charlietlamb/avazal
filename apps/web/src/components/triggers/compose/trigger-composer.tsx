import { canRunTriggers } from "@avazal/schema/ambient/triggers/trigger";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { cn } from "@avazal/ui/lib/utils";
import { SlidersHorizontalIcon } from "@phosphor-icons/react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { PromptInput } from "@/components/prompt/prompt-input";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { ComposeNotes } from "@/components/triggers/compose/compose-notes";
import { ComposePlus } from "@/components/triggers/compose/compose-plus";
import { PinnedNote } from "@/components/triggers/compose/pinned-note";
import { ScopeMenu } from "@/components/triggers/compose/scope-menu";
import { SendChip } from "@/components/triggers/compose/send-chip";
import { WhenChip } from "@/components/triggers/compose/when-chip";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { AgentIcon, agentName } from "@/components/triggers/pills/agent-icon";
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
  const agent = shownOf(state.values.agent);
  const pinnedAgent = state.pinned.agent !== undefined;
  const runnable = canRunTriggers(state.values.agent);
  return (
    <section
      className={cn(COMPOSER_CARD, "w-full rounded-window", className)}
      data-design="trigger-composer"
    >
      <div className="flex min-h-15 px-4 pt-3.5 pb-2">
        <PromptInput className="text-body leading-5.5" prompt={prompt} />
      </div>
      <ComposeNotes compose={compose} />
      <div
        className={cn(
          "flex min-w-0 items-center gap-1 px-2 pb-2 transition-opacity duration-control ease-out",
          !state.fresh && "opacity-70"
        )}
        data-design="compose-bar"
      >
        <ComposePlus prompt={prompt} />
        <WhenChip compose={compose} />
        <AgentPicker
          footer={
            pinnedAgent ? (
              <PinnedNote onUnpin={() => actions.unpin("agent")} />
            ) : null
          }
          onChange={(next) => actions.pin("agent", next)}
          options={meta.agents}
          trigger={
            <ComposeChip
              aria-label="Agent"
              empty={!runnable}
              icon={<AgentIcon harness={agent} size={12} />}
              pinned={pinnedAgent}
            >
              {runnable ? agentName(agent) : "Agent?"}
            </ComposeChip>
          }
          value={state.values.agent}
        />
        <SendChip compose={compose} />
        <span className="flex-1" />
        <IconButton
          aria-label="Open the detailed editor"
          className="[&_svg]:size-3.5"
          onClick={actions.detailed}
          size="md"
          variant="toolbar"
        >
          <SlidersHorizontalIcon />
        </IconButton>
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
  );
}
