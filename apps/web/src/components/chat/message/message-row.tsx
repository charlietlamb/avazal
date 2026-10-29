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
  const highlighted =
    state.bar !== "hidden" || state.editing || state.threadOpen;
  const trackHover = (node: HTMLElement | null) => {
    if (node === null || actions === null) {
      return;
    }
    const enter = () => actions.hover(true);
    const leave = () => actions.hover(false);
    node.addEventListener("mouseenter", enter);
    node.addEventListener("focusin", enter);
    node.addEventListener("mouseleave", leave);
    return () => {
      node.removeEventListener("mouseenter", enter);
      node.removeEventListener("focusin", enter);
      node.removeEventListener("mouseleave", leave);
    };
  };
  return (
    <article
      className={cn(
        "group/message relative flex gap-2.5",
        className,
        highlighted && "bg-fill-card",
        !(state.editing || state.threadOpen) &&
          "has-[[data-plan]:hover]:bg-transparent"
      )}
      data-message={state.message.id}
      ref={trackHover}
    >
      {children}
    </article>
  );
}
