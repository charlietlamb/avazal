import type { ShareableRef } from "@avazal/schema/access/object-ref";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  LockSimpleIcon,
  UsersIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useShareBackend } from "@/access/share-api";
import { levelCopy } from "@/access/share-levels";
import { candidatesQuery, grantsQuery } from "@/access/share-queries";
import {
  accessSummary,
  receivedText,
  sharedText,
} from "@/access/share-summary";
import { ShareRecipientTile } from "@/components/access/share/share-recipient-tile";

const ROW = "flex h-10 shrink-0 items-center gap-2.5";
const TEXT = "min-w-0 flex-1 truncate text-ink-body text-label leading-4.5";
const ACTION = `shrink-0 rounded-tile font-medium text-ink text-label leading-4.5 outline-none hover:text-ink-secondary ${FOCUS_RING} disabled:text-ink-faint`;
const STACK_LIMIT = 2;

export function ShareAccessLine({
  onShare,
  shareRef,
}: {
  readonly onShare: () => void;
  readonly shareRef: ShareableRef;
}) {
  const backend = useShareBackend();
  const me =
    useQuery({
      ...candidatesQuery(backend),
      select: (candidates) => candidates.me,
    }).data ?? null;
  const grants = useQuery(grantsQuery(backend, shareRef));
  if (grants.data === undefined) {
    return grants.isError ? (
      <div className={ROW}>
        <WarningCircleIcon aria-hidden className="size-4 shrink-0 text-icon" />
        <span className={TEXT}>Couldn’t load who has access</span>
        <button
          className={ACTION}
          disabled={grants.isFetching}
          onClick={() => grants.refetch()}
          type="button"
        >
          Try again
        </button>
      </div>
    ) : (
      <div aria-hidden className={ROW} />
    );
  }
  const summary = accessSummary(grants.data, me);
  const share = grants.data.access.canShare ? (
    <button className={ACTION} onClick={onShare} type="button">
      Share
    </button>
  ) : null;
  switch (summary.kind) {
    case "private":
      return (
        <div className={ROW}>
          <LockSimpleIcon aria-hidden className="size-4 shrink-0 text-icon" />
          <span className={TEXT}>Only you</span>
          {share}
        </div>
      );
    case "shared":
      return (
        <div className={ROW}>
          <span className="flex shrink-0">
            {summary.grants.slice(0, STACK_LIMIT).map((grant, index) => (
              <ShareRecipientTile
                className={cn("ring-[1.5px] ring-panel", index > 0 && "-ml-1")}
                image={grant.to._tag === "Person" ? grant.to.image : null}
                key={grant.id}
                name={grant.to.name}
                size={18}
                to={grant.to}
              />
            ))}
          </span>
          <span className={TEXT}>{sharedText(summary.grants)}</span>
          {share}
        </div>
      );
    default:
      return (
        <div className={ROW}>
          <UsersIcon aria-hidden className="size-4 shrink-0 text-icon" />
          <span className={TEXT}>{receivedText(summary.sharedBy)}</span>
          {share ?? (
            <span className="shrink-0 text-ink-faint text-label leading-4.5">
              {levelCopy(shareRef, summary.level).label}
            </span>
          )}
        </div>
      );
  }
}
