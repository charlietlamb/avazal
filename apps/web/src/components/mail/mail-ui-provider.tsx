import { type ReactNode, useMemo, useReducer, useRef } from "react";
import { INITIAL_UI, reduceUi } from "@/mail/mail-ui-state";
import { type DraftHandle, MailUiContext } from "@/mail/use-mail-ui";

export function MailUiProvider({ children }: { readonly children: ReactNode }) {
  const [state, dispatch] = useReducer(reduceUi, INITIAL_UI);
  const editor = useRef<DraftHandle | null>(null);
  const value = useMemo(() => ({ state, dispatch, editor }), [state]);
  return <MailUiContext value={value}>{children}</MailUiContext>;
}
