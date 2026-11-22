import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageRow({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className: string;
}) {
  const { actions, state } = useMessage();
  const highlighted = state.bar !== "hidden" || state.editing;
  const trackHover = (node: HTMLElement | null) => {
    if (node === null || actions === null) {
      return;
    }
    const enter = () => actions.hover(true);
    const move = (event: MouseEvent) => {
      if (event.movementX !== 0 || event.movementY !== 0) {
        enter();
      }
    };
    const leave = () => actions.hover(false);
    node.addEventListener("mousemove", move);
    node.addEventListener("focusin", enter);
    node.addEventListener("mouseleave", leave);
    return () => {
      node.removeEventListener("mousemove", move);
      node.removeEventListener("focusin", enter);
      node.removeEventListener("mouseleave", leave);
    };
  };
  return (
    <article
      className={cn(
        "group/message relative flex gap-2",
        className,
        highlighted && "bg-fill-card",
        state.threadOpen &&
          "bg-alpha-4 shadow-[inset_2px_0_0_var(--ink-muted)]",
        !(state.editing || state.threadOpen) &&
          "has-[[data-plan]:hover]:bg-transparent"
      )}
      data-message={state.message.id}
      data-thread-open={state.threadOpen || undefined}
      ref={trackHover}
    >
      {children}
    </article>
  );
}
