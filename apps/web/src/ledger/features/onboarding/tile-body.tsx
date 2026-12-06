import type { ReactNode } from "react";
import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export function TileBody({
  kind,
  name,
  children,
}: {
  readonly kind: SourceKind;
  readonly name: string;
  readonly children: ReactNode;
}) {
  return (
    <>
      <SourceIcon kind={kind} size={28} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-medium text-ink text-sm" title={name}>
          {name}
        </span>
        {children}
      </span>
    </>
  );
}
