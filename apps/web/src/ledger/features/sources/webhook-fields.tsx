import type { WebhookField } from "@/ledger/api/contract/source";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { DetailSection } from "@/ledger/features/sources/detail-section";

export function WebhookFields({
  fields,
}: {
  readonly fields: readonly WebhookField[];
}) {
  return (
    <DetailSection title="Fields">
      <div className="flex flex-col pt-1">
        {fields.map((field) => (
          <DetailRow
            className="h-8.5"
            key={field.label}
            label={field.label}
            labelClassName="w-28"
          >
            <TruncatedText className="h-5.5 rounded-sm bg-alpha-4 px-1.75 py-0.75 font-mono text-ink-body text-xs/4 shadow-[inset_0_0_0_1px_var(--color-border)]">
              {field.path}
            </TruncatedText>
          </DetailRow>
        ))}
      </div>
    </DetailSection>
  );
}
