import { cn } from "@avazal/ui/lib/utils";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function GitHubManageLink({ href }: { readonly href: string }) {
  return (
    <a
      className={cn(BUTTON_BASE, BUTTON_VARIANT.ghost)}
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      Manage access on GitHub
      <Icon className="text-icon" glyph={externalGlyph} size={12} />
    </a>
  );
}
