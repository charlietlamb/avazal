import type { ReactNode } from "react";
import { ReaderHeader } from "@/components/mail/reader-header";

export function ReaderNotice({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <ReaderHeader />
      <div className="flex flex-1 items-center justify-center pb-12 text-[13px] text-ink-faint">
        {children}
      </div>
    </>
  );
}
