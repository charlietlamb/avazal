import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { EditTrigger } from "@/components/triggers/compose/edit-trigger";
import {
  EDITOR_BODY,
  EditorFrame,
} from "@/components/triggers/editor/editor-frame";
import {
  type EditTab,
  TriggerEditFrame,
} from "@/components/triggers/editor/trigger-edit-frame";
import { TriggerEditor } from "@/components/triggers/editor/trigger-editor";
import { TriggerRunTable } from "@/components/triggers/runs/trigger-run-table";
import { valuesOf } from "@/triggers/trigger-draft";
import type { EditTriggerSearch } from "@/triggers/trigger-search";
import { useTriggerQueries } from "@/triggers/triggers-queries";
import { useRunEntries } from "@/triggers/use-run-entries";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

const NOTE = "text-ink-muted text-label";

export function EditTriggerPage({
  id,
  search,
}: {
  readonly id: string;
  readonly search: EditTriggerSearch;
}) {
  const detailed = search.detailed === true;
  const tab: EditTab = search.tab ?? "trigger";
  const triggers = useQuery(useTriggerQueries().triggers());
  const meta = useTriggerMeta();
  const runs = useRunEntries();
  const trigger = triggers.data?.find((candidate) => candidate.id === id);
  if (trigger === undefined || !meta.canEdit(trigger)) {
    return (
      <EditorFrame name={trigger?.name ?? "Trigger"}>
        <SettingsQueryState noun="trigger" query={triggers}>
          {() => (
            <p className={NOTE}>
              {trigger === undefined
                ? "This trigger was deleted."
                : "Only admins can edit team triggers."}
            </p>
          )}
        </SettingsQueryState>
      </EditorFrame>
    );
  }
  const entries = runs.entries.filter(
    ({ triggerId }) => triggerId === trigger.id
  );
  return (
    <TriggerEditFrame entries={entries} meta={meta} tab={tab} trigger={trigger}>
      <div className={cn(EDITOR_BODY, tab === "runs" && "px-6 pt-3")}>
        {tab === "runs" ? (
          <SettingsQueryState noun="runs" query={runs.query}>
            {() => <TriggerRunTable entries={entries} meta={meta} />}
          </SettingsQueryState>
        ) : null}
        {tab === "trigger" && detailed ? (
          <TriggerEditor
            id={trigger.id}
            ownerId={trigger.ownerId}
            values={valuesOf(trigger)}
          />
        ) : null}
        {tab === "trigger" && !detailed ? (
          <EditTrigger key={trigger.id} trigger={trigger} />
        ) : null}
      </div>
    </TriggerEditFrame>
  );
}
