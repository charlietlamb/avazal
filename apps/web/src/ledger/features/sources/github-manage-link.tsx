import { cn } from "@avazal/ui/lib/utils";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { webUrl } from "@/ledger/lib/web-url";

export function GitHubManageLink({ href }: { readonly href: string }) {
  const target = webUrl(href);
  return target ? (
    <a
      className={cn(BUTTON_BASE, BUTTON_VARIANT.ghost)}
      href={target}
      rel="noreferrer"
      target="_blank"
    >
      Manage access on GitHub
      <Icon className="text-icon" glyph={externalGlyph} size={12} />
    </a>
  ) : null;
}
