import { formatInZone } from "@avazal/contracts/time/format-date";
import { nearDay } from "@avazal/ui/lib/time/format-date";
import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { groupByDay } from "@/chat/chat-time";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export const TIME = "w-16 shrink-0 text-right text-ink-faint text-xs leading-4";

const headingOf = (at: Date, now: Date) =>
  nearDay(at, now) ?? formatInZone(at, "EEEE d MMMM");

export function DayGroups<Item>({
  at,
  children,
  design,
  items,
}: {
  readonly at: (item: Item) => Date;
  readonly children: (items: readonly Item[]) => ReactNode;
  readonly design: string;
  readonly items: readonly Item[];
}) {
  const { now } = useChatDirectory();
  return (
    <div className="flex flex-col gap-0.5" data-design={design}>
      {groupByDay(items, at, now).map((day) => (
        <section className="flex flex-col gap-0.5" key={day.key}>
          <h3 className="flex h-8 shrink-0 items-end pb-1.5 font-medium text-ink-faint text-xs leading-4">
            {headingOf(at(day.items[0] as Item), now)}
          </h3>
          {children(day.items)}
        </section>
      ))}
    </div>
  );
}

export function DisclosureCaret({
  label,
  onToggle,
  open,
}: {
  readonly label: string;
  readonly onToggle: () => void;
  readonly open: boolean;
}) {
  const Icon = open ? CaretDownIcon : CaretRightIcon;
  return (
    <button
      aria-expanded={open}
      aria-label={`${open ? "Hide" : "Show"} ${label}`}
      className="flex size-4 items-center justify-center rounded-xs text-ink-faint outline-none hover:text-ink focus-visible:text-ink"
      onClick={onToggle}
      type="button"
    >
      <Icon className="size-2.5" weight="bold" />
    </button>
  );
}
