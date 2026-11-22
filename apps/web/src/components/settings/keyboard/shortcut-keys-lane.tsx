import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { List } from "@avazal/ui/components/list/list";
import { PlusIcon } from "@phosphor-icons/react";
import { KeyAlternatives } from "@/components/keyboard/key-alternatives";
import { useEditor } from "@/components/settings/keyboard/keyboard-editor-context";
import { RecordingPill } from "@/components/settings/keyboard/recording-pill";
import { ShortcutKeyButton } from "@/components/settings/keyboard/shortcut-key-button";
import { onDesktop } from "@/keyboard/keyboard-store";
import { shownKeysOf } from "@/keyboard/shortcut-filter";
import { type ShortcutId, shortcutOf } from "@/keyboard/shortcuts";

export function ShortcutKeysLane({
  id,
  replacing,
}: {
  readonly id: ShortcutId;
  readonly replacing: string | null | undefined;
}) {
  const { actions, state } = useEditor();
  const keys = shownKeysOf(id, state.overrides, state.spaces, onDesktop);
  const recording = replacing !== undefined;
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {keys.length === 0 && !recording ? (
        <span className="text-ink-subtle text-xs leading-4">Off</span>
      ) : (
        <KeyAlternatives>
          {keys.map((sequence) =>
            sequence === replacing ? (
              <RecordingPill key={sequence} />
            ) : (
              <ShortcutKeyButton id={id} key={sequence} keys={sequence} />
            )
          )}
          {replacing === null ? <RecordingPill key="new" /> : null}
        </KeyAlternatives>
      )}
      <List.Actions className="w-6">
        <IconButton
          aria-label={`Add a key for ${shortcutOf(id).label}`}
          onClick={() => actions.start({ id, replacing: null })}
          size="sm"
          variant="secondary"
        >
          <PlusIcon />
        </IconButton>
      </List.Actions>
    </span>
  );
}
