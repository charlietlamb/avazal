import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { trackComposerHeight } from "@/components/chat/composer/frame/composer-height";

export function ComposerCard({ className, ...props }: ComponentProps<"div">) {
  const { state } = useComposer();
  return (
    <div
      className={cn(
        "flex flex-col rounded-lg bg-raised ring-1 ring-inset transition-[box-shadow]",
        state.focused ? "ring-edge" : "ring-border",
        className
      )}
      data-composer-card=""
      data-focused={state.focused ? "" : undefined}
      ref={trackComposerHeight}
      {...props}
    />
  );
}
