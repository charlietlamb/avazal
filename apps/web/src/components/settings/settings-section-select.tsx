import {
  Select,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select";
import { SelectContent } from "@avazal/ui/components/ui/select-content";
import { useNavigate } from "@tanstack/react-router";
import {
  SETTINGS_ENTRIES,
  SETTINGS_GROUPS,
  type SettingsPath,
  type SettingsSectionEntry,
} from "@/settings/settings-sections";

const LABELS = Object.fromEntries(
  SETTINGS_ENTRIES.map((entry) => [entry.to, entry.label])
);

export function SettingsSectionSelect({
  current,
}: {
  readonly current: SettingsSectionEntry | null;
}) {
  const navigate = useNavigate();
  return (
    <Select
      items={LABELS}
      onValueChange={(to) => navigate({ to: to as SettingsPath })}
      value={current?.to ?? null}
    >
      <SelectTrigger
        aria-label="Settings section"
        className="mb-6 w-full md:hidden"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {SETTINGS_GROUPS.map((group) => (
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
