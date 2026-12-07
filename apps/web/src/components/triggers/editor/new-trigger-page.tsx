import { agentOptions } from "@/agents/composer/agent-choices";
import { EditorFrame } from "@/components/triggers/editor/editor-frame";
import { TriggerEditor } from "@/components/triggers/editor/trigger-editor";
import { newValues, runnableAgent, valuesOf } from "@/triggers/trigger-draft";
import type { NewTriggerSearch } from "@/triggers/trigger-search";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function NewTriggerPage({
  search: { draft, scope },
}: {
  readonly search: NewTriggerSearch;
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
            draft === undefined
              ? {
                  ...fresh,
                  agent: runnableAgent(fresh.agent, agentOptions(credentials)),
                }
              : valuesOf(draft)
          }
        />
      )}
    </EditorFrame>
  );
}
