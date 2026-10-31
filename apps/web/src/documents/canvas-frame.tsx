import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { useTabActionsSlot } from "@/components/chat/tabs/tab-actions-slot";

export function CanvasFrame({
  actions,
  children,
  label,
  outline = null,
  scrollRef,
}: {
  readonly actions: ReactNode;
  readonly children: ReactNode;
  readonly label: string;
  readonly outline?: ReactNode;
  readonly scrollRef?: RefObject<HTMLDivElement | null>;
}) {
  const slot = useTabActionsSlot();
  return (
    <section
      aria-label={label}
      className="canvas-document relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {slot === null ? (
        <header className="flex h-11 shrink-0 items-center justify-end gap-1 border-border-subtle border-b pr-3">
          {actions}
        </header>
      ) : (
        createPortal(actions, slot)
      )}
      {outline}
      <div
        className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]"
        data-canvas-scroll
        ref={scrollRef}
      >
        <div data-canvas-content>{children}</div>
      </div>
    </section>
  );
}
