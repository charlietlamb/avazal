import { FieldInfo } from "@avazal/ui/components/form/field-info";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
import { PickerTrigger } from "@/components/settings/agents/identities/picker-trigger";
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
        <LabelledRow label="Can">
          <Popover>
            <PopoverTrigger
              render={
                <PickerTrigger
                  aria-invalid={field.state.meta.errors.length > 0}
                  aria-label="Can"
                  label={
                    field.state.value.length === 0
                      ? "Nothing yet"
                      : scopeSummary(field.state.value)
                  }
                />
              }
            />
            <PopoverContent align="start" className="w-110 p-4">
              <ScopePicker
                onChange={field.handleChange}
                value={field.state.value}
              />
            </PopoverContent>
          </Popover>
          <FieldInfo field={field} />
        </LabelledRow>
      )}
    </form.Field>
  );
}
