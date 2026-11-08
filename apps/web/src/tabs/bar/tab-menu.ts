import { createStore, useStore } from "@/lib/storage/external-store";

const open = createStore(false);

export const setTabMenuOpen = open.set;

export const useTabMenuOpen = () => useStore(open);
