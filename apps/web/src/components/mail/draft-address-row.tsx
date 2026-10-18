import type { Contact } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";

const ROWS = {
  primary: { row: "h-[38px]", names: "text-ink" },
  secondary: { row: "h-[34px]", names: "text-ink-secondary" },
} as const;

export function DraftAddressRow({
  label,
  contacts,
  aside,
  tone,
  aligned,
}: {
  readonly label: string;
  readonly contacts: readonly Contact[];
  readonly aside?: string;
  readonly tone: keyof typeof ROWS;
  readonly aligned: boolean;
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
          aligned && "w-7"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[13px] leading-4",
          ROWS[tone].names
        )}
      >
        {contacts.map((contact) => contact.name).join(", ")}
      </span>
      {aside ? (
        <span className="shrink-0 text-ink-faint text-xs leading-4">
          {aside}
        </span>
      ) : null}
    </div>
  );
}
