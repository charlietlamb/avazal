import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useStreamStart } from "@/mail/reader/use-stream-start";

export function ThreadStream({ children }: { readonly children: ReactNode }) {
  const { placed, scroller } = useStreamStart();
  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]"
      ref={scroller}
    >
      <div
        className={cn(
          "mt-auto flex shrink-0 flex-col pb-2",
          !placed && "invisible"
        )}
      >
        {children}
      </div>
    </div>
  );
}
