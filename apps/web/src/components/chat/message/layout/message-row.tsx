import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageContextMenu } from "@/components/chat/message-menu/message-context-menu";
import { useMessageContextMenu } from "@/components/chat/message-menu/use-message-context-menu";

export function MessageRow({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className: string;
}) {
  const { actions, state } = useMessage();
  const contextMenu = useMessageContextMenu();
  const open = state.thread === "open";
  const highlighted = !open && (state.bar !== "hidden" || state.editing);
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
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: right-click opens the same menu the hover bar's More actions button opens
    <article
      className={cn(
        "group/message relative flex gap-2",
        className,
        highlighted && "bg-fill-card",
        !(state.editing || open) && "has-[[data-plan]:hover]:bg-transparent"
      )}
      data-message={state.message.id}
      data-thread-fading={state.thread === "fading" || undefined}
      data-thread-open={open || undefined}
      onContextMenu={contextMenu.open}
      ref={trackHover}
    >
      {children}
      {contextMenu.anchor === null ? null : (
        <MessageContextMenu anchor={contextMenu.anchor} />
      )}
    </article>
  );
}
