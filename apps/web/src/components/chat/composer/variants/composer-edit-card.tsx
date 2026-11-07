import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { useComposer } from "@/components/chat/composer/frame/composer-context";

export function ComposerEditCard({
  className,
  ...props
}: ComponentProps<"div">) {
  const { state } = useComposer();
  return (
    <div
      className={cn(
        "rounded-lg bg-alpha-4 px-0.5 py-2 ring-1 ring-inset transition-[box-shadow] duration-150",
        state.focused ? "ring-edge" : "ring-border",
        className
      )}
      {...props}
    />
  );
}
