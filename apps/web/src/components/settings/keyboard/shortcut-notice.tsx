import { Button } from "@avazal/ui/components/buttons/button";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { keyGlyphs } from "@avazal/ui/lib/keyboard/key-glyphs";
import { useEditor } from "@/components/settings/keyboard/keyboard-editor-context";
import { shortcutOf } from "@/keyboard/shortcuts";
import type { KeyEdit } from "@/keyboard/use-keyboard-editor";

export function ShortcutNotice({
  edit,
}: {
  readonly edit: Exclude<KeyEdit, { readonly kind: "idle" }>;
}) {
  const { actions } = useEditor();
  const mod = useMetaKeyLabel();
  const glyphs = (keys: string) => keyGlyphs(keys, mod).join(" then ");
  if (edit.kind === "recording") {
    return edit.refused === null ? null : (
      <li className="px-4 py-2.5 text-ink-muted text-xs leading-4" role="alert">
        {glyphs(edit.refused.keys)} {edit.refused.reason}, so it can’t be a
        shortcut. Try another key.
      </li>
    );
  }
  const other = shortcutOf(edit.other);
  return (
    <li className="flex items-center gap-3 px-4 py-2" role="alert">
      <span className="flex-1 text-ink-muted text-xs leading-4">
        {glyphs(edit.keys)} is already {other.label} in {other.section}.
      </span>
      <Button onClick={actions.cancel} size="mail-sm" variant="quiet">
        Cancel
      </Button>
      <Button onClick={actions.replace} size="mail-sm" variant="line">
        Replace
      </Button>
    </li>
  );
}
