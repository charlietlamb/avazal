import { cn } from "@avazal/ui/lib/utils";
import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

const TILE = { 24: "size-6 rounded-sm", 32: "size-8 rounded-md" } as const;

type TileSize = keyof typeof TILE;

const ICON_SIZE: Readonly<
  Record<TileSize, Partial<Record<SourceKind, number>> & { base: number }>
> = {
  24: { base: 14, vercel: 12 },
  32: {
    base: 16,
    slack: 18,
    github: 18,
    linear: 17,
    vercel: 15,
    webhook: 17,
    stripe: 15,
    pagerduty: 15,
  },
};

export function SourceTile({
  kind,
  logo,
  size,
  muted,
}: {
  readonly kind: SourceKind;
  readonly logo?: string;
  readonly size: TileSize;
  readonly muted?: boolean;
}) {
  if (logo || kind === "capy") {
    return (
      <SourceIcon className={TILE[size]} kind={kind} logo={logo} size={size} />
    );
  }
  const sizes = ICON_SIZE[size];
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center bg-chip",
        TILE[size],
        muted && "text-ink-muted"
      )}
    >
      <SourceIcon kind={kind} size={sizes[kind] ?? sizes.base} />
    </div>
  );
}
