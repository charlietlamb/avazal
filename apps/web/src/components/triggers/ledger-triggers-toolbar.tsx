import type { ReactNode } from "react";
import { Button } from "@/ledger/components/controls/button";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";

export function LedgerTriggersToolbar({
  children,
  onCompose,
}: {
  readonly children: ReactNode;
  readonly onCompose: () => void;
}) {
  return (
    <Toolbar
      aria-label="Trigger controls"
      className="h-auto min-h-14 flex-wrap gap-y-2 px-0 py-2"
      data-design="triggers-toolbar"
    >
      {children}
      <Button className="ml-auto" onClick={onCompose} variant="primary">
        <Icon glyph={plusGlyph} size={12} />
        New trigger
      </Button>
    </Toolbar>
  );
}
