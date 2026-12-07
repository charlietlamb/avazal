import { OAuthRow } from "@/components/oauth/oauth-row";
import type { OAuthScopeGroup } from "@/oauth/oauth-issuer";

export function OAuthScopeList({
  groups,
  requested,
}: {
  readonly groups: readonly OAuthScopeGroup[];
  readonly requested: readonly string[];
}) {
  const shown = groups
    .map((group) => ({
      ...group,
      scopes: group.scopes.filter((scope) => requested.includes(scope.id)),
    }))
    .filter((group) => group.scopes.length > 0);
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Access</legend>
      {shown.map((group) => (
        <OAuthRow key={group.label} label={group.label}>
          <ul aria-label={group.label} className="flex flex-col gap-2">
            {group.scopes.map(({ icon: ScopeIcon, id, label }) => (
              <li className="flex items-center gap-2.5" key={id}>
                <ScopeIcon className="size-3.75 shrink-0 text-icon" />
                {label}
              </li>
            ))}
          </ul>
        </OAuthRow>
      ))}
    </fieldset>
  );
}
