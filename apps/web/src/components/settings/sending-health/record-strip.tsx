import type { DnsRecord } from "@avazal/schema/deliverability";
import { CopyButton } from "@avazal/ui/components/copy-button";

export function RecordStrip({ record }: { readonly record: DnsRecord }) {
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 rounded-control border border-border-subtle bg-fill-card py-1 pr-1 pl-3 font-mono text-xs leading-4">
      <span className="w-8 shrink-0 font-medium text-ink-faint">
        {record.type}
      </span>
      <code className="wrap-anywhere min-w-30 max-w-1/2 shrink-0 select-all text-ink-secondary">
        {record.host}
      </code>
      <code className="wrap-anywhere min-w-0 flex-1 basis-40 select-all text-ink">
        {record.value}
      </code>
      <span className="flex size-7 shrink-0 items-center justify-center">
        <CopyButton
          className="text-ink-faint"
          label="Copy value"
          size="inline"
          value={record.value}
        />
      </span>
    </div>
  );
}
