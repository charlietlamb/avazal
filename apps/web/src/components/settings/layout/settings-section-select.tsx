import {
  Select,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select/select";
import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import {
  SETTINGS_ENTRIES,
  type SettingsPath,
  type SettingsSectionEntry,
} from "@/settings/settings-sections";
import { useSettingsGroups } from "@/settings/use-settings-groups";

const LABELS = Object.fromEntries(
  SETTINGS_ENTRIES.map((entry) => [entry.to, entry.label])
);

export function SettingsSectionSelect({
  current,
}: {
  readonly current: SettingsSectionEntry | null;
}) {
  const navigate = useNavigate();
  const { groups } = useSettingsGroups();
  const { inPane } = usePaneScope();
  return (
    <Select
      items={LABELS}
      onValueChange={(to) => navigate({ to: to as SettingsPath })}
      value={current?.to ?? null}
    >
      <SelectTrigger
        aria-label="Settings section"
        className={cn("mb-6 w-full", !inPane && "md:hidden")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {groups.map((group) => (
          <SelectGroup key={group.label}>
            <SelectLabel>{group.label}</SelectLabel>
            {group.items.map((item) => (
              <SelectItem key={item.id} value={item.to}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
