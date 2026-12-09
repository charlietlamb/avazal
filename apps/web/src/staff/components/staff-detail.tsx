import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";

export function StaffDetail({
  label,
  children,
}: {
  readonly label: string;
  readonly children: string;
}) {
  return (
    <DetailRow className="h-8" label={label}>
      <TruncatedText className="ml-auto text-ink-body text-label/4.5 tabular-nums">
        {children}
      </TruncatedText>
    </DetailRow>
  );
}
