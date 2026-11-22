import type { Keybindings } from "@avazal/schema/chat/messages/saved";
import { useState } from "react";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import {
  configuredKeysOf,
  conflictOf,
  defaultKeysOf,
  keysAfter,
  reservedReason,
  withKeys,
  withoutConflict,
} from "@/keyboard/keybindings";
import { useKeyboardSettings } from "@/keyboard/keyboard-store";
import type { ShortcutId } from "@/keyboard/shortcuts";

export interface KeyTarget {
  readonly id: ShortcutId;
  readonly replacing: string | null;
}

export type KeyEdit =
  | { readonly kind: "idle" }
  | {
      readonly kind: "recording";
      readonly target: KeyTarget;
      readonly refused: {
        readonly keys: string;
        readonly reason: string;
      } | null;
    }
  | {
      readonly kind: "conflict";
      readonly target: KeyTarget;
      readonly keys: string;
      readonly other: ShortcutId;
    };

const IDLE: KeyEdit = { kind: "idle" };

export function useKeyboardEditor() {
  const { loaded, preferences, set } = useChatPreferences();
  const overrides = preferences.keybindings;
  const { spaces } = useKeyboardSettings();
  const [edit, setEdit] = useState<KeyEdit>(IDLE);

  const save = (keybindings: Keybindings) => {
    set({ keybindings });
    setEdit(IDLE);
  };

  const apply = (from: Keybindings, target: KeyTarget, keys: string) =>
    withKeys(
      from,
      target.id,
      keysAfter(
        configuredKeysOf(target.id, from, spaces),
        keys,
        target.replacing
      ),
      spaces
    );

  const record = (keys: string) => {
    if (edit.kind !== "recording") {
      return;
    }
    const { target } = edit;
    const reason = reservedReason(keys);
    if (reason !== null) {
      setEdit({ ...edit, refused: { keys, reason } });
      return;
    }
    const other = conflictOf(target.id, keys, overrides, spaces);
    if (other === null) {
      save(apply(overrides, target, keys));
    } else {
      setEdit({ kind: "conflict", target, keys, other });
    }
  };

  return {
    state: {
      edit,
      loaded,
      overrides,
      singleKeys: preferences.singleKeyShortcuts,
      spaces,
    },
    actions: {
      cancel: () => setEdit(IDLE),
      record,
      remove: (id: ShortcutId, keys: string) =>
        save(
          withKeys(
            overrides,
            id,
            configuredKeysOf(id, overrides, spaces).filter(
              (taken) => taken !== keys
            ),
            spaces
          )
        ),
      replace: () => {
        if (edit.kind === "conflict") {
          save(
            apply(
              withoutConflict(overrides, edit.other, edit.keys, spaces),
              edit.target,
              edit.keys
            )
          );
        }
      },
      reset: (id: ShortcutId) =>
        save(withKeys(overrides, id, defaultKeysOf(id, spaces), spaces)),
      resetAll: () => save({}),
      setSingleKeys: (singleKeyShortcuts: boolean) =>
        set({ singleKeyShortcuts }),
      start: (target: KeyTarget) =>
        setEdit({ kind: "recording", target, refused: null }),
    },
  };
}
