import type { ReactNode } from "react";
import {
  ComposeField,
  MAIL_LABEL,
} from "@/components/mail/compose/compose-field";

export function FromField({ children }: { readonly children: ReactNode }) {
  return (
    <ComposeField>
      <span className={MAIL_LABEL}>From</span>
      {children}
    </ComposeField>
  );
}
