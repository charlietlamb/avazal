import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import { Checkbox } from "@avazal/ui/components/inputs/checkbox";
import {
  SCOPE_OPTIONS,
  toggleScope,
} from "@/settings/api-keys/agent-scope-options";

export function ScopeChecklist({
  onChange,
  value,
}: {
  readonly onChange: (scopes: AgentScope[]) => void;
  readonly value: readonly AgentScope[];
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-medium text-[13px] text-ink">
        What this key can do
      </legend>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {SCOPE_OPTIONS.map(({ label, scope }) => (
          <label
            className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-body"
            htmlFor={`scope-${scope}`}
            key={scope}
          >
            <Checkbox
              checked={value.includes(scope)}
              id={`scope-${scope}`}
              onCheckedChange={() => onChange(toggleScope(value, scope))}
            />
            <span className="flex flex-col">
              {label}
              <span className="font-mono text-[11px] text-ink-faint">
                {scope}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
