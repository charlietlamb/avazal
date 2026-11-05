import { createContext, type ReactNode, use } from "react";
import type { MailActions } from "@/mail/mail-state";

const MailActionsContext = createContext<MailActions | null>(null);

export function MailActionsProvider({
  actions,
  children,
}: {
  readonly actions: MailActions;
  readonly children: ReactNode;
}) {
  return (
    <MailActionsContext.Provider value={actions}>
      {children}
    </MailActionsContext.Provider>
  );
}

export function useMailActions() {
  const actions = use(MailActionsContext);
  if (!actions) {
    throw new Error("useMailActions needs a MailActionsProvider");
  }
  return actions;
}

export const useOptionalMailActions = () => use(MailActionsContext);
