import { Notice } from "@avazal/ui/components/notice/notice";
import type { ReactNode } from "react";
import { ReaderHeader } from "@/components/mail/reader/reader-header";

export function ReaderNotice({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <ReaderHeader />
      <Notice variant="pane">{children}</Notice>
    </>
  );
}
