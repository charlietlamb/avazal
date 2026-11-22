import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { agentOptions, choiceOf } from "@/agents/composer/agent-choices";
import { useWorkspaceChannels } from "@/chat/channels/use-workspace-channels";
import { EditorFrame } from "@/components/triggers/editor/editor-frame";
import { TriggerEditor } from "@/components/triggers/editor/trigger-editor";
import { newValues, templateOf } from "@/triggers/trigger-draft";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function NewTriggerPage({
  scope,
  template: templateId,
}: {
  readonly scope: TriggerScope | undefined;
  readonly template: string | undefined;
}) {
  const { admin, credentials, credentialsLoading } = useTriggerMeta();
  const { channels, loading } = useWorkspaceChannels();
  const template = templateOf(templateId);
  const team = scope === "team" && admin;
  const option = agentOptions(
    credentials.filter((credential) => !team || credential.shared)
  ).find((candidate) => candidate.harness === template?.harness);
  return (
    <EditorFrame name={template?.name ?? "New trigger"}>
      {credentialsLoading || loading ? null : (
        <TriggerEditor
          id={null}
          values={newValues({
            agent: option === undefined ? null : choiceOf(option, null).pick,
            channels,
            scope: team ? "team" : "personal",
            template,
          })}
        />
      )}
    </EditorFrame>
  );
}
