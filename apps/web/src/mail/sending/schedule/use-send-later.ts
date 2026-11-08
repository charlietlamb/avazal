import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useRef, useState } from "react";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { hasCommandModifier } from "@/lib/input/modifier-keys";
import { sendPresets } from "@/mail/sending/schedule/send-presets";

type Surface = "closed" | "menu" | "picker";

const isPickShortcut = (event: KeyboardEvent) =>
  event.key.toLowerCase() === "t" && !hasCommandModifier(event);

const menuToggled =
  (open: boolean) =>
  (current: Surface): Surface => {
    if (open) {
      return "menu";
    }
    return current === "picker" ? "picker" : "closed";
  };

export interface MenuControl {
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
}

export function useSendLater(
  onPick: (at: Date) => void,
  control: MenuControl | null = null,
  initialPicking = false
) {
  const [surface, setSurface] = useState<Surface>(
    initialPicking ? "picker" : "closed"
  );
  const timeZone = browserTimeZone();
  const menuOpen = control ? control.open : surface === "menu";
  const pickItem = useRef<HTMLDivElement>(null);

  useKeymap(
    (event) => {
      if (!isPickShortcut(event)) {
        return false;
      }
      pickItem.current?.click();
      return true;
    },
    { capture: true, enabled: menuOpen, stop: true }
  );

  return {
    menuOpen,
    pickItem,
    picking: surface === "picker",
    timeZone,
    presets: menuOpen ? sendPresets(new Date(), timeZone) : [],
    setMenuOpen: (open: boolean) => {
      control?.onOpenChange(open);
      setSurface(menuToggled(open));
    },
    close: () => setSurface("closed"),
    pickTime: () => {
      control?.onOpenChange(false);
      setSurface("picker");
    },
    pick: (at: Date) => {
      control?.onOpenChange(false);
      setSurface("closed");
      onPick(at);
    },
  };
}
