import { KbdChord } from "@avazal/ui/components/kbd";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";

export type SendSize = "sm" | "md";

const SEND_SIZES: Readonly<
  Record<SendSize, { readonly button: string; readonly root: string }>
> = {
  sm: {
    root: "h-6 rounded-sm",
    button: "h-6 gap-1.5 rounded-l-sm px-2 text-xs",
  },
  md: {
    root: "h-7 rounded-control",
    button: "h-7 rounded-l-control pr-2.5 pl-3 text-label leading-4.5",
  },
};

export function SendButton({
  children,
  keys,
  label,
  onSubmit,
  ready,
  size = "sm",
}: {
  readonly children?: ReactNode;
  readonly keys: "enter" | "mod+enter";
  readonly label: string;
  readonly onSubmit: () => void;
  readonly ready: boolean;
  readonly size?: SendSize;
}) {
  const sizes = SEND_SIZES[size];
  const solid = size === "md";
  return (
    <span
      className={cn(
        "layout-end flex shrink-0 items-center transition-colors",
        sizes.root,
        ready || solid
          ? "bg-brand text-primary-foreground"
          : "bg-disabled text-disabled-foreground",
        solid && !ready && "opacity-40"
      )}
      data-ready={ready ? "" : undefined}
    >
      <button
        aria-keyshortcuts="Enter"
        className={cn(
          `group/button flex items-center font-medium outline-none ${FOCUS_RING} disabled:cursor-default`,
          sizes.button
        )}
        data-design="send"
        disabled={!ready}
        onClick={onSubmit}
        onMouseDown={keepFocus}
        type="button"
      >
        {label}
        {solid ? null : (
          <KbdChord aria-hidden keys={keys} variant="brand-tile" />
        )}
      </button>
      {children}
    </span>
  );
}
