import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { toggleCommandMenu } from "@/command-menu/command-menu-state";
import { handledElsewhere } from "@/lib/input/owns-its-keys";

const COMMAND_MENU_KEYS = {
  "mod+k": () => {
    toggleCommandMenu();
    return true;
  },
};

export function useCommandMenuKey() {
  useKeymap(COMMAND_MENU_KEYS, { ignore: handledElsewhere });
}
