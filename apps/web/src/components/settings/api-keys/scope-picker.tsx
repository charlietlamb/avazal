import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import {
  levelOf,
  SCOPE_AREAS,
  type ScopeArea,
  withLevel,
} from "@avazal/schema/agents/scope-levels";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import {
  AddressBookIcon,
  CalendarBlankIcon,
  ChatsCircleIcon,
  FileTextIcon,
  GearSixIcon,
  type Icon,
  KanbanIcon,
  LightningIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react";
import {
  appShown,
  useWorkspaceFeatures,
} from "@/workspace-features/use-workspace-features";

const AREA_ICONS: Readonly<Record<string, Icon>> = {
  messages: ChatsCircleIcon,
  tasks: KanbanIcon,
  documents: FileTextIcon,
  events: CalendarBlankIcon,
  people: AddressBookIcon,
  automations: LightningIcon,
  settings: GearSixIcon,
  search: MagnifyingGlassIcon,
};

export function ScopePicker({
  areas,
  legend = "Permissions",
  legendHidden = false,
  onChange,
  value,
}: {
  readonly areas?: readonly ScopeArea[];
  readonly legend?: string;
  readonly legendHidden?: boolean;
  readonly onChange: (scopes: AgentScope[]) => void;
  readonly value: readonly AgentScope[];
}) {
  const features = useWorkspaceFeatures();
  const visibleAreas =
    areas ?? SCOPE_AREAS.filter(({ area }) => appShown(features, area));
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
        {visibleAreas.map((area) => {
          const current = levelOf(area, value);
          const AreaIcon = AREA_ICONS[area.area] ?? MagnifyingGlassIcon;
          return (
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5"
              key={area.area}
            >
              <span className="flex w-28 shrink-0 items-center gap-2 font-medium text-[13px] text-ink">
                <AreaIcon className="size-4 shrink-0 text-ink-faint" />
                {area.label}
              </span>
              <Tabs
                aria-label={`${area.label} access`}
                size="md"
                variant="segmented"
              >
                {area.levels.map((level) => (
                  <Tabs.Tab
                    active={level === current}
                    className="w-12 justify-center px-0 sm:w-14"
                    key={level.label}
                    onClick={() => onChange(withLevel(value, area, level))}
                  >
                    {level.label}
                  </Tabs.Tab>
                ))}
              </Tabs>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
