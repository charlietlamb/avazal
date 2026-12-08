import { Button } from "@avazal/ui/components/buttons/button";
import { PlusIcon } from "@phosphor-icons/react";
import { triggersGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";

export function TriggersNone({
  onCompose,
}: {
  readonly onCompose: () => void;
}) {
  return (
    <PaneEmpty glyph={triggersGlyph} title="No triggers yet">
      <Button className="gap-1.5" onClick={onCompose} variant="outline">
        <PlusIcon className="size-3.5" />
        New trigger
      </Button>
    </PaneEmpty>
  );
}
