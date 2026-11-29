import type { IdentityAudience } from "@avazal/schema/agents/identity";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
import { PickerOption } from "@/components/settings/agents/identities/picker-option";
import { PickerTrigger } from "@/components/settings/agents/identities/picker-trigger";
import { audienceLabel } from "@/settings/agents/identity-view";
import {
  type IdentityForm,
  setModel,
} from "@/settings/agents/use-agent-identities";

const AUDIENCES: readonly IdentityAudience[] = ["owner", "org"];

export function AudienceField({
  form,
  workspace,
}: {
  readonly form: IdentityForm;
  readonly workspace: string;
}) {
  return (
    <form.Field name="audience">
      {(field) => (
        <LabelledRow label="Prompted by">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <PickerTrigger
                  aria-label="Prompted by"
                  label={audienceLabel(field.state.value, workspace)}
                />
              }
            />
            <DropdownMenuContent>
              {AUDIENCES.map((audience) => (
                <PickerOption
                  key={audience}
                  label={audienceLabel(audience, workspace)}
                  onSelect={() =>
                    setModel(form, form.state.values.scope, audience)
                  }
                  selected={audience === field.state.value}
                />
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </LabelledRow>
      )}
    </form.Field>
  );
}
