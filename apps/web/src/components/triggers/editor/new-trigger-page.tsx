import type {
  TriggerDraft,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { agentOptions } from "@/agents/composer/agent-choices";
import { EditorFrame } from "@/components/triggers/editor/editor-frame";
import { TriggerEditor } from "@/components/triggers/editor/trigger-editor";
import { newValues, runnableAgent, valuesOf } from "@/triggers/trigger-draft";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function NewTriggerPage({
  described,
  scope,
}: {
  readonly described: TriggerDraft | undefined;
  readonly scope: TriggerScope | undefined;
}) {
  const { admin, credentials, loading } = useTriggerMeta();
  const fresh = newValues(scope === "team" && admin ? "team" : "personal");
  return (
    <EditorFrame name="New trigger">
      {loading ? null : (
        <TriggerEditor
          id={null}
          ownerId={null}
          values={
            described === undefined
              ? {
                  ...fresh,
                  agent: runnableAgent(fresh.agent, agentOptions(credentials)),
                }
              : valuesOf(described)
          }
        />
      )}
    </EditorFrame>
  );
}
