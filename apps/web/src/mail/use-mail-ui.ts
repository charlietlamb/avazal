import { createContext, type Dispatch, type RefObject, use } from "react";
import type { MailUiAction, MailUiState } from "@/mail/mail-ui-state";

export interface DraftHandle {
  readonly canSend: () => boolean;
  readonly focus: () => void;
  readonly send: () => void;
}

export const MailUiContext = createContext<{
  readonly dispatch: Dispatch<MailUiAction>;
  readonly editor: RefObject<DraftHandle | null>;
  readonly state: MailUiState;
} | null>(null);

export function useMailUi() {
  const value = use(MailUiContext);
  if (!value) {
    throw new Error("useMailUi needs a MailUiProvider");
  }
  return value;
}
