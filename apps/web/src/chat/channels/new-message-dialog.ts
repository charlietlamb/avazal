import { createStore, useStore } from "@/lib/storage/external-store";

const open = createStore(false);

export const openNewMessage = () => open.set(true);
export const closeNewMessage = () => open.set(false);
export const useNewMessageOpen = () => useStore(open);
