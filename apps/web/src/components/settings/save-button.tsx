import { Button } from "@avazal/ui/components/button";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { useShortcutClick } from "@avazal/ui/hooks/use-shortcut-click";

export function SaveButton({
  disabled,
  form,
  saving,
}: {
  readonly disabled: boolean;
  readonly form: string;
  readonly saving: boolean;
}) {
  const meta = useMetaKeyLabel();
  const ref = useShortcutClick<HTMLButtonElement>("s", {
    disabled: disabled || saving,
    meta: true,
  });
  return (
    <Button
      aria-keyshortcuts={meta === "⌘" ? "Meta+S" : "Control+S"}
      className="gap-1.5"
      data-design="settings-save"
      disabled={disabled || saving}
      form={form}
      ref={ref}
      size="mail"
      type="submit"
      variant="brand"
    >
      {saving ? "Saving…" : "Save"}
      <kbd
        aria-hidden
        className="font-medium font-sans text-2xs text-brand-key-foreground leading-4 group-disabled/button:text-disabled-key"
      >
        {meta === "⌘" ? "⌘S" : "Ctrl S"}
      </kbd>
    </Button>
  );
}
