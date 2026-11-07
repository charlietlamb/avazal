import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useToggleTheme } from "@/lib/use-toggle-theme";

export function ThemeToggle() {
  const { toggle } = useToggleTheme();

  return (
    <IconButton
      aria-label="Toggle theme"
      className="text-muted-foreground"
      look="ghost"
      onClick={toggle}
      type="button"
    >
      <SunIcon className="size-4 dark:hidden" />
      <MoonIcon className="hidden size-4 dark:block" />
    </IconButton>
  );
}
