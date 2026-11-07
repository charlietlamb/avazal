import { createContext, type ReactNode, use } from "react";
import type { MailActions } from "@/mail/state/mail-state";

const MailActionsContext = createContext<MailActions | null>(null);

export function MailActionsProvider({
  actions,
  children,
}: {
  readonly actions: MailActions;
  readonly children: ReactNode;
}) {
  return <MailActionsContext value={actions}>{children}</MailActionsContext>;
}

export function useMailActions() {
  const actions = use(MailActionsContext);
  if (!actions) {
    throw new Error("useMailActions needs a MailActionsProvider");
  }
  return actions;
}

export const useOptionalMailActions = () => use(MailActionsContext);
