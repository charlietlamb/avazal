import { createContext, type Dispatch, type RefObject, use } from "react";
import type { MailUiAction, MailUiState } from "@/mail/ui-state";

export interface DraftEditorHandle {
  readonly flush: () => void;
  readonly focus: () => void;
  readonly getBody: () => string;
  readonly setBody: (body: string) => void;
}

export const MailUiContext = createContext<{
  readonly state: MailUiState;
  readonly dispatch: Dispatch<MailUiAction>;
  readonly editor: RefObject<DraftEditorHandle | null>;
} | null>(null);

export function useMailUi() {
  const value = use(MailUiContext);
  if (!value) {
    throw new Error("useMailUi must be used inside MailUiProvider");
  }
  return value;
}
