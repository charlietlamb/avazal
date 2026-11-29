import { LockSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { type ShareRef, useShareBackend } from "@/access/share-api";
import { levelCopy } from "@/access/share-levels";
import { grantsQuery } from "@/access/share-queries";
import { accessSummary, sharedText } from "@/access/share-summary";
import { ShareRecipientTile } from "@/components/access/share/share-recipient-tile";

const ROW = "flex h-10 shrink-0 items-center gap-2.5";
const TEXT = "min-w-0 flex-1 truncate text-ink-body text-label leading-4.5";
const STACK_LIMIT = 2;

export function ShareAccessLine({
  onShare,
  shareRef,
}: {
  readonly onShare: () => void;
  readonly shareRef: ShareRef;
}) {
  const backend = useShareBackend();
  const grants = useQuery(grantsQuery(backend, shareRef));
  if (grants.data === undefined) {
    return <div aria-hidden className={ROW} />;
  }
  const summary = accessSummary(grants.data);
  const share = grants.data.viewer.canShare ? (
    <button
      className="shrink-0 rounded-tile font-medium text-ink text-label leading-4.5 outline-none hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/40"
      onClick={onShare}
      type="button"
    >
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
                className={
                  index > 0
                    ? "-ml-1 ring-[1.5px] ring-panel"
                    : "ring-[1.5px] ring-panel"
                }
                image={null}
                key={grant.id}
                name={grant.name}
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
          <ShareRecipientTile
            image={null}
            name={summary.owner.name}
            size={18}
            to={{ _tag: "Person", userId: summary.owner.userId }}
          />
          <span className={TEXT}>
            {`Shared with you by ${summary.owner.name}`}
          </span>
          {share ?? (
            <span className="shrink-0 text-ink-faint text-label leading-4.5">
              {levelCopy(shareRef, summary.level).label}
            </span>
          )}
        </div>
      );
  }
}
