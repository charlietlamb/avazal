import { FieldInfo } from "@avazal/ui/components/form/field-info";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
import { ScopePicker } from "@/components/settings/api-keys/scope-picker";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";
import { scopeSummary } from "@/settings/api-keys/agent-scope-options";

export function CanField({ form }: { readonly form: IdentityForm }) {
  return (
    <form.Field
      name="permissions"
      validators={{
        onSubmit: ({ value }) =>
          value.length === 0
            ? "Give it access to at least one area."
            : undefined,
      }}
    >
      {(field) => (
        <LabelledRow hint={scopeSummary(field.state.value)} label="Can">
          <ScopePicker
            legend="Can"
            legendHidden
            onChange={field.handleChange}
            value={field.state.value}
          />
          <FieldInfo field={field} />
        </LabelledRow>
      )}
    </form.Field>
  );
}
