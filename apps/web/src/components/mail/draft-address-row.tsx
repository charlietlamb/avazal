import { cn } from "@avazal/ui/lib/utils";
import { senderName } from "@/mail/addresses";

const ROWS = {
  primary: { row: "h-[38px]", names: "text-ink" },
  secondary: { row: "h-[34px]", names: "text-ink-secondary" },
} as const;

const names = (addresses: readonly string[]) =>
  addresses.map((address) => senderName(address, address)).join(", ");

export function DraftAddressRow({
  addresses,
  aligned,
  aside,
  label,
  tone,
}: {
  readonly addresses: readonly string[];
  readonly aligned: boolean;
  readonly aside?: string;
  readonly label: string;
  readonly tone: keyof typeof ROWS;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-2.5 border-border border-b px-3.5",
        ROWS[tone].row
      )}
    >
      <span
        className={cn(
          "shrink-0 text-[13px] text-ink-faint leading-4",
          aligned && "w-5"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[13px] leading-4",
          ROWS[tone].names
        )}
        title={addresses.join(", ")}
      >
        {names(addresses)}
      </span>
      {aside ? (
        <span className="shrink-0 text-ink-faint text-xs leading-4">
          {aside}
        </span>
      ) : null}
    </div>
  );
}
