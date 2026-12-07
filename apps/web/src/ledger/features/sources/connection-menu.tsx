import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { type ReactNode, useState } from "react";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Menu } from "@/ledger/components/menu/menu";

export interface Disconnect {
  readonly consequence: string;
  readonly label: string;
  readonly run: () => Promise<unknown>;
  readonly title: string;
}

export function ConnectionMenu({
  children,
  disconnects,
  name,
}: {
  readonly children?: ReactNode;
  readonly disconnects: readonly Disconnect[];
  readonly name: string;
}) {
  const [confirming, setConfirming] = useState<Disconnect>();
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
          {disconnects.map((disconnect) => (
            <Menu.Item
              className="text-destructive"
              key={disconnect.label}
              onClick={() => setConfirming(disconnect)}
            >
              {`${disconnect.label}…`}
            </Menu.Item>
          ))}
        </Menu.Popup>
      </Menu>
      {confirming ? (
        <ConfirmDialog
          confirmLabel="Disconnect"
          description={`Avazal will stop receiving events from ${name}. ${confirming.consequence}`}
          onClose={() => setConfirming(undefined)}
          onConfirm={async () => {
            await confirming.run();
          }}
          open
          title={confirming.title}
          tone="destructive"
        />
      ) : null}
    </>
  );
}
