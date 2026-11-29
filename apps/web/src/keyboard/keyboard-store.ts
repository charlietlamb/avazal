import { keyGlyphs, type ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import { useEffect } from "react";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { spaceOrderOf } from "@/components/shell/rail/rail-spaces";
import {
  activeKeysOf,
  DEFAULT_KEYBOARD,
  isChordKeys,
  type KeyboardSettings,
} from "@/keyboard/keybindings";
import type { ShortcutId } from "@/keyboard/shortcuts";
import { desktop } from "@/lib/desktop/desktop";
import { createStore, useStore } from "@/lib/storage/external-store";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

const keyboard = createStore<KeyboardSettings>(DEFAULT_KEYBOARD);

export const onDesktop = desktop !== null;

export const keysOf = (id: ShortcutId, desktopKeys = onDesktop) =>
  activeKeysOf(id, keyboard.get(), desktopKeys);

export const hintOf = (id: ShortcutId, mod: ModKey) => {
  const all = keysOf(id);
  const keys = all.find(isChordKeys) ?? all[0];
  return keys === undefined ? null : keyGlyphs(keys, mod).join(" ");
};

export const useKeyboardSettings = () => useStore(keyboard);

export function useFirstKeysOf(ids: readonly ShortcutId[]) {
  const settings = useKeyboardSettings();
  return ids.flatMap((id) => activeKeysOf(id, settings, onDesktop).slice(0, 1));
}

const recording = createStore(false);

export const setRecordingKeys = (active: boolean) => recording.set(active);

export const recordingKeys = () => recording.get();

export function useSyncKeyboard() {
  const { keybindings, singleKeyShortcuts } = useChatPreferences().preferences;
  const { assistant, calendar, gmail, google, triggers } =
    useWorkspaceFeatures();
  useEffect(() => {
    keyboard.set({
      overrides: keybindings,
      singleKeys: singleKeyShortcuts,
      spaces: spaceOrderOf({ assistant, calendar, gmail, google, triggers }),
    });
  }, [
    keybindings,
    singleKeyShortcuts,
    assistant,
    calendar,
    gmail,
    google,
    triggers,
  ]);
}
