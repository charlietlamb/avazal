import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { TriggerDialog } from "@/components/triggers/compose/trigger-dialog";
import { DeleteTriggerDialog } from "@/components/triggers/delete-trigger-dialog";
import { TriggerProperties } from "@/components/triggers/detail/trigger-properties";
import { TriggerSummary } from "@/components/triggers/detail/trigger-summary";
import { EditorFrame } from "@/components/triggers/editor/editor-frame";
import { PaneRuns } from "@/components/triggers/pane/pane-runs";
import { TriggerMenu } from "@/components/triggers/pane/trigger-menu";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import { Panel } from "@/ledger/components/panel/panel";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { useRunNow, useTriggerQueries } from "@/triggers/triggers-queries";
import { useRunEntries, useSourceNames } from "@/triggers/use-run-entries";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerDetail({ id }: { readonly id: string }) {
  const { paths } = useTriggersBackend();
  const triggers = useQuery(useTriggerQueries().triggers());
  const meta = useTriggerMeta();
  const runs = useRunEntries();
  const names = useSourceNames(meta);
  const runNow = useRunNow();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState<Trigger | null>(null);
  const trigger = triggers.data?.find((candidate) => candidate.id === id);
  if (trigger === undefined) {
    return (
      <EditorFrame name="Trigger">
        <SettingsQueryState noun="trigger" query={triggers}>
          {() => (
            <p className="text-ink-muted text-label">
              This trigger was deleted.
            </p>
          )}
        </SettingsQueryState>
      </EditorFrame>
    );
  }
  const editable = meta.canEdit(trigger);
  const entries = runs.entries.filter(
    ({ triggerId }) => triggerId === trigger.id
  );
  const edit = () => setEditing(true);
  return (
    <TriggersFrame
      actions={
        editable ? (
          <TriggerMenu
            onEdit={edit}
            onRemove={() => setRemoving(trigger)}
            onRun={() => runNow.mutate(trigger.id)}
            trigger={trigger}
          />
        ) : undefined
      }
      name={trigger.name}
    >
      <Panel.Split data-design="trigger-detail">
        <Panel.Main className="gap-5">
          <h2 className="wrap-anywhere font-semibold text-heading/7.5 text-ink tracking-[-0.02em]">
            {trigger.name}
          </h2>
          <TriggerSummary onEdit={editable ? edit : null} trigger={trigger} />
          <div className="-mx-5">
            <PaneRuns
              editable={editable}
              entries={entries}
              names={names}
              trigger={trigger}
            />
          </div>
        </Panel.Main>
        <TriggerProperties
          editable={editable}
          entries={entries}
          meta={meta}
          trigger={trigger}
        />
      </Panel.Split>
      <TriggerDialog
        onClose={() => setEditing(false)}
        open={editing}
        trigger={trigger}
      />
      <DeleteTriggerDialog
        onClose={() => setRemoving(null)}
        onDeleted={() => navigate({ to: paths.list })}
        trigger={removing}
      />
    </TriggersFrame>
  );
}
