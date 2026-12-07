import { Button } from "@avazal/ui/components/buttons/button";
import { useStore } from "@tanstack/react-form";
import { OAuthAnswered } from "@/components/oauth/oauth-answered";
import { OAuthDetails } from "@/components/oauth/oauth-details";
import { OAuthFrame } from "@/components/oauth/oauth-frame";
import { OAuthMarks } from "@/components/oauth/oauth-marks";
import { OAuthScopeList } from "@/components/oauth/oauth-scope-list";
import type { OAuthUser, Organization } from "@/components/oauth/oauth-types";
import { ScopePicker } from "@/components/settings/api-keys/scope-picker";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";
import type { OAuthApp } from "@/oauth/oauth-api";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import { appName, type OAuthRequest } from "@/oauth/oauth-request";
import { useOAuthConsent } from "@/oauth/use-oauth-consent";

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
  issuer,
  organizations,
  request,
  selectedId,
  user,
}: {
  readonly activeId: string | null;
  readonly app: OAuthApp | undefined;
  readonly issuer: OAuthIssuer;
  readonly organizations: readonly Organization[];
  readonly request: OAuthRequest;
  readonly selectedId: string;
  readonly user: OAuthUser;
}) {
  const name = appName(app);
  const { answer, areas, deny, failed, form, leaving } = useOAuthConsent(
    issuer,
    request,
    activeId,
    selectedId
  );
  const empty = useStore(
    form.store,
    (state) => issuer.scopeGroups === null && state.values.scopes.length === 0
  );
  if (answer !== undefined) {
    return (
      <OAuthAnswered
        answer={answer}
        app={app}
        redirectHost={request.redirectHost}
      />
    );
  }
  const only = organizations.length === 1 ? organizations[0] : undefined;
  return (
    <OAuthFrame
      mark={<OAuthMarks app={app} />}
      title={`Connect ${name} to Avazal`}
    >
      <form
        className="flex flex-col gap-6 pt-7"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit().catch(() => undefined);
        }}
      >
        <OAuthDetails
          redirectHost={request.redirectHost}
          user={user}
          workspace={only}
        />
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
        {issuer.scopeGroups === null ? (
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
            groups={issuer.scopeGroups}
            requested={request.requested}
          />
        )}
        {failed ? (
          <p className="text-destructive text-xs" role="alert">
            Couldn't connect {name}. Go back to it and try again.
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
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
      <p className="pt-4 text-center text-ink-faint text-xs leading-4">
        Disconnect anytime in Settings → API keys
      </p>
    </OAuthFrame>
  );
}
