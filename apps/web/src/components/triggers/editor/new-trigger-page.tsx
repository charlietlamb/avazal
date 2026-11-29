import type {
  TriggerDraft,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { EditorFrame } from "@/components/triggers/editor/editor-frame";
import { TriggerEditor } from "@/components/triggers/editor/trigger-editor";
import { newValues, valuesOf } from "@/triggers/trigger-draft";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function NewTriggerPage({
  described,
  scope,
}: {
  readonly described: TriggerDraft | undefined;
  readonly scope: TriggerScope | undefined;
}) {
  const { admin, loading } = useTriggerMeta();
  return (
    <EditorFrame name="New trigger">
      {loading ? null : (
        <TriggerEditor
          id={null}
          ownerId={null}
          values={
            described === undefined
              ? newValues(scope === "team" && admin ? "team" : "personal")
              : valuesOf(described)
          }
        />
      )}
    </EditorFrame>
  );
}
