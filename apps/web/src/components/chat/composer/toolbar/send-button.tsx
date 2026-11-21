import { KbdChord } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function SendButton({
  children,
  keys,
  label,
  onSubmit,
  ready,
}: {
  readonly children?: ReactNode;
  readonly keys: "enter" | "mod+enter";
  readonly label: string;
  readonly onSubmit: () => void;
  readonly ready: boolean;
}) {
  return (
    <span
      className={cn(
        "layout-end flex h-6 shrink-0 items-center rounded-sm transition-colors duration-150",
        ready
          ? "bg-brand text-primary-foreground"
          : "bg-disabled text-disabled-foreground"
      )}
      data-ready={ready ? "" : undefined}
    >
      <button
        aria-keyshortcuts="Enter"
        className="group/button flex h-6 items-center gap-1.5 rounded-l-sm px-2 font-medium text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default"
        disabled={!ready}
        onClick={onSubmit}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        {label}
        <KbdChord aria-hidden keys={keys} variant="brand-tile" />
      </button>
      {children}
    </span>
  );
}
