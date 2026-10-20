import type { DnsRecord } from "@avazal/schema/deliverability";
import { CopyButton } from "@avazal/ui/components/copy-button";
import { cn } from "@avazal/ui/lib/utils";

const COLUMNS = {
  type: "sm:w-11 sm:shrink-0",
  host: "sm:w-60 sm:shrink-0",
  value: "sm:min-w-0 sm:flex-1",
} as const;

const HEAD = "font-medium text-ink-muted text-xs leading-4";

function CopyableCell({
  className,
  label,
  stretch = false,
  value,
}: {
  readonly className: string;
  readonly label: string;
  readonly stretch?: boolean;
  readonly value: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-1.5", className)}>
      <span className={cn("w-12 shrink-0 sm:hidden", HEAD)}>{label}</span>
      <code
        className={cn(
          "min-w-0 break-words font-mono text-ink-body text-xs leading-4",
          stretch && "flex-1"
        )}
      >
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

export function RecordTable({
  records,
}: {
  readonly records: readonly DnsRecord[];
}) {
  return (
    <div className="flex flex-col overflow-clip rounded-md border border-border">
      <div className="hidden h-8 shrink-0 items-center gap-4 border-border border-b bg-inset px-3 sm:flex">
        <span className={cn(COLUMNS.type, HEAD)}>Type</span>
        <span className={cn(COLUMNS.host, HEAD)}>Host</span>
        <span className={cn(COLUMNS.value, HEAD)}>Value</span>
      </div>
      {records.map((record) => (
        <div
          className="flex flex-col gap-2 border-border border-b px-3 py-2.5 last:border-b-0 sm:flex-row sm:items-center sm:gap-4"
          key={`${record.type}:${record.host}:${record.value}`}
        >
          <div className={cn("flex items-center gap-1.5", COLUMNS.type)}>
            <span className={cn("w-12 shrink-0 sm:hidden", HEAD)}>Type</span>
            <code className="font-mono text-ink-body text-xs leading-4">
              {record.type}
            </code>
          </div>
          <CopyableCell
            className={COLUMNS.host}
            label="Host"
            value={record.host}
          />
          <CopyableCell
            className={COLUMNS.value}
            label="Value"
            stretch
            value={record.value}
          />
        </div>
      ))}
    </div>
  );
}
