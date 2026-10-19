import type { HealthFix } from "@avazal/schema/deliverability";
import { CopyButton } from "@avazal/ui/components/copy-button";

function RecordField({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="w-12 shrink-0 pt-0.5 text-ink-faint text-xs leading-4">
        {label}
      </span>
      <code className="min-w-0 flex-1 break-all font-mono text-ink-body text-xs leading-5">
        {value}
      </code>
      <CopyButton
        label={`Copy ${label.toLowerCase()}`}
        size="inline"
        value={value}
      />
    </div>
  );
}

export function HealthFixCard({ fix }: { readonly fix: HealthFix }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-panel px-3.5 py-3">
      <p className="text-ink-body text-xs leading-5">{fix.summary}</p>
      {fix.record ? (
        <div className="flex flex-col gap-2 border-border border-t pt-3">
          <RecordField label="Type" value={fix.record.type} />
          <RecordField label="Host" value={fix.record.host} />
          <RecordField label="Value" value={fix.record.value} />
        </div>
      ) : null}
    </div>
  );
}
