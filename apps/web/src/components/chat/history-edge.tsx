import { cn, SPIN } from "@avazal/ui/lib/utils";
import { CircleNotchIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

const loadingCopy = (backfilling: boolean, provider: string | null) => {
  if (!backfilling) {
    return "Loading older messages";
  }
  return provider === null
    ? "Loading history"
    : `Loading history from ${provider}`;
};

export function HistoryEdge({
  backfilling,
  hasOlder,
  intro,
  loading,
  provider,
}: {
  readonly backfilling: boolean;
  readonly hasOlder: boolean;
  readonly intro: ReactNode;
  readonly loading: boolean;
  readonly provider: string | null;
}) {
  return (
    <div className="flex flex-col" data-history-edge="">
      {hasOlder ? (
        <output
          aria-live="polite"
          className="flex h-10 items-center justify-center gap-2 text-ink-faint text-xs"
        >
          {loading || backfilling ? (
            <>
              <CircleNotchIcon className={cn("size-3", SPIN)} weight="bold" />
              {loadingCopy(backfilling, provider)}
            </>
          ) : null}
        </output>
      ) : (
        intro
      )}
    </div>
  );
}
