import { Input } from "@avazal/ui/components/inputs/input";
import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { InlineTextRow } from "@/components/settings/forms/inline-text-row";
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
    <SettingsFrame.Card>
      <InlineTextRow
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
    </SettingsFrame.Card>
  );
}
