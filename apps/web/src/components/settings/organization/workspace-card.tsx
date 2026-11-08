import { Input } from "@avazal/ui/components/inputs/input";
import { List } from "@avazal/ui/components/list/list";
import { InlineTextRow } from "@/components/settings/forms/inline-text-row";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { LogoRow } from "@/components/settings/organization/logo-row";
import type {
  InlineSaveState,
  InlineTextForm,
} from "@/settings/forms/use-inline-text-form";

const NAME_MAX = 64;
const SLUG_ID = "organization-slug";

export interface WorkspaceDetails {
  readonly domain: string | null;
  readonly logo: string | null;
  readonly metadata: unknown;
  readonly name: string;
  readonly slug: string;
}

export function WorkspaceCard({
  form,
  manager,
  saveState,
  workspace,
}: {
  readonly form: InlineTextForm;
  readonly manager: boolean;
  readonly saveState: InlineSaveState;
  readonly workspace: WorkspaceDetails;
}) {
  return (
    <SettingsCard>
      <InlineTextRow
        description={
          manager
            ? "Shown to everyone in the workspace."
            : "Only owners and admins can rename the workspace."
        }
        disabled={!manager}
        form={form}
        id="organization-name"
        label="Name"
        maxLength={NAME_MAX}
        saveState={saveState}
      />
      <LogoRow
        domain={workspace.domain}
        logo={workspace.logo}
        manager={manager}
        metadata={workspace.metadata}
        name={workspace.name}
      />
      <List.Row>
        <List.Content>
          <List.Title>
            <label htmlFor={SLUG_ID}>Slug</label>
          </List.Title>
          <List.Description>
            The workspace's permanent identifier.
          </List.Description>
        </List.Content>
        <SettingsLane kind="control">
          <Input
            className="h-7.5 w-60 rounded-control px-2.5 font-mono text-ink-muted text-label"
            id={SLUG_ID}
            readOnly
            value={workspace.slug}
          />
        </SettingsLane>
      </List.Row>
    </SettingsCard>
  );
}
