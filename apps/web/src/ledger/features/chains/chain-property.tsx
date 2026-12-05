import type { ReactNode } from "react";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";

export function ChainProperty({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <DetailRow className="h-8" label={label} labelClassName="w-24">
      {children}
    </DetailRow>
  );
}
