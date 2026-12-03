import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import {
  PALETTE_GROUP,
  PALETTE_HINT,
  PALETTE_ITEM,
} from "@avazal/ui/lib/popup";
import type { ThemeChoice } from "@avazal/ui/lib/theme/themes";
import { type KeyboardEvent, useEffect, useEffectEvent, useState } from "react";
import {
  firstThemeOption,
  themeOptionGroups,
} from "@/command-menu/theme-options";
import { ThemeSwatch } from "@/components/settings/appearance/theme-swatch";
import { useThemeChoice } from "@/components/settings/appearance/use-theme-choice";
import { CommandMenuEnterKey } from "@/components/shell/command-menu/command-menu-enter-key";
import {
  CommandMenuFooter,
  type CommandMenuHint,
} from "@/components/shell/command-menu/command-menu-footer";
import { CommandMenuInput } from "@/components/shell/command-menu/command-menu-input";
import { CommandMenuName } from "@/components/shell/command-menu/command-menu-name";
import { isMenuToggle } from "@/components/shell/command-menu/use-command-menu";

const THEME_HINTS: readonly CommandMenuHint[] = [
  { keys: "up down", label: "Preview" },
  { keys: "enter", label: "Apply" },
  { keys: "escape", label: "Back" },
];

export function ThemeCommandPage({
  onDone,
  onQueryChange,
  query,
}: {
  readonly onDone: () => void;
  readonly onQueryChange: (query: string) => void;
  readonly query: string;
}) {
  const { choice, endPreview, preview, select } = useThemeChoice();
  const [highlighted, setHighlighted] = useState<string>(choice);
  const groups = themeOptionGroups(query);
  const restore = useEffectEvent(endPreview);
  useEffect(() => () => restore(), []);
  const highlight = (value: string) => {
    setHighlighted(value);
    const option = groups
      .flatMap((group) => group.options)
      .find((candidate) => candidate.value === value);
    if (option !== undefined) {
      preview(option.value);
    }
  };
  const changeQuery = (next: string) => {
    onQueryChange(next);
    const first = firstThemeOption(next);
    if (first !== undefined) {
      setHighlighted(first.value);
      preview(first.value);
    }
  };
  const apply = (value: ThemeChoice) => {
    select(value);
    onDone();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isMenuToggle(event)) {
      event.preventDefault();
      onDone();
    }
  };
  return (
    <Command
      className="rounded-none bg-transparent p-0"
      loop
      onKeyDown={onKeyDown}
      onValueChange={highlight}
      shouldFilter={false}
      value={highlighted}
    >
      <CommandMenuInput
        label="Search themes"
        onValueChange={changeQuery}
        placeholder="Select a theme"
        value={query}
      />
      <CommandList className="max-h-97 scroll-py-1.5 p-1.5">
        {groups.length === 0 ? (
          <p className="px-2.5 pt-2.5 pb-2 text-ink-muted text-label">
            No theme called that.
          </p>
        ) : null}
        {groups.map((group) => (
          <CommandGroup
            className={PALETTE_GROUP}
            heading={group.heading ?? undefined}
            key={group.heading ?? "base"}
          >
            {group.options.map((option) => (
              <CommandItem
                className={PALETTE_ITEM}
                key={option.value}
                onSelect={() => apply(option.value)}
                value={option.value}
              >
                <ThemeSwatch theme={option.value} />
                <CommandMenuName
                  label={option.label}
                  query={query}
                  unread={false}
                />
                {option.value === choice ? (
                  <span className={PALETTE_HINT}>Current</span>
                ) : null}
                <CommandMenuEnterKey />
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      <CommandMenuFooter hints={THEME_HINTS} />
    </Command>
  );
}
