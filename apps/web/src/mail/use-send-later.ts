import { browserTimeZone } from "@avazal/schema/zoned-time";
import { useEffect, useRef, useState } from "react";
import { sendPresets } from "@/mail/send-presets";

type Surface = "closed" | "menu" | "picker";

const isPickShortcut = (event: KeyboardEvent) =>
  event.key.toLowerCase() === "t" &&
  !(event.metaKey || event.ctrlKey || event.altKey);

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

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const listener = (event: KeyboardEvent) => {
      if (isPickShortcut(event)) {
        event.preventDefault();
        event.stopPropagation();
        pickItem.current?.click();
      }
    };
    window.addEventListener("keydown", listener, { capture: true });
    return () =>
      window.removeEventListener("keydown", listener, { capture: true });
  }, [menuOpen]);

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
