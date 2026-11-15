import { Badge } from "@avazal/ui/components/badge/badge";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { List } from "@avazal/ui/components/list/list";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { useEditor } from "@/components/settings/keyboard/keyboard-editor-context";
import { ShortcutKeysLane } from "@/components/settings/keyboard/shortcut-keys-lane";
import { ShortcutNotice } from "@/components/settings/keyboard/shortcut-notice";
import { isEdited } from "@/keyboard/keybindings";
import { type ShortcutId, shortcutOf } from "@/keyboard/shortcuts";

export function ShortcutRow({ id }: { readonly id: ShortcutId }) {
  const { actions, state } = useEditor();
  const { label, desktopOnly } = shortcutOf(id);
  const edited = isEdited(id, state.overrides);
  const edit =
    state.edit.kind !== "idle" && state.edit.target.id === id
      ? state.edit
      : null;
  return (
    <>
      <List.Row className="min-h-10 py-1">
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <List.Title>{label}</List.Title>
          {desktopOnly ? (
            <span className="shrink-0 text-ink-subtle text-xs leading-4">
              Desktop app
            </span>
          ) : null}
          {edited ? <Badge aria-label="Edited" variant="dot" /> : null}
        </span>
        <ShortcutKeysLane
          id={id}
          replacing={
            edit?.kind === "recording" ? edit.target.replacing : undefined
          }
        />
        <span className="flex size-6 shrink-0 items-center justify-center">
          {edited ? (
            <IconButton
              aria-label={`Reset ${label}`}
              onClick={() => actions.reset(id)}
              size="sm"
              variant="secondary"
            >
              <ArrowCounterClockwiseIcon />
            </IconButton>
          ) : null}
        </span>
      </List.Row>
      {edit === null ? null : <ShortcutNotice edit={edit} />}
    </>
  );
}
