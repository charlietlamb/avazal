import type { ThemeChoice } from "@avazal/ui/lib/theme/themes";
import { cn } from "@avazal/ui/lib/utils";
import { DesktopIcon, MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useThemeTransition } from "@/lib/use-theme-transition";

const OPTIONS = [
  { value: "system", label: "System", Icon: DesktopIcon },
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
] as const satisfies readonly {
  readonly value: ThemeChoice;
  readonly label: string;
  readonly Icon: typeof SunIcon;
}[];

export function ThemeSwitch() {
  const { choice, change } = useThemeTransition();
  return (
    <fieldset
      aria-label="Theme"
      className="flex items-center gap-0.5 rounded-full p-0.5 ring-1 ring-border"
    >
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          aria-label={label}
          aria-pressed={choice === value}
          className={cn(
            "flex size-6 items-center justify-center rounded-full text-ink-faint transition-colors hover:text-ink",
            choice === value && "bg-alpha-8 text-ink"
          )}
          key={value}
          onClick={() => change(value)}
          type="button"
        >
          <Icon className="size-3.5" />
        </button>
      ))}
    </fieldset>
  );
}
