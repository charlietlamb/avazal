import { cn } from "@avazal/ui/lib/utils";
import type { SourceKind } from "@/ledger/api/contract/source";
import { gmailGlyph } from "@/ledger/components/icon/glyphs/source-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export type DemoSource = SourceKind | "gmail" | "granola";

export function DemoSourceIcon({
  kind,
  size,
  className,
}: {
  readonly kind: DemoSource;
  readonly size: number;
  readonly className?: string;
}) {
  if (kind === "gmail") {
    return <Icon className={className} glyph={gmailGlyph} size={size} />;
  }
  if (kind === "granola" || kind === "stripe") {
    return (
      <img
        alt=""
        className={cn("shrink-0 rounded-[3px]", className)}
        height={size}
        src={kind === "stripe" ? "/sources/stripe.svg" : "/sources/granola.png"}
        width={size}
      />
    );
  }
  return <SourceIcon className={className} kind={kind} size={size} />;
}
