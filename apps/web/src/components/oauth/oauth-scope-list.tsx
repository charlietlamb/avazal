import { CheckIcon } from "@phosphor-icons/react";

export function OAuthScopeList({
  labels,
  requested,
}: {
  readonly labels: Readonly<Record<string, string>>;
  readonly requested: readonly string[];
}) {
  const shown = requested.flatMap((scope) => labels[scope] ?? []);
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 font-medium text-ink text-label">Access</legend>
      <ul className="flex flex-col divide-y divide-border-subtle rounded-lg border border-border-subtle">
        {shown.map((label) => (
          <li
            className="flex items-center gap-2 px-3 py-2 text-ink text-label"
            key={label}
          >
            <CheckIcon className="size-4 shrink-0 text-ink-faint" />
            {label}
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
