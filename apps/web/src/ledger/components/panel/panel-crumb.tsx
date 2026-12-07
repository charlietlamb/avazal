import { Link, type LinkComponentProps } from "@tanstack/react-router";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function PanelCrumb(props: LinkComponentProps) {
  return (
    <>
      <Link
        className="shrink-0 text-ink-muted text-sm/5 outline-none transition-colors hover:text-ink focus-visible:text-ink"
        {...props}
      />
      <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
    </>
  );
}
