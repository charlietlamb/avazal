import { Button } from "@avazal/ui/components/buttons/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";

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
      <KbdChord aria-hidden keys="mod+s" variant="brand-label" />
    </Button>
  );
}
