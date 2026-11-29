import { useQuery } from "@tanstack/react-query";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { EditorFrame } from "@/components/triggers/editor/editor-frame";
import { TriggerEditor } from "@/components/triggers/editor/trigger-editor";
import { valuesOf } from "@/triggers/trigger-draft";
import { triggersQuery } from "@/triggers/triggers-queries";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

const NOTE = "text-ink-muted text-label";

export function EditTriggerPage({ id }: { readonly id: string }) {
  const triggers = useQuery(triggersQuery());
  const { canEdit } = useTriggerMeta();
  const trigger = triggers.data?.find((candidate) => candidate.id === id);
  return (
    <EditorFrame name={trigger?.name ?? "Trigger"} triggerId={trigger?.id}>
      <SettingsQueryState noun="trigger" query={triggers}>
        {() => {
          if (trigger === undefined) {
            return <p className={NOTE}>This trigger was deleted.</p>;
          }
          return canEdit(trigger) ? (
            <TriggerEditor
              id={trigger.id}
              ownerId={trigger.ownerId}
              values={valuesOf(trigger)}
            />
          ) : (
            <p className={NOTE}>Only admins can edit team triggers.</p>
          );
        }}
      </SettingsQueryState>
    </EditorFrame>
  );
}
