import { createContext, use, useState } from "react";
import {
  createStore,
  type ExternalStore,
  useStore,
} from "@/lib/storage/external-store";

type SlotStore = ExternalStore<HTMLElement | null>;

const NO_SLOT: SlotStore = createStore<HTMLElement | null>(null);

export const TabActionsSlot = createContext<SlotStore | null>(null);

export const useTabActionsStore = () =>
  useState(() => createStore<HTMLElement | null>(null))[0];

export const useTabActionsSlot = () => useStore(use(TabActionsSlot) ?? NO_SLOT);

export const useHasTabActions = () => use(TabActionsSlot) !== null;
