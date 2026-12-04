import { Button } from "@avazal/ui/components/buttons/button";
import { useStore } from "@tanstack/react-form";
import { AccessCard } from "@/components/auth/request-access/access-card";
import { OAuthMarks } from "@/components/oauth/oauth-marks";
import { OAuthScopeList } from "@/components/oauth/oauth-scope-list";
import { ScopePicker } from "@/components/settings/api-keys/scope-picker";
import { SharedCardShell } from "@/components/shared/shared-card-shell";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";
import type { useWorkspaces } from "@/components/shell/account/use-workspaces";
import type { OAuthApp } from "@/oauth/oauth-api";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import { appName, type OAuthRequest } from "@/oauth/oauth-request";
import { useOAuthConsent } from "@/oauth/use-oauth-consent";

type Organization = ReturnType<typeof useWorkspaces>["organizations"][number];

const workspaceOption = (organization: Organization) => ({
  value: organization.id,
  label: (
    <span className="flex min-w-0 items-center gap-2">
      <OrganizationLogo
        logo={organization.logo}
        metadata={organization.metadata}
        name={organization.name}
      />
      <span className="truncate">{organization.name}</span>
    </span>
  ),
});

export function OAuthConsent({
  activeId,
  app,
  email,
  issuer,
  organizations,
  request,
  selectedId,
}: {
  readonly activeId: string | null;
  readonly app: OAuthApp | undefined;
  readonly email: string;
  readonly issuer: OAuthIssuer;
  readonly organizations: readonly Organization[];
  readonly request: OAuthRequest;
  readonly selectedId: string;
}) {
  const name = appName(app);
  const { areas, deny, failed, form, leaving } = useOAuthConsent(
    issuer,
    request,
    activeId,
    selectedId
  );
  const empty = useStore(
    form.store,
    (state) => issuer.scopeLabels === null && state.values.scopes.length === 0
  );
  const only = organizations.length === 1 ? organizations[0] : undefined;
  return (
    <SharedCardShell backdrop={null}>
      <AccessCard className="p-5 sm:p-10">
        <OAuthMarks app={app} />
        <h1 className="wrap-anywhere pt-5 font-semibold text-ink text-subject tracking-title">
          {name} wants to access Avazal
        </h1>
        <p className="pt-1.5 text-ink-muted text-message">
          Signed in as {email}
          {only === undefined ? "" : ` in ${only.name}`}. {name} will act as
          you, limited to the access below.
        </p>
        <form
          className="flex flex-col gap-5 pt-6"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit().catch(() => undefined);
          }}
        >
          {only === undefined ? (
            <form.AppField name="organizationId">
              {(field) => (
                <field.SelectField
                  label="Workspace"
                  options={organizations.map(workspaceOption)}
                  size="default"
                />
              )}
            </form.AppField>
          ) : null}
          {issuer.scopeLabels === null ? (
            <form.Field name="scopes">
              {(field) => (
                <ScopePicker
                  areas={areas}
                  legend="Access"
                  onChange={field.handleChange}
                  value={field.state.value}
                />
              )}
            </form.Field>
          ) : (
            <OAuthScopeList
              labels={issuer.scopeLabels}
              requested={request.requested}
            />
          )}
          {failed ? (
            <p className="text-destructive text-xs" role="alert">
              Couldn't connect {name}. Go back to it and try again.
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              disabled={leaving}
              onClick={deny}
              size="lg"
              type="button"
              variant="line"
            >
              Cancel
            </Button>
            <Button
              disabled={empty || leaving}
              size="lg"
              type="submit"
              variant="default"
            >
              Allow access
            </Button>
          </div>
        </form>
        <p className="pt-5 text-ink-faint text-xs leading-4">
          Only connect apps you trust.
          {request.redirectHost === null
            ? ""
            : ` You'll return to ${request.redirectHost}.`}{" "}
          Disconnect it anytime in Settings → API keys.
        </p>
      </AccessCard>
    </SharedCardShell>
  );
}
