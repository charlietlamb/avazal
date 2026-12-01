import { useState } from "react";
import { quotedBody } from "@/mail/email/text/message-text";
import type { EmailDocumentState } from "@/mail/email/use-email-document";

export function useMessageQuote({
  document,
  html,
  quoted,
}: {
  readonly document: EmailDocumentState;
  readonly html: boolean;
  readonly quoted: string | null;
}) {
  const [plainShown, setPlainShown] = useState(false);
  if (html) {
    return {
      available: document.email?.hasQuoted ?? false,
      shown: document.view.showQuoted,
      text: null,
      toggle: document.toggleQuoted,
    };
  }
  return {
    available: quoted !== null,
    shown: plainShown,
    text: quoted === null ? null : quotedBody(quoted),
    toggle: () => setPlainShown((shown) => !shown),
  };
}
