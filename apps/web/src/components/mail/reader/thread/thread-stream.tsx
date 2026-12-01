import type { ReactNode } from "react";
import { useStreamStart } from "@/mail/reader/use-stream-start";

export function ThreadStream({ children }: { readonly children: ReactNode }) {
  const scroller = useStreamStart();
  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]"
      ref={scroller}
    >
      <div className="mt-auto flex shrink-0 flex-col pb-2">{children}</div>
    </div>
  );
}
