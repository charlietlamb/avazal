import { useShortcut } from "@avazal/ui/hooks/keyboard/use-shortcut";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { useRef, useState } from "react";
import { TODO_TOAST_MS } from "@/components/tasks/todo-toast";

export function useTodoUndo() {
  const [armed, setArmed] = useState(false);
  const disarm = useRef<ReturnType<typeof setTimeout> | null>(null);

  useShortcut("z", {
    disabled: !armed,
    onTrigger: () => panelToasts.latestUndo(Date.now())?.run(),
  });

  return () => {
    setArmed(true);
    if (disarm.current !== null) {
      clearTimeout(disarm.current);
    }
    disarm.current = setTimeout(() => setArmed(false), TODO_TOAST_MS);
  };
}
