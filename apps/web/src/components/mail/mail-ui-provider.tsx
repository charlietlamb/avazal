import { type ReactNode, useRef, useState } from "react";
import {
  createMailUiStore,
  type DraftHandle,
  MailUiContext,
} from "@/mail/use-mail-ui";

export function MailUiProvider({ children }: { readonly children: ReactNode }) {
  const [store] = useState(createMailUiStore);
  const editor = useRef<DraftHandle | null>(null);
  const [value] = useState(() => ({ store, editor }));
  return <MailUiContext value={value}>{children}</MailUiContext>;
}
