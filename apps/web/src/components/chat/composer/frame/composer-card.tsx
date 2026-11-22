import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { trackComposerHeight } from "@/components/chat/composer/frame/composer-height";

export function ComposerCard({ className, ...props }: ComponentProps<"div">) {
  const { state } = useComposer();
  return (
    <div
      className={cn(COMPOSER_CARD, className)}
      data-composer-card=""
      data-focused={state.focused ? "" : undefined}
      ref={trackComposerHeight}
      {...props}
    />
  );
}
