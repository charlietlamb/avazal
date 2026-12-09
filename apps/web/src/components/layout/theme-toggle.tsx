import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useThemeTransition } from "@/lib/use-theme-transition";

export function ThemeToggle({ className }: { readonly className?: string }) {
  const { toggle } = useThemeTransition();

  return (
    <IconButton
      aria-label="Toggle theme"
      className={className ?? "text-muted-foreground"}
      look="ghost"
      onClick={toggle}
      type="button"
    >
      <SunIcon className="size-4 dark:hidden" />
      <MoonIcon className="hidden size-4 dark:block" />
    </IconButton>
  );
}
