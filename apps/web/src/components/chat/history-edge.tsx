import { cn, SPIN } from "@avazal/ui/lib/utils";
import { CircleNotchIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export function HistoryEdge({
  hasOlder,
  intro,
  loading,
}: {
  readonly hasOlder: boolean;
  readonly intro: ReactNode;
  readonly loading: boolean;
}) {
  return (
    <div className="flex flex-col" data-history-edge="">
      {hasOlder ? (
        <output
          aria-live="polite"
          className="flex h-10 items-center justify-center gap-2 text-ink-faint text-xs"
        >
          {loading ? (
            <>
              <CircleNotchIcon className={cn("size-3", SPIN)} weight="bold" />
              Loading older messages
            </>
          ) : null}
        </output>
      ) : (
        intro
      )}
    </div>
  );
}
