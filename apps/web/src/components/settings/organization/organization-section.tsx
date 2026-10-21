import {
  canManageOrganization,
  type OrganizationSettings,
} from "@avazal/schema/organization";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { darkLogoOf, WorkspaceLogo } from "@/components/mail/workspace-logo";
import { InlineTextRow } from "@/components/settings/inline-text-row";
import { DomainJoinRow } from "@/components/settings/organization/domain-join-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { authClient, unwrap } from "@/lib/auth-client";
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/settings-queries";

const NAME_MAX = 64;

const PLACEHOLDER_SETTINGS: OrganizationSettings = {
  role: "member",
  autoJoinDomain: null,
  eligibleDomain: null,
};

function WorkspaceRows({
  darkLogo,
  logo,
  manager,
  name,
  onRename,
  slug,
}: {
  readonly darkLogo: string | null;
  readonly logo: string | null;
  readonly manager: boolean;
  readonly name: string;
  readonly onRename: (name: string) => Promise<unknown>;
  readonly slug: string;
}) {
  return (
    <SettingsList>
      <InlineTextRow
        description={
          manager
            ? "Shown to everyone in the workspace."
            : "Only owners and admins can rename the workspace."
        }
        disabled={!manager}
        id="organization-name"
        key={slug}
        label="Name"
        maxLength={NAME_MAX}
        onSave={onRename}
        value={name}
      />
      <SettingsRow
        control={
          <WorkspaceLogo
            darkLogo={darkLogo}
            logo={logo}
            name={name}
            size="lg"
          />
        }
        description={
          logo
            ? "Found on your company's website."
            : "Workspaces on a company domain get its logo."
        }
        title="Logo"
      />
      <SettingsRow
        control={
          <span className="font-mono text-ink-secondary text-xs leading-5">
            {slug}
          </span>
        }
        description="The workspace's permanent identifier."
        title="Slug"
      />
    </SettingsList>
  );
}

export function OrganizationSection() {
  const queryClient = useQueryClient();
  const settings = useQuery(organizationSettingsQuery);
  const organization = useQuery(fullOrganizationQuery);
  const manager =
    settings.data !== undefined && canManageOrganization(settings.data.role);
  const rename = (name: string) =>
    unwrap(authClient.organization.update({ data: { name } })).then(() =>
      queryClient.invalidateQueries({
        queryKey: fullOrganizationQuery.queryKey,
      })
    );
  return (
    <SettingsSection
      description="Your workspace name and who can join it."
      section="organization"
    >
      <SettingsQueryState
        noun="your workspace"
        placeholder={
          <WorkspaceRows
            darkLogo={null}
            logo={null}
            manager={false}
            name="Workspace"
            onRename={rename}
            slug="workspace"
          />
        }
        query={organization}
      >
        {(workspace) => (
          <WorkspaceRows
            darkLogo={darkLogoOf(workspace?.metadata)}
            logo={workspace?.logo ?? null}
            manager={manager}
            name={workspace?.name ?? ""}
            onRename={rename}
            slug={workspace?.slug ?? ""}
          />
        )}
      </SettingsQueryState>
      <SettingsGroup
        description="Let teammates in without an invite."
        title="Joining"
      >
        <SettingsQueryState
          noun="joining settings"
          placeholder={
            <SettingsList>
              <DomainJoinRow settings={PLACEHOLDER_SETTINGS} />
            </SettingsList>
          }
          query={settings}
        >
          {(loaded) => (
            <SettingsList>
              <DomainJoinRow settings={loaded} />
            </SettingsList>
          )}
        </SettingsQueryState>
      </SettingsGroup>
    </SettingsSection>
  );
}
