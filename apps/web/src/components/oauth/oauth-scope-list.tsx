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
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="sr-only">Access</legend>
      {shown.map((group) => (
        <section aria-label={group.label} key={group.label}>
          <h2 className="pb-1 font-medium text-ink-muted text-xs leading-4">
            {group.label}
          </h2>
          <ul>
            {group.scopes.map(({ icon: ScopeIcon, id, label }) => (
              <li
                className="flex h-8 items-center gap-2.5 text-ink text-label"
                key={id}
              >
                <ScopeIcon className="size-4 shrink-0 text-ink-faint" />
                {label}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </fieldset>
  );
}
