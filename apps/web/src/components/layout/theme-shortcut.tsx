import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { useToggleTheme } from "@/lib/use-toggle-theme";

export function ThemeShortcut() {
  const { toggle } = useToggleTheme();

  useShortcut("t", { onTrigger: toggle });

  return null;
}
