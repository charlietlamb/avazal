import { canManageOrganization } from "@avazal/schema/organization";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
      <SettingsQueryState noun="your workspace" query={organization}>
        {(workspace) => (
          <SettingsList>
            <InlineTextRow
              description={
                manager
                  ? "Shown to everyone in the workspace."
                  : "Only owners and admins can rename the workspace."
              }
              disabled={!manager}
              id="organization-name"
              key={workspace?.name}
              label="Name"
              maxLength={NAME_MAX}
              onSave={rename}
              value={workspace?.name ?? ""}
            />
            <SettingsRow
              description="The workspace's permanent identifier."
              title="Slug"
            >
              <span className="font-mono text-ink-secondary text-xs">
                {workspace?.slug}
              </span>
            </SettingsRow>
          </SettingsList>
        )}
      </SettingsQueryState>
      <SettingsGroup
        description="Let teammates in without an invite."
        title="Joining"
      >
        <SettingsQueryState noun="joining settings" query={settings} rows={1}>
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
