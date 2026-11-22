import { useEffect, useEffectEvent, useState } from "react";

export const DEMO_SHORTCUT = ["⌃", "⌥", "D"] as const;

const isToggle = (event: KeyboardEvent) =>
  event.ctrlKey && event.altKey && !event.metaKey && event.code === "KeyD";

export function useDemoShortcut() {
  const [open, setOpen] = useState(false);
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (isToggle(event)) {
      event.preventDefault();
      setOpen((current) => !current);
    } else if (open && event.key === "Escape") {
      setOpen(false);
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, []);
  return { open, close: () => setOpen(false) };
}
