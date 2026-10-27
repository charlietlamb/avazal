import { KbdChord } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useComposer } from "@/components/chat/composer/composer-context";

export function ComposerSubmit({
  children,
  label = "Send",
}: {
  readonly children?: ReactNode;
  readonly label?: string;
}) {
  const { actions, state } = useComposer();
  return (
    <span
      className={cn(
        "flex h-6 shrink-0 items-center rounded-sm transition-colors duration-150",
        state.ready
          ? "bg-brand text-primary-foreground"
          : "bg-disabled text-disabled-foreground"
      )}
      data-ready={state.ready ? "" : undefined}
    >
      <button
        aria-keyshortcuts="Enter"
        className="flex h-6 items-center gap-1.5 rounded-l-sm px-2 font-medium text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default"
        disabled={!state.ready}
        onClick={actions.submit}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        {label}
        <KbdChord
          aria-hidden
          className={state.ready ? undefined : "text-disabled-key"}
          keys="mod+enter"
          variant="brand-label"
        />
      </button>
      {children}
    </span>
  );
}
