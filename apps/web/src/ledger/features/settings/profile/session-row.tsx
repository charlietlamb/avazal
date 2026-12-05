import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { AuthSession } from "@/ledger/api/contract/auth";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { formatAgo } from "@/ledger/features/settings/format-ago";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { describeSession } from "@/ledger/features/settings/profile/describe-session";

export function SessionRow({
  session,
  current,
  onRevoke,
}: {
  readonly current: boolean;
  readonly onRevoke: (token: string) => void;
  readonly session: AuthSession;
}) {
  const { glyph, label } = describeSession(session.userAgent);

  return (
    <Settings.Item>
      <div className="flex w-5 shrink-0 items-center justify-center text-icon">
        <Icon glyph={glyph} />
      </div>
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {label}
      </span>
      {current && (
        <>
          <span className="flex w-22 shrink-0 items-center justify-end gap-1.5 text-ink-muted text-label/4.5">
            <span className="size-1.5 shrink-0 rounded-[3px] bg-success" />
            This device
          </span>
          <div className="size-7 shrink-0" />
        </>
      )}
      {!current && (
        <>
          <span className="w-22 shrink-0 text-right text-ink-muted text-label/4.5">
            {formatAgo(session.updatedAt)}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <IconButton aria-label={`${label} actions`} glyph={moreGlyph} />
              }
            />
            <DropdownMenuContent look="compact">
              <DropdownMenuItem
                density="compact"
                onClick={() => onRevoke(session.token)}
              >
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </Settings.Item>
  );
}
