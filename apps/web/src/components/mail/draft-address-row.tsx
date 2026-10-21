import { recipientNames } from "@/mail/addresses";

export function DraftAddressRow({
  addresses,
  label,
}: {
  readonly addresses: readonly string[];
  readonly label: string;
}) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-border-subtle border-b-[0.5px] px-3.5">
      <span className="shrink-0 text-ink-faint text-xs leading-4">{label}</span>
      <span
        className="min-w-0 flex-1 truncate text-[13px] text-ink-secondary leading-4"
        title={addresses.join(", ")}
      >
        {recipientNames(addresses)}
      </span>
    </div>
  );
}
