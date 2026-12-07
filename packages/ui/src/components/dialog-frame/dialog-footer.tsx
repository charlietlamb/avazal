import { Button } from "@avazal/ui/components/buttons/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useShortcut } from "@avazal/ui/hooks/keyboard/use-shortcut";
import type { ReactNode } from "react";

export function DialogFooter({
  cancelLabel = "Cancel",
  children,
  disabled = false,
  label,
  onCancel,
  onConfirm,
  pending = false,
  pendingLabel = "Working…",
  tone = "brand",
}: {
  readonly cancelLabel?: string;
  readonly children?: ReactNode;
  readonly disabled?: boolean;
  readonly label: string;
  readonly onCancel?: () => void;
  readonly onConfirm: () => void;
  readonly pending?: boolean;
  readonly pendingLabel?: string;
  readonly tone?: "brand" | "destructive";
}) {
  useShortcut("enter", {
    meta: true,
    disabled: pending || disabled,
    onTrigger: onConfirm,
  });
  return (
    <footer className="flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-ink-subtle text-xs">
        {children}
      </span>
      {onCancel === undefined ? null : (
        <Button
          className="h-7.5 px-3"
          disabled={pending}
          onClick={onCancel}
          size="mail"
          type="button"
          variant="quiet"
        >
          {cancelLabel}
        </Button>
      )}
      <Button
        className="h-7.5 min-w-0 shrink gap-1.5 pr-2 pl-3 disabled:opacity-60"
        disabled={pending || disabled}
        onClick={onConfirm}
        size="mail"
        type="button"
        variant={tone === "destructive" ? "danger" : "brand"}
      >
        <span className="min-w-0 truncate">
          {pending ? pendingLabel : label}
        </span>
        {pending ? null : (
          <KbdChord
            aria-hidden
            keys="mod+enter"
            variant={tone === "destructive" ? "inline" : "brand-tile"}
          />
        )}
      </Button>
    </footer>
  );
}
