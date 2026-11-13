import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { RunSource } from "@avazal/schema/agents/runs/run";
import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { useStore } from "@tanstack/react-form";
import { credentialDetail, sourceLabel } from "@/agents/agent-labels";
import { type NewRunForm, NO_TARGET } from "@/agents/use-new-run-form";
import { AgentLabel } from "@/components/agents/agent-mark";

const required =
  (message: string) =>
  ({ value }: { value: string }) =>
    value.trim() === "" ? message : undefined;

export function NewRunFields({
  form,
  source,
  usable,
}: {
  readonly form: NewRunForm;
  readonly source: RunSource;
  readonly usable: readonly CredentialView[];
}) {
  const credentialId = useStore(
    form.store,
    (state) => state.values.credentialId
  );
  const credential = usable.find((candidate) => candidate.id === credentialId);
  const noun = credential
    ? HARNESS_INFO[credential.harness].targetLabel.toLowerCase()
    : "target";
  const targets = [
    { label: `No ${noun}`, value: NO_TARGET },
    ...(credential?.targets ?? []).map((target) => ({
      label: target.label,
      value: target.id,
    })),
  ];
  const origin = sourceLabel(source);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <form.AppField
          listeners={{
            onChange: () => form.setFieldValue("targetId", NO_TARGET),
          }}
          name="credentialId"
        >
          {(field) => (
            <field.SelectField
              label="Agent"
              options={usable.map((candidate) => ({
                label: (
                  <AgentLabel harness={candidate.harness}>
                    {credentialDetail(candidate)}
                  </AgentLabel>
                ),
                value: candidate.id,
              }))}
              placeholder="Connect an agent first"
              size="default"
            />
          )}
        </form.AppField>
        <form.AppField name="targetId">
          {(field) => (
            <field.SelectField
              label={
                credential
                  ? HARNESS_INFO[credential.harness].targetLabel
                  : "Target"
              }
              options={targets}
              size="default"
            />
          )}
        </form.AppField>
      </div>
      <form.Field
        name="prompt"
        validators={{ onSubmit: required("Tell the agent what to do.") }}
      >
        {(field) => (
          <FieldShell field={field} label="Prompt">
            {(control) => (
              <Textarea
                {...control}
                className="max-h-60 min-h-28"
                id={field.name}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="Fix the invite email matching so it ignores case."
                value={field.state.value}
              />
            )}
          </FieldShell>
        )}
      </form.Field>
      <form.AppField name="title">
        {(field) => (
          <field.TextField
            autoComplete="off"
            label="Title (optional)"
            maxLength={120}
            placeholder="Fix invite email matching"
            size="default"
          />
        )}
      </form.AppField>
      {origin === null ? null : (
        <p className="flex items-center gap-2 text-ink-muted text-xs">
          Context
          <span className="truncate rounded-sm bg-chip px-1.5 py-0.5 text-ink-secondary">
            {origin}
          </span>
        </p>
      )}
      {source._tag === "ChatThread" ? (
        <form.AppField name="bound">
          {(field) => (
            <field.SwitchField
              description="The agent posts updates and questions there, and replies reach it."
              label="Keep in this Slack thread"
            />
          )}
        </form.AppField>
      ) : null}
    </div>
  );
}
