import { KbdSequence } from "@avazal/ui/components/kbd";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { keySpeech } from "@avazal/ui/lib/keyboard/key-glyphs";
import { cn } from "@avazal/ui/lib/utils";
import { useEditor } from "@/components/settings/keyboard/keyboard-editor-context";
import type { ShortcutId } from "@/keyboard/shortcuts";

const REMOVE_KEYS = new Set(["Backspace", "Delete"]);

export function ShortcutKeyButton({
  id,
  keys,
}: {
  readonly id: ShortcutId;
  readonly keys: string;
}) {
  const { actions } = useEditor();
  const mod = useMetaKeyLabel();
  return (
    <button
      aria-label={`${keySpeech(keys, mod)}. Enter to change, Backspace to remove`}
      className={cn("rounded-sm", FOCUS_RING)}
      onClick={() => actions.start({ id, replacing: keys })}
      onKeyDown={(event) => {
        if (REMOVE_KEYS.has(event.key)) {
          event.preventDefault();
          actions.remove(id, keys);
        }
      }}
      type="button"
    >
      <KbdSequence keys={keys} />
    </button>
  );
}
