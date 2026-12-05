import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useState } from "react";
import type { Source } from "@/ledger/api/contract/source";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Menu } from "@/ledger/components/menu/menu";
import { useRemoveSource } from "@/ledger/features/sources/use-remove-source";

export const isRemovable = (source: Source) =>
  source.kind === "webhook" || source.kind === "github";

export function SourceMenu({
  onRemoved,
  source,
}: {
  readonly onRemoved?: () => void;
  readonly source: Source;
}) {
  const [confirming, setConfirming] = useState(false);
  const remove = useRemoveSource(onRemoved);
  return (
    <>
      <Menu>
        <Menu.Trigger
          render={
            <IconButton
              aria-label={`${source.name} actions`}
              glyph={moreGlyph}
            />
          }
        />
        <Menu.Popup>
          <Menu.Item onClick={() => setConfirming(true)}>
            Remove source
          </Menu.Item>
        </Menu.Popup>
      </Menu>
      {confirming ? (
        <ConfirmDialog
          confirmLabel="Remove source"
          description={`Avazal will stop receiving events from ${source.name} and permanently delete it with its signing secret and every event it recorded.`}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await remove.mutateAsync(source.id);
          }}
          open
          title={`Remove ${source.name}?`}
          tone="destructive"
        />
      ) : null}
    </>
  );
}
