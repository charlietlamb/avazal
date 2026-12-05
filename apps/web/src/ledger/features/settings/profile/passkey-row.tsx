import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { Passkey } from "@/ledger/api/contract/auth";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { passkeyGlyph } from "@/ledger/components/icon/glyphs/auth-glyphs";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { IconTile } from "@/ledger/components/icon-tile/icon-tile";
import { formatAgo } from "@/ledger/features/settings/format-ago";
import { Settings } from "@/ledger/features/settings/layout/settings";

export function PasskeyRow({
  passkey,
  onRemove,
}: {
  readonly onRemove: (id: string) => void;
  readonly passkey: Passkey;
}) {
  return (
    <Settings.Item>
      <IconTile glyph={passkeyGlyph} />
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {passkey.name}
      </span>
      <span className="w-22 shrink-0 text-right text-ink-muted text-label/4.5">
        {formatAgo(passkey.createdAt)}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <IconButton
              aria-label={`${passkey.name} actions`}
              glyph={moreGlyph}
            />
          }
        />
        <DropdownMenuContent look="compact">
          <DropdownMenuItem
            density="compact"
            onClick={() => onRemove(passkey.id)}
          >
            Remove passkey
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </Settings.Item>
  );
}
