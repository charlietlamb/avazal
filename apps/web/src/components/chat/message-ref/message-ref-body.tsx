import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useClamp } from "@/components/chat/message-ref/use-clamp";

export function MessageRefBody({ children }: { readonly children: ReactNode }) {
  const { expanded, overflows, ref, toggle } = useClamp();
  return (
    <>
      <div
        className={cn(
          "text-ink-body text-label leading-5 [overflow-wrap:anywhere]",
          !expanded && "line-clamp-3"
        )}
        data-ref-body=""
        ref={ref}
      >
        {children}
      </div>
      {overflows || expanded ? (
        <button
          aria-expanded={expanded}
          className="pointer-events-auto relative self-start rounded-tile font-medium text-ink-faint text-xs leading-4 outline-none transition-colors hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          onClick={toggle}
          type="button"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      ) : null}
    </>
  );
}
