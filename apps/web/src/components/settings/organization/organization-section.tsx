import { permits } from "@avazal/schema/access/org-permissions";
import type { OrganizationSettings } from "@avazal/schema/organization";
import {
  type UseQueryResult,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { FormSaveActions } from "@/components/settings/forms/form-save-actions";
import { InlineTextFormElement } from "@/components/settings/forms/inline-text-row";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { JoiningCard } from "@/components/settings/organization/joining-card";
import {
  WorkspaceCard,
  type WorkspaceDetails,
} from "@/components/settings/organization/workspace-card";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import {
  type FullOrganization,
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/api/settings-queries";
import { brandDomain } from "@/settings/brand/brand-refresh";
import { canDeleteWorkspace } from "@/settings/deletion/deletion-copy";
import { useInlineTextForm } from "@/settings/forms/use-inline-text-form";
import { DeleteWorkspaceSection } from "./delete-workspace-section";

const FORM_ID = "organization-form";

const PLACEHOLDER_WORKSPACE: WorkspaceDetails = {
  domain: null,
  logo: null,
  metadata: null,
  name: "Workspace",
  slug: "workspace",
};

const workspaceDetails = (
  workspace: FullOrganization | null,
  settings: OrganizationSettings | undefined
): WorkspaceDetails => ({
  domain: settings ? brandDomain(settings) : null,
  logo: workspace?.logo ?? null,
  metadata: workspace?.metadata,
  name: workspace?.name ?? "",
  slug: workspace?.slug ?? "",
});

function GeneralForm({
  organization,
  settings,
}: {
  readonly organization: UseQueryResult<FullOrganization | null>;
  readonly settings: UseQueryResult<OrganizationSettings>;
}) {
  const queryClient = useQueryClient();
  const manager =
    settings.data !== undefined &&
    permits(settings.data.role, { organization: ["update"] });
  const workspace =
    organization.data === undefined
      ? PLACEHOLDER_WORKSPACE
      : workspaceDetails(organization.data, settings.data);
  const { form, saveState } = useInlineTextForm({
    onSave: (name) =>
      unwrap(authClient.organization.update({ data: { name } })).then(() =>
        queryClient.invalidateQueries({
          queryKey: fullOrganizationQuery.queryKey,
        })
      ),
    value: workspace.name,
  });
  const card = (
    <WorkspaceCard
      form={form}
      manager={manager}
      saveState={saveState}
      workspace={workspace}
    />
  );
  return (
    <SettingsSection
      actions={<FormSaveActions disabled={!manager} form={form} id={FORM_ID} />}
      description="Your workspace name, logo and who can join."
      section="organization"
    >
      <InlineTextFormElement form={form} id={FORM_ID}>
        <SettingsQueryState
          noun="your workspace"
          placeholder={card}
          query={organization}
        >
          {() => card}
        </SettingsQueryState>
      </InlineTextFormElement>
      <JoiningCard settings={settings} />
    </SettingsSection>
  );
}

export function OrganizationSection() {
  const settings = useQuery(organizationSettingsQuery);
  const organization = useQuery(fullOrganizationQuery);
  const formKey =
    organization.data === undefined
      ? "loading"
      : (organization.data?.id ?? "none");
  return (
    <div className="flex flex-col gap-6">
      <GeneralForm
        key={formKey}
        organization={organization}
        settings={settings}
      />
      {canDeleteWorkspace(settings.data?.role) && organization.data ? (
        <DeleteWorkspaceSection
          key={`delete-${organization.data.id}`}
          name={organization.data.name}
        />
      ) : null}
    </div>
  );
}
