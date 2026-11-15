import { createStore, useStore } from "@/lib/storage/external-store";

const sheet = createStore(false);

export const toggleShortcutsSheet = () => sheet.set(!sheet.get());

export const closeShortcutsSheet = () => sheet.set(false);

export const useShortcutsSheetOpen = () => useStore(sheet);
