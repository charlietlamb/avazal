import type { ShareableRef } from "@avazal/schema/access/object-ref";
import { Button } from "@avazal/ui/components/buttons/button";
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

import { ShareSummaryLine } from "@/components/access/share/share-summary-line";

const ACTION = `shrink-0 rounded-tile font-medium text-ink text-label leading-4.5 outline-none hover:text-ink-secondary ${FOCUS_RING} disabled:text-ink-faint`;
const ICON = "size-4 shrink-0 text-icon";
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
      <ShareSummaryLine
        actions={
          <Button
            className={ACTION}
            disabled={grants.isFetching}
            onClick={() => grants.refetch()}
            size={null}
            type="button"
            variant={null}
          >
            Try again
          </Button>
        }
        lead={<WarningCircleIcon aria-hidden className={ICON} />}
      >
        Couldn’t load who has access
      </ShareSummaryLine>
    ) : (
      <div aria-hidden className="h-10 shrink-0" />
    );
  }
  const summary = accessSummary(grants.data, me);
  const share = grants.data.access.canShare ? (
    <Button
      className={ACTION}
      onClick={onShare}
      size={null}
      type="button"
      variant={null}
    >
      Share
    </Button>
  ) : null;
  switch (summary.kind) {
    case "private":
      return (
        <ShareSummaryLine
          actions={share}
          lead={<LockSimpleIcon aria-hidden className={ICON} />}
        >
          Only you
        </ShareSummaryLine>
      );
    case "shared":
      return (
        <ShareSummaryLine
          actions={share}
          lead={
            <span className="flex shrink-0">
              {summary.grants.slice(0, STACK_LIMIT).map((grant, index) => (
                <ShareRecipientTile
                  className={cn(
                    "ring-[1.5px] ring-panel",
                    index > 0 && "-ml-1"
                  )}
                  image={grant.to._tag === "Person" ? grant.to.image : null}
                  key={grant.id}
                  name={grant.to.name}
                  size={18}
                  to={grant.to}
                />
              ))}
            </span>
          }
        >
          {sharedText(summary.grants)}
        </ShareSummaryLine>
      );
    default:
      return (
        <ShareSummaryLine
          actions={
            share ?? (
              <span className="shrink-0 text-ink-faint text-label leading-4.5">
                {levelCopy(shareRef, summary.level).label}
              </span>
            )
          }
          lead={<UsersIcon aria-hidden className={ICON} />}
        >
          {receivedText(summary.sharedBy)}
        </ShareSummaryLine>
      );
  }
}
