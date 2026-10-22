import { Input } from "@avazal/ui/components/input";
import { InlineTextRow } from "@/components/settings/inline-text-row";
import { LogoRow } from "@/components/settings/organization/logo-row";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import type {
  InlineSaveState,
  InlineTextForm,
} from "@/settings/use-inline-text-form";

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
      <SettingsRow
        control={
          <Input
            className="h-7.5 w-60 rounded-control px-2.5 font-mono text-ink-muted text-label"
            id={SLUG_ID}
            readOnly
            value={workspace.slug}
          />
        }
        description="The workspace's permanent identifier."
        htmlFor={SLUG_ID}
        title="Slug"
      />
    </SettingsCard>
  );
}
