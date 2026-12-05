import { useCopy } from "@avazal/ui/hooks/use-copy";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { chainsGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { PanelHeader } from "@/ledger/components/panel/panel-header";
import { PanelTitle } from "@/ledger/components/panel/panel-title";

export function PanelCrumbHeader({
  parent,
  to,
  children,
}: {
  readonly children: ReactNode;
  readonly parent: string;
  readonly to: "/" | "/chains";
}) {
  const { copied, copy } = useCopy();

  return (
    <PanelHeader>
      <Link className="text-ink-muted text-sm/5 outline-none" to={to}>
        {parent}
      </Link>
      <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
      <PanelTitle className="truncate">{children}</PanelTitle>
      <div className="grow basis-0" />
      <IconButton
        aria-label={copied ? "Copied" : "Copy link"}
        glyph={copied ? checkGlyph : chainsGlyph}
        onClick={() => copy(window.location.href)}
      />
    </PanelHeader>
  );
}
