import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { Link } from "@tanstack/react-router";
import { CloseIcon } from "@/components/icons/app-icons";
import { PaneRuns } from "@/components/triggers/pane/pane-runs";
import { PaneSensitivity } from "@/components/triggers/pane/pane-sensitivity";
import { TriggerMenu } from "@/components/triggers/pane/trigger-menu";
import { AgentIcon } from "@/components/triggers/pills/agent-icon";
import { RuleSentence } from "@/components/triggers/rule-sentence";
import { TRIGGER_PLANE } from "@/components/triggers/trigger-plane-style";
import { TriggerSwitch } from "@/components/triggers/trigger-switch";
import type { RunEntry } from "@/triggers/trigger-runs";
import { useRunNow } from "@/triggers/triggers-queries";
import { useSourceNames } from "@/triggers/use-run-entries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerPane({
  entries,
  meta,
  onRemove,
  trigger,
}: {
  readonly entries: readonly RunEntry[];
  readonly meta: TriggerMeta;
  readonly onRemove: () => void;
  readonly trigger: Trigger;
}) {
  const names = useSourceNames(meta);
  const runNow = useRunNow();
  const editable = meta.canEdit(trigger);
  const agent = meta.shownOf(trigger.agent);
  const { when } = trigger;
  return (
    <SidePane
      aria-label={trigger.name}
      className={TRIGGER_PLANE}
      data-design="trigger-pane"
    >
      <SidePane.Header
        className="gap-1.5 border-border-subtle pr-2.5 pl-2"
        size="lg"
      >
        <AgentIcon harness={agent} size={16} />
        <HeaderBar.Title className="min-w-0 flex-1 truncate font-medium text-[15px] tracking-[-0.01em]">
          {trigger.name}
        </HeaderBar.Title>
        <span className="mr-1 flex">
          <TriggerSwitch editable={editable} trigger={trigger} />
        </span>
        {editable ? (
          <TriggerMenu
            onRemove={onRemove}
            onRun={() => runNow.mutate(trigger.id)}
            trigger={trigger}
          />
        ) : null}
        <IconButton
          aria-label="Close trigger"
          className="[&_svg]:size-3.5"
          nativeButton={false}
          render={
            <Link
              from="/settings/triggers"
              search={(prev) => ({ ...prev, trigger: undefined })}
              to="/settings/triggers"
            />
          }
          size="lg"
          variant="toolbar"
        >
          <CloseIcon />
        </IconButton>
      </SidePane.Header>
      <SidePane.Body className="pt-4">
        <RuleSentence
          agent={agent}
          className="px-5 text-message leading-5.5"
          routes={trigger.routes}
          scope={trigger.scope}
          when={when}
        />
        {runNow.isError ? (
          <p className="px-5 pt-3 text-destructive text-label leading-5">
            Couldn’t start a run. Check the agent is connected.
          </p>
        ) : null}
        {when._tag === "Message" ? (
          <PaneSensitivity
            conditions={when.conditions}
            editable={editable}
            trigger={trigger}
          />
        ) : null}
        <PaneRuns
          editable={editable}
          entries={entries}
          names={names}
          trigger={trigger}
        />
      </SidePane.Body>
    </SidePane>
  );
}
