import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import {
  levelOf,
  SCOPE_AREAS,
  withLevel,
} from "@/settings/api-keys/agent-scope-options";
import {
  appShown,
  useWorkspaceFeatures,
} from "@/workspace-features/use-workspace-features";

export function ScopePicker({
  legend = "Permissions",
  legendHidden = false,
  onChange,
  value,
}: {
  readonly legend?: string;
  readonly legendHidden?: boolean;
  readonly onChange: (scopes: AgentScope[]) => void;
  readonly value: readonly AgentScope[];
}) {
  const features = useWorkspaceFeatures();
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend
        className={cn(
          "mb-2 font-medium text-[13px] text-ink",
          legendHidden && "sr-only"
        )}
      >
        {legend}
      </legend>
      <div className="flex flex-col divide-y divide-border-subtle rounded-lg border border-border-subtle">
        {SCOPE_AREAS.filter((area) => appShown(features, area.area)).map(
          (area) => {
            const current = levelOf(area, value);
            return (
              <div
                className="flex items-center justify-between gap-4 px-3 py-2.5"
                key={area.area}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium text-[13px] text-ink">
                    {area.label}
                  </span>
                  <span className="truncate text-[12px] text-ink-muted">
                    {area.description}
                  </span>
                </span>
                <Tabs
                  aria-label={`${area.label} access`}
                  size="md"
                  variant="segmented"
                >
                  {area.levels.map((level) => (
                    <Tabs.Tab
                      active={level === current}
                      key={level.label}
                      onClick={() => onChange(withLevel(value, area, level))}
                    >
                      {level.label}
                    </Tabs.Tab>
                  ))}
                </Tabs>
              </div>
            );
          }
        )}
      </div>
    </fieldset>
  );
}
