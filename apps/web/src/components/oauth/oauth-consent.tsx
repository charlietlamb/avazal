import { Button } from "@avazal/ui/components/buttons/button";
import { useStore } from "@tanstack/react-form";
import { OAuthAnswered } from "@/components/oauth/oauth-answered";
import { OAuthDetails } from "@/components/oauth/oauth-details";
import { OAuthFrame } from "@/components/oauth/oauth-frame";
import { OAuthMarks } from "@/components/oauth/oauth-marks";
import { OAuthRow } from "@/components/oauth/oauth-row";
import { OAuthScopeList } from "@/components/oauth/oauth-scope-list";
import type { OAuthUser, Organization } from "@/components/oauth/oauth-types";
import { OAuthWorkspace } from "@/components/oauth/oauth-workspace";
import { ScopePicker } from "@/components/settings/api-keys/scope-picker";
import type { OAuthApp } from "@/oauth/oauth-api";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import { appName, type OAuthRequest } from "@/oauth/oauth-request";
import { useOAuthConsent } from "@/oauth/use-oauth-consent";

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
  return (
    <OAuthFrame
      host={request.redirectHost}
      mark={<OAuthMarks app={app} />}
      title={`Connect ${name}`}
    >
      <form
        className="flex flex-col pt-8"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit().catch(() => undefined);
        }}
      >
        <div className="border-border-subtle border-b">
          <form.Field name="organizationId">
            {(field) => (
              <OAuthDetails
                user={user}
                workspace={
                  <OAuthWorkspace
                    onChange={field.handleChange}
                    organizations={organizations}
                    value={field.state.value}
                  />
                }
              />
            )}
          </form.Field>
          {issuer.scopeGroups === null ? (
            <OAuthRow label="Access">
              <form.Field name="scopes">
                {(field) => (
                  <ScopePicker
                    areas={areas}
                    legend="Access"
                    legendHidden
                    onChange={field.handleChange}
                    value={field.state.value}
                  />
                )}
              </form.Field>
            </OAuthRow>
          ) : (
            <OAuthScopeList
              groups={issuer.scopeGroups}
              requested={request.requested}
            />
          )}
        </div>
        {failed ? (
          <p className="pt-4 text-destructive text-xs" role="alert">
            Couldn't connect {name}. Go back to it and try again.
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2 pt-7">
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
            variant="brand"
          >
            Allow access
          </Button>
        </div>
      </form>
    </OAuthFrame>
  );
}
