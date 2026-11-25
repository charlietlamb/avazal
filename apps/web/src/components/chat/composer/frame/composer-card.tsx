import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, MouseEvent } from "react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { trackComposerHeight } from "@/components/chat/composer/frame/composer-height";

const INTERACTIVE = "a, button, input, label, [contenteditable], [role]";

const focusesEditor = (event: MouseEvent<HTMLDivElement>) => {
  const target = event.target as Element;
  return (
    event.button === 0 &&
    event.currentTarget.contains(target) &&
    target.closest(INTERACTIVE) === null
  );
};

export function ComposerCard({
  className,
  onMouseDown,
  ...props
}: ComponentProps<"div">) {
  const { actions, state } = useComposer();
  return (
    // biome-ignore lint/a11y: pointer shortcut only; the editor inside is the keyboard target
    <div
      className={cn(COMPOSER_CARD, className)}
      data-composer-card=""
      data-focused={state.focused ? "" : undefined}
      onMouseDown={(event) => {
        onMouseDown?.(event);
        if (focusesEditor(event)) {
          event.preventDefault();
          actions.focus();
        }
      }}
      ref={trackComposerHeight}
      {...props}
    />
  );
}
