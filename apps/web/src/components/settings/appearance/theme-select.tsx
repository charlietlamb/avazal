import {
  Select,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select";
import { SelectContent } from "@avazal/ui/components/ui/select-content";
import { CUSTOM_THEMES } from "@avazal/ui/lib/theme-list";
import type { ThemeChoice } from "@avazal/ui/lib/themes";
import { ThemeSwatch } from "@/components/settings/appearance/theme-swatch";
import { useThemeChoice } from "@/components/settings/appearance/use-theme-choice";

const BASE_OPTIONS = [
  { label: "System", value: "system" },
  { label: "Light", value: "light" },
  { label: "Dark", value: "dark" },
] as const satisfies readonly ThemeOption[];

const CUSTOM_OPTIONS = CUSTOM_THEMES.map(({ id, label, mode }) => ({
  label,
  mode,
  value: id,
}));

const CUSTOM_GROUPS = [
  { label: "Dark themes", mode: "dark" },
  { label: "Light themes", mode: "light" },
] as const;

interface ThemeOption {
  readonly label: string;
  readonly value: ThemeChoice;
}

function ThemeItem({
  label,
  onPreview,
  value,
}: ThemeOption & { readonly onPreview: (value: ThemeChoice) => void }) {
  return (
    <SelectItem
      onFocus={() => onPreview(value)}
      onMouseEnter={() => onPreview(value)}
      value={value}
    >
      <ThemeSwatch theme={value} />
      {label}
    </SelectItem>
  );
}

export function ThemeSelect() {
  const { choice, endPreview, preview, select } = useThemeChoice();
  return (
    <Select<ThemeChoice>
      items={[...BASE_OPTIONS, ...CUSTOM_OPTIONS]}
      onOpenChange={(open) => {
        if (!open) {
          endPreview();
        }
      }}
      onValueChange={(next) => {
        if (next !== null) {
          select(next);
        }
      }}
      value={choice}
    >
      <SelectTrigger
        aria-label="Theme"
        className="h-7.5 shrink-0 justify-between rounded-control px-2.5 font-normal text-ink text-label leading-5 tracking-normal [&_svg]:size-3 [&_svg]:text-ink-faint"
        size="sm"
      >
        <ThemeSwatch theme={choice} />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" className="w-52">
        <SelectGroup>
          {BASE_OPTIONS.map((option) => (
            <ThemeItem key={option.value} onPreview={preview} {...option} />
          ))}
        </SelectGroup>
        {CUSTOM_GROUPS.map((group) => (
          <SelectGroup key={group.mode}>
            <SelectLabel>{group.label}</SelectLabel>
            {CUSTOM_OPTIONS.filter(({ mode }) => mode === group.mode).map(
              ({ label, value }) => (
                <ThemeItem
                  key={value}
                  label={label}
                  onPreview={preview}
                  value={value}
                />
              )
            )}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
