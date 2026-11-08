import { type ReactNode, useRef, useState } from "react";
import {
  createMailUiStore,
  type DraftHandle,
  MailUiContext,
  type ScheduledHandle,
} from "@/mail/state/use-mail-ui";

export function MailUiProvider({ children }: { readonly children: ReactNode }) {
  const [store] = useState(createMailUiStore);
  const editor = useRef<DraftHandle | null>(null);
  const scheduled = useRef<ScheduledHandle | null>(null);
  const [value] = useState(() => ({ store, editor, scheduled }));
  return <MailUiContext value={value}>{children}</MailUiContext>;
}
