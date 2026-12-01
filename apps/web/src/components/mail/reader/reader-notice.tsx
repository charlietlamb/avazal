import { Notice } from "@avazal/ui/components/notice/notice";
import type { ReactNode } from "react";
import { ReaderBar } from "@/components/mail/reader/reader-bar";

export function ReaderNotice({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <ReaderBar />
      <Notice variant="pane">{children}</Notice>
    </>
  );
}
