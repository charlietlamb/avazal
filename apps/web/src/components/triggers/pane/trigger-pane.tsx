import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { Link, useNavigate } from "@tanstack/react-router";
import { CloseIcon } from "@/components/icons/app-icons";
import { PaneDeliveryFix } from "@/components/triggers/pane/pane-delivery-fix";
import {
  PaneNavigation,
  type TriggerNeighbors,
} from "@/components/triggers/pane/pane-navigation";
import { PaneRuns } from "@/components/triggers/pane/pane-runs";
import { PaneSensitivity } from "@/components/triggers/pane/pane-sensitivity";
import { TriggerMenu } from "@/components/triggers/pane/trigger-menu";
import { AgentIcon } from "@/components/triggers/pills/agent-icon";
import { RuleSentence } from "@/components/triggers/rule-sentence";
import { TRIGGER_DETAIL_PLANE } from "@/components/triggers/trigger-plane-style";
import { TriggerSwitch } from "@/components/triggers/trigger-switch";
import { matchesQueryOf } from "@/triggers/past-matches";
import type { RunEntry } from "@/triggers/trigger-runs";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { useRunNow } from "@/triggers/triggers-queries";
import { useSourceNames } from "@/triggers/use-run-entries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerPane({
  entries,
  meta,
  neighbors,
  onRemove,
  onSelect,
  trigger,
}: {
  readonly entries: readonly RunEntry[];
  readonly meta: TriggerMeta;
  readonly neighbors: TriggerNeighbors;
  readonly onRemove: () => void;
  readonly onSelect: (id: TriggerId) => void;
  readonly trigger: Trigger;
}) {
  const { paths } = useTriggersBackend();
  const names = useSourceNames(meta);
  const runNow = useRunNow();
  const navigate = useNavigate();
  const editable = meta.canEdit(trigger);
  const agent = meta.shownOf(trigger.agent);
  const { when } = trigger;
  const matches = matchesQueryOf(trigger.id, when);
  return (
    <SidePane
      aria-label={trigger.name}
      className={TRIGGER_DETAIL_PLANE}
      data-design="trigger-pane"
    >
      <SidePane.Header
        className="gap-1.5 border-border-subtle pr-2.5 pl-2"
        size="lg"
      >
        <PaneNavigation neighbors={neighbors} onSelect={onSelect} />
        <AgentIcon harness={agent} size={16} />
        <HeaderBar.Title className="min-w-0 flex-1 truncate font-medium text-title tracking-title">
          {trigger.name}
        </HeaderBar.Title>
        <span className="mr-1 flex">
          <TriggerSwitch editable={editable} trigger={trigger} />
        </span>
        {editable ? (
          <TriggerMenu
            onEdit={() =>
              navigate({ params: { triggerId: trigger.id }, to: paths.trigger })
            }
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
              from={paths.list}
              search={(prev) => ({ ...prev, trigger: undefined })}
              to={paths.list}
            />
          }
          size="lg"
          variant="toolbar"
        >
          <CloseIcon />
        </IconButton>
      </SidePane.Header>
      <SidePane.Body className="pt-4" key={trigger.id}>
        <RuleSentence
          agent={agent}
          className="px-5 text-message leading-5.5"
          routes={trigger.routes}
          scope={trigger.scope}
          when={when}
        />
        {runNow.isError && runNow.variables === trigger.id ? (
          <p className="px-5 pt-3 text-destructive text-label leading-5">
            Couldn’t start a run. Check the agent is connected.
          </p>
        ) : null}
        <PaneDeliveryFix
          editable={editable}
          entries={entries}
          trigger={trigger}
        />
        {matches === null ? null : (
          <PaneSensitivity
            editable={editable}
            query={matches}
            trigger={trigger}
          />
        )}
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
