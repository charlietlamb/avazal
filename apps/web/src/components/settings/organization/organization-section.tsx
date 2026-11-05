import { permits } from "@avazal/schema/access/org-permissions";
import type { OrganizationSettings } from "@avazal/schema/organization";
import {
  type UseQueryResult,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { FormSaveActions } from "@/components/settings/form-save-actions";
import { InlineTextFormElement } from "@/components/settings/inline-text-row";
import { JoiningCard } from "@/components/settings/organization/joining-card";
import {
  WorkspaceCard,
  type WorkspaceDetails,
} from "@/components/settings/organization/workspace-card";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { authClient } from "@/lib/auth-client";
import { unwrap } from "@/lib/auth-result";
import { brandDomain } from "@/settings/brand-refresh";
import {
  type FullOrganization,
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/settings-queries";
import { useInlineTextForm } from "@/settings/use-inline-text-form";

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
    <GeneralForm
      key={formKey}
      organization={organization}
      settings={settings}
    />
  );
}
