import type { ReactNode } from "react";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";

export function PropertyRow({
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

export function PropertyValue({ children }: { readonly children: ReactNode }) {
  return <div className="text-ink text-label/4.5">{children}</div>;
}
