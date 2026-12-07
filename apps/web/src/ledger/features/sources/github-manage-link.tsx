import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function GitHubManageLink({
  children = "Manage access on GitHub",
  className = cn(BUTTON_BASE, BUTTON_VARIANT.ghost),
  href,
  iconSize = 12,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly href: string;
  readonly iconSize?: number;
}) {
  return (
    <a className={className} href={href} rel="noreferrer" target="_blank">
      {children}
      <Icon className="text-icon" glyph={externalGlyph} size={iconSize} />
    </a>
  );
}
