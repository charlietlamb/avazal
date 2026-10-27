import { Button } from "@avazal/ui/components/button";
import { KbdShortcut } from "@avazal/ui/components/kbd";
import { useFormContext } from "@avazal/ui/hooks/form-context";
import { useShortcutClick } from "@avazal/ui/hooks/use-shortcut-click";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import type { ReactNode } from "react";

interface SubmitButtonProps {
  disabled?: boolean;
  fullWidth?: boolean;
  icon?: ReactNode;
  label: string;
  loadingLabel?: string;
  shortcut?: boolean;
}

export function SubmitButton({
  disabled = false,
  fullWidth = true,
  icon,
  label,
  loadingLabel = "Please wait…",
  shortcut = true,
}: SubmitButtonProps) {
  const form = useFormContext();
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const canSubmit = useStore(form.store, (state) => state.canSubmit);
  const blocked = disabled || isSubmitting || !canSubmit;
  const ref = useShortcutClick<HTMLButtonElement>(
    shortcut ? "enter" : undefined,
    { disabled: blocked, meta: true }
  );

  return (
    <Button
      className={cn("gap-2", fullWidth && "w-full")}
      disabled={blocked}
      onClick={() => form.handleSubmit()}
      ref={ref}
      size="lg"
      type="button"
    >
      {isSubmitting ? loadingLabel : label}
      {isSubmitting ? null : icon}
      {shortcut ? <KbdShortcut keys="mod+enter" /> : null}
    </Button>
  );
}
