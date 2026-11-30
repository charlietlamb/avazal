import type { IdentityAudience } from "@avazal/schema/agents/identity";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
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
          <Tabs
            aria-label="Prompted by"
            className="max-w-full self-start"
            size="md"
            variant="segmented"
          >
            {AUDIENCES.map((audience) => (
              <Tabs.Tab
                active={audience === field.state.value}
                key={audience}
                onClick={() =>
                  setModel(form, form.state.values.scope, audience)
                }
              >
                <span className="truncate">
                  {audienceLabel(audience, workspace)}
                </span>
              </Tabs.Tab>
            ))}
          </Tabs>
        </LabelledRow>
      )}
    </form.Field>
  );
}
