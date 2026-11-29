import type { IdentityScope } from "@avazal/schema/agents/identity";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
import {
  type IdentityForm,
  setModel,
} from "@/settings/agents/use-agent-identities";

const SCOPES: Record<IdentityScope, string> = {
  personal: "Personal",
  org: "Org",
};

export function ScopeField({
  form,
  workspace,
}: {
  readonly form: IdentityForm;
  readonly workspace: string;
}) {
  return (
    <form.Field name="scope">
      {(field) => (
        <LabelledRow
          hint={
            field.state.value === "org"
              ? `Anyone in ${workspace} can prompt it`
              : "Only you can prompt it"
          }
          label="Scope"
        >
          <Tabs
            aria-label="Scope"
            className="self-start"
            size="md"
            variant="segmented"
          >
            {(Object.keys(SCOPES) as IdentityScope[]).map((scope) => (
              <Tabs.Tab
                active={scope === field.state.value}
                key={scope}
                onClick={() =>
                  setModel(form, scope, scope === "org" ? "org" : "owner")
                }
              >
                {SCOPES[scope]}
              </Tabs.Tab>
            ))}
          </Tabs>
        </LabelledRow>
      )}
    </form.Field>
  );
}
