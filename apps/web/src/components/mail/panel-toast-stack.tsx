import { useSyncExternalStore } from "react";
import { panelToasts } from "@/mail/panel-toasts";

const NONE: readonly never[] = [];

export function PanelToastStack() {
  const toasts = useSyncExternalStore(
    panelToasts.subscribe,
    panelToasts.snapshot,
    () => NONE
  );
  if (toasts.length === 0) {
    return null;
  }
  return (
    <section
      aria-label="Notifications"
      className="pointer-events-none absolute inset-x-0 bottom-5 z-30 flex flex-col items-center gap-2"
    >
      {toasts.map((toast) => (
        <div
          className="pointer-events-auto relative flex h-9 max-w-[min(640px,100%-32px)] items-center gap-2.5 overflow-hidden rounded-md border-[0.5px] border-edge bg-raised pr-1 pl-3 shadow-floating"
          data-design="toast"
          key={toast.id}
        >
          {toast.render()}
        </div>
      ))}
    </section>
  );
}
