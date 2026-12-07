import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { useCopy } from "@avazal/ui/hooks/use-copy";
import type { ReactNode } from "react";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { chainsGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PanelActions } from "@/ledger/components/panel/panel-actions";
import { PanelFoldMenu } from "@/ledger/components/panel/panel-fold-menu";
import type { PanelPosition } from "@/ledger/components/panel/panel-position";
import { PanelStepper } from "@/ledger/components/panel/panel-stepper";

export function PanelDetailActions({
  children,
  position = null,
}: {
  readonly children?: ReactNode;
  readonly position?: PanelPosition | null;
}) {
  const { isMobile } = useSidebar();
  const { copied, copy } = useCopy();
  const copyLink = () => copy(window.location.href);
  return (
    <PanelActions>
      {isMobile ? (
        <PanelFoldMenu onCopyLink={copyLink} position={position} />
      ) : (
        <>
          {position ? <PanelStepper position={position} /> : null}
          <IconButton
            aria-label={copied ? "Copied" : "Copy link"}
            className="text-icon hover:text-ink"
            glyph={copied ? checkGlyph : chainsGlyph}
            onClick={copyLink}
            size={15}
          />
        </>
      )}
      {children}
    </PanelActions>
  );
}
