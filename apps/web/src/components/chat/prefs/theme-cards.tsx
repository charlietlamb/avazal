import { cn } from "@avazal/ui/lib/utils";
import { useTheme } from "next-themes";
import type { ReactNode } from "react";

type ThemeChoice = "light" | "dark" | "system";

const LABEL: Readonly<Record<ThemeChoice, string>> = {
  light: "Light",
  dark: "Dark",
  system: "Match system",
};

const CHOICES: readonly ThemeChoice[] = ["light", "dark", "system"];

const PREVIEW: Readonly<Record<ThemeChoice, ReactNode>> = {
  light: (
    <span className="flex size-full gap-1.5 bg-swatch-light-ground p-2.5">
      <span className="w-9 shrink-0 rounded-sm bg-swatch-light-rail" />
      <span className="flex-1 rounded-sm bg-swatch-light-panel" />
    </span>
  ),
  dark: (
    <span className="flex size-full gap-1.5 bg-swatch-dark-ground p-2.5">
      <span className="w-9 shrink-0 rounded-sm bg-swatch-dark-rail" />
      <span className="flex-1 rounded-sm bg-swatch-dark-panel ring-1 ring-border ring-inset" />
    </span>
  ),
  system: (
    <span className="flex size-full">
      <span className="flex-1 bg-swatch-light-ground" />
      <span className="flex-1 bg-swatch-dark-ground" />
    </span>
  ),
};

const isChoice = (value: string | undefined): value is ThemeChoice =>
  CHOICES.some((choice) => choice === value);

export function ThemeCards() {
  const { setTheme, theme } = useTheme();
  const current: ThemeChoice = isChoice(theme) ? theme : "system";
  return (
    <fieldset aria-label="Theme" className="flex gap-3">
      {CHOICES.map((choice) => (
        <label className="flex flex-1 flex-col gap-2" key={choice}>
          <input
            checked={current === choice}
            className="peer sr-only"
            name="theme"
            onChange={() => setTheme(choice)}
            type="radio"
          />
          <span
            className={cn(
              "relative flex h-21 overflow-hidden rounded-md outline-1 outline-border -outline-offset-1 after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] peer-focus-visible:outline-2 peer-focus-visible:outline-ring",
              current === choice && "outline-0 after:shadow-selected"
            )}
          >
            {PREVIEW[choice]}
          </span>
          <span
            className={cn(
              "font-medium text-xs",
              current === choice ? "text-ink" : "text-ink-muted"
            )}
          >
            {LABEL[choice]}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
