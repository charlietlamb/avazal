import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import {
  createContext,
  type Dispatch,
  type RefObject,
  use,
  useSyncExternalStore,
} from "react";
import { createListeners } from "@/lib/storage/external-store";
import {
  INITIAL_UI,
  type MailUiAction,
  type MailUiState,
  reduceUi,
} from "@/mail/state/mail-ui-state";

export interface DraftHandle {
  readonly canSend: () => boolean;
  readonly discard: () => void;
  readonly fillGap: (value: string) => void;
  readonly focus: () => void;
  readonly gapPending: () => boolean;
  readonly nextGap: () => void;
  readonly schedule: (at: Date) => void;
  readonly send: () => void;
  readonly write: (text: string) => void;
}

export interface ScheduledHandle {
  readonly cancel: () => void;
  readonly reschedule: (at: Date) => void;
  readonly sendNow: () => void;
}

export interface MailUiStore {
  readonly dispatch: Dispatch<MailUiAction>;
  readonly getState: () => MailUiState;
  readonly subscribe: (listener: () => void) => () => void;
}

export const createMailUiStore = (): MailUiStore => {
  let state = INITIAL_UI;
  const { notify, subscribe } = createListeners();
  return {
    getState: () => state,
    dispatch: (action) => {
      const next = reduceUi(state, action);
      if (next === state) {
        return;
      }
      state = next;
      notify();
    },
    subscribe,
  };
};

export const MailUiContext = createContext<{
  readonly editor: RefObject<DraftHandle | null>;
  readonly scheduled: RefObject<ScheduledHandle | null>;
  readonly store: MailUiStore;
} | null>(null);

function useMailUiContext() {
  const value = use(MailUiContext);
  if (!value) {
    throw new MissingProvider({
      provider: "MailUiContext",
      message: "useMailUi needs a MailUiProvider",
    });
  }
  return value;
}

export function useMailUiStore() {
  return useMailUiContext().store;
}

export function useMailUiDispatch() {
  return useMailUiContext().store.dispatch;
}

export function useDraftEditor() {
  return useMailUiContext().editor;
}

export function useScheduledHandle() {
  return useMailUiContext().scheduled;
}

export function useMailUiSelect<A>(select: (state: MailUiState) => A): A {
  const { store } = useMailUiContext();
  const read = () => select(store.getState());
  return useSyncExternalStore(store.subscribe, read, read);
}
