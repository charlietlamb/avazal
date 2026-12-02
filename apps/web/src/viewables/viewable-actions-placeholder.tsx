import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { cn } from "@avazal/ui/lib/utils";
import {
  ArrowSquareOutIcon,
  CopyIcon,
  DotsThreeIcon,
  ExportIcon,
} from "@phosphor-icons/react";

const ICONS = [CopyIcon, ExportIcon, ArrowSquareOutIcon, DotsThreeIcon];

/* Copy, share, open and more at their final size until the viewable resolves. */
export function ViewableActionsPlaceholder() {
  return (
    <span aria-hidden="true" className="contents" data-actions-placeholder="">
      {ICONS.map((Glyph) => (
        <span
          className={cn(
            ICON_BUTTON_LOOKS.header,
            "pointer-events-none opacity-35"
          )}
          key={Glyph.displayName}
        >
          <Glyph />
        </span>
      ))}
    </span>
  );
}
