import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { CompactSwitch } from "@/components/triggers/editor/compact-switch";
import { SCOPE_LABEL } from "@/triggers/trigger-list";

export function ScopeField({
  onChange,
  scope,
  scopes,
}: {
  readonly onChange: (scope: TriggerScope) => void;
  readonly scope: TriggerScope;
  readonly scopes: readonly TriggerScope[];
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <CompactSwitch
        label="Scope"
        labels={SCOPE_LABEL}
        onChange={onChange}
        value={scope}
        values={scopes}
      />
      <span className="min-w-0 text-pretty text-ink-faint text-xs leading-4">
        Team triggers need an admin; a connected agent also needs a team key
      </span>
    </span>
  );
}
