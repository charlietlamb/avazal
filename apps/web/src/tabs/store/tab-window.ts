import { createStore, useStore } from "@/lib/storage/external-store";

const anchor = createStore(0);

export const useTabWindowAnchor = () => useStore(anchor);

export const keepTabWindow = anchor.set;
