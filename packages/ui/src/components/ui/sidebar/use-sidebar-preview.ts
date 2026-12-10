import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

const POINTER_GRACE_MS = 160;

export function useSidebarPreview(enabled: boolean) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const overPanel = useRef(false);
  const [mode, setMode] = useState<"pointer" | "keyboard" | null>(null);
  const active = enabled ? mode : null;

  useLayoutEffect(() => {
    if (!enabled) {
      clearTimeout(timer.current);
      overPanel.current = false;
      setMode(null);
    } else if (active === "keyboard") {
      panel.current?.focus();
    }
  }, [active, enabled]);

  useEffect(() => {
    if (active === null) {
      return;
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      event.preventDefault();
      clearTimeout(timer.current);
      overPanel.current = false;
      if (panel.current?.contains(document.activeElement)) {
        trigger.current?.focus();
      }
      setMode(null);
    };
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
      clearTimeout(timer.current);
    };
  }, [active]);

  const scheduleClose = () => {
    clearTimeout(timer.current);
    if (active === null) {
      return;
    }
    timer.current = setTimeout(() => {
      if (!(overPanel.current || panel.current?.matches(":focus-within"))) {
        setMode(null);
      }
    }, POINTER_GRACE_MS);
  };

  return {
    active,
    id,
    panel,
    trigger,
    showOnHover: () => {
      clearTimeout(timer.current);
      if (enabled) {
        setMode((current) => current ?? "pointer");
      }
    },
    showFromKeyboard: () => {
      clearTimeout(timer.current);
      if (active === "keyboard") {
        panel.current?.focus();
      } else if (enabled) {
        setMode("keyboard");
      }
    },
    scheduleClose,
    enterPanel: () => {
      overPanel.current = true;
      clearTimeout(timer.current);
    },
    leavePanel: () => {
      overPanel.current = false;
      scheduleClose();
    },
  };
}
