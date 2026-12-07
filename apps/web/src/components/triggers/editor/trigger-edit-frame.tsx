import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import {
  ClockIcon,
  type Icon,
  LightningIcon,
  PauseIcon,
  PlayIcon,
} from "@phosphor-icons/react";
import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { useNow } from "@/agents/use-now";
import { DeleteTriggerDialog } from "@/components/triggers/delete-trigger-dialog";
import { TriggerReconnect } from "@/components/triggers/list/trigger-reconnect";
import { TriggerMenu } from "@/components/triggers/pane/trigger-menu";
import { agentName } from "@/components/triggers/pills/agent-icon";
import { StatusDot } from "@/components/triggers/status-dot";
import { TriggersCrumbs } from "@/components/triggers/triggers-crumbs";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import { pauseOf, titleState } from "@/triggers/trigger-list";
import type { RunEntry } from "@/triggers/trigger-runs";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { useRunNow, useToggleTrigger } from "@/triggers/triggers-queries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

export type EditTab = "trigger" | "runs";

const TABS: readonly {
  readonly icon: Icon;
  readonly id: EditTab;
  readonly label: string;
}[] = [
  { icon: LightningIcon, id: "trigger", label: "Trigger" },
  { icon: ClockIcon, id: "runs", label: "Runs" },
];

function TitleAction({
  meta,
  trigger,
}: {
  readonly meta: TriggerMeta;
  readonly trigger: Trigger;
}) {
  const toggle = useToggleTrigger();
  if (pauseOf(trigger)?.reason === "key_broken") {
    return <TriggerReconnect meta={meta} trigger={trigger} />;
  }
  const PauseGlyph = trigger.enabled ? PauseIcon : PlayIcon;
  return (
    <button
      className={cn(
        buttonVariants({ size: "compact-sm", variant: "ghost" }),
        "gap-1.5 font-medium text-ink-body"
      )}
      onClick={() => toggle(trigger.id, !trigger.enabled)}
      type="button"
    >
      <PauseGlyph className="size-3 text-icon" weight="bold" />
      {trigger.enabled ? "Pause" : "Turn on"}
    </button>
  );
}

export function TriggerEditFrame({
  children,
  entries,
  meta,
  tab,
  trigger,
}: {
  readonly children: ReactNode;
  readonly entries: readonly RunEntry[];
  readonly meta: TriggerMeta;
  readonly tab: EditTab;
  readonly trigger: Trigger;
}) {
  const { paths } = useTriggersBackend();
  const now = useNow();
  const navigate = useNavigate();
  const runNow = useRunNow();
  const [removing, setRemoving] = useState<Trigger | null>(null);
  const state = titleState(
    trigger,
    entries.find(({ run }) => run !== null),
    agentName(meta.shownOf(trigger.agent)),
    now
  );
  return (
    <TriggersFrame
      actions={
        <>
          <TitleAction meta={meta} trigger={trigger} />
          <TriggerMenu
            onRemove={() => setRemoving(trigger)}
            onRun={() => runNow.mutate(trigger.id)}
            trigger={trigger}
          />
        </>
      }
      tabs={
        <Tabs
          aria-label="Trigger views"
          render={<div />}
          role="tablist"
          size="md"
          variant="underline"
        >
          {TABS.map(({ icon, id, label }) => (
            <Tabs.Tab
              active={tab === id}
              key={id}
              render={
                <Link
                  params={{ triggerId: trigger.id }}
                  search={id === "runs" ? { tab: "runs" } : {}}
                  to={paths.trigger}
                />
              }
              role="tab"
            >
              <Tabs.Icon icon={icon} />
              {label}
              {id === "runs" ? <Tabs.Count>{entries.length}</Tabs.Count> : null}
            </Tabs.Tab>
          ))}
        </Tabs>
      }
      title={
        <>
          <TriggersCrumbs name={trigger.name} />
          <span
            className="flex shrink-0 items-center gap-1.5 font-normal text-ink-muted text-xs"
            data-design="trigger-title-state"
          >
            <StatusDot tone={state.tone} />
            {state.label}
          </span>
        </>
      }
    >
      {children}
      <DeleteTriggerDialog
        onClose={() => setRemoving(null)}
        onDeleted={() => navigate({ to: paths.list })}
        trigger={removing}
      />
    </TriggersFrame>
  );
}
