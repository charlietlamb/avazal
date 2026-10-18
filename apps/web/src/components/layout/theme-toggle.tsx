import { Button } from "@avazal/ui/components/button";
import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useToggleTheme } from "@/lib/use-toggle-theme";

export function ThemeToggle() {
  const { toggle } = useToggleTheme();

  return (
    <Button
      aria-label="Toggle theme"
      className="text-muted-foreground"
      onClick={toggle}
      size="icon-sm"
      type="button"
      variant="ghost"
    >
      <SunIcon className="size-4 dark:hidden" />
      <MoonIcon className="hidden size-4 dark:block" />
    </Button>
  );
}
