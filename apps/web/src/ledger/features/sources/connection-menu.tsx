import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { type ReactNode, useState } from "react";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Menu } from "@/ledger/components/menu/menu";

export function ConnectionMenu({
  children,
  consequence,
  name,
  onDisconnect,
}: {
  readonly children?: ReactNode;
  readonly consequence: string;
  readonly name: string;
  readonly onDisconnect?: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Menu>
        <Menu.Trigger
          render={
            <IconButton aria-label={`${name} actions`} glyph={moreGlyph} />
          }
        />
        <Menu.Popup>
          {children}
          {onDisconnect ? (
            <Menu.Item
              className="text-destructive"
              onClick={() => setConfirming(true)}
            >
              Disconnect…
            </Menu.Item>
          ) : null}
        </Menu.Popup>
      </Menu>
      {confirming && onDisconnect ? (
        <ConfirmDialog
          confirmLabel="Disconnect"
          description={`Avazal will stop receiving events from ${name}. ${consequence}`}
          onClose={() => setConfirming(false)}
          onConfirm={onDisconnect}
          open
          title={`Disconnect ${name}?`}
          tone="destructive"
        />
      ) : null}
    </>
  );
}
