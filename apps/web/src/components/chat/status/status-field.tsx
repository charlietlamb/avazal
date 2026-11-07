import type { MemberStatus } from "@avazal/schema/chat/chat";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_FIELD, MENU_HINT } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { StatusGlyph } from "@/components/chat/status/status-glyph";
import { untilLabel } from "@/components/chat/status/status-time";
import {
  AccountCloseIcon,
  AccountSmileIcon,
} from "@/components/shell/account/account-menu-icons";
import { browserTimeZone } from "@/lib/browser-time-zone";

const FIELD_ITEM =
  "h-full flex-1 gap-2 rounded-none px-0 data-highlighted:bg-transparent";

export function StatusField({
  onClear,
  onEdit,
  status,
}: {
  readonly onClear: () => void;
  readonly onEdit: () => void;
  readonly status: MemberStatus | null;
}) {
  const { now } = useChatDirectory();
  const expiresAt = status?.expiresAt ?? null;
  return (
    <div
      className={cn(
        MENU_FIELD,
        "mb-1.5 has-data-highlighted:bg-menu-selected",
        status !== null && "pr-1.5"
      )}
    >
      {status === null ? (
        <DropdownMenuItem className={FIELD_ITEM} onClick={onEdit}>
          <AccountSmileIcon className="text-ink-faint" />
          <span className="flex-1 truncate text-ink-subtle">
            What's your status?
          </span>
        </DropdownMenuItem>
      ) : (
        <>
          <DropdownMenuItem className={FIELD_ITEM} onClick={onEdit}>
            <StatusGlyph status={status} />
            <span className="flex-1 truncate text-ink">{status.text}</span>
            {expiresAt === null ? null : (
              <span className={MENU_HINT}>
                {untilLabel(expiresAt, now, browserTimeZone())}
              </span>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem
            aria-label="Clear status"
            className="h-5.5 w-5.5 shrink-0 justify-center rounded-item p-0 data-highlighted:bg-alpha-8"
            onClick={onClear}
          >
            <AccountCloseIcon className="size-2.5 text-ink-faint" />
          </DropdownMenuItem>
        </>
      )}
    </div>
  );
}
