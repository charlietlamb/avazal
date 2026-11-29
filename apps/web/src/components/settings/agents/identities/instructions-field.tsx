import { MAX_INSTRUCTIONS } from "@avazal/schema/agents/identity";
import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

export function InstructionsField({ form }: { readonly form: IdentityForm }) {
  return (
    <form.Field name="instructions">
      {(field) => (
        <FieldShell
          description={`How it should behave. Agents read this from me.get. ${field.state.value.length}/${MAX_INSTRUCTIONS}`}
          field={field}
          label="Instructions"
        >
          {(control) => (
            <Textarea
              {...control}
              id={field.name}
              maxLength={MAX_INSTRUCTIONS}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="You're Charlie's coding agent. Reply in threads, keep it short."
              value={field.state.value}
            />
          )}
        </FieldShell>
      )}
    </form.Field>
  );
}
