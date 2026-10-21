import { cn } from "@avazal/ui/lib/utils";
import type { ListHeading as Heading } from "@/mail/list-items";

export function ListHeading({
  first,
  heading,
}: {
  readonly first: boolean;
  readonly heading: Heading;
}) {
  return (
    <li
      className={cn(
        "flex shrink-0 items-end gap-1.5 px-3 pb-1.5 font-medium text-xs leading-4",
        first ? "h-7" : "h-10"
      )}
      data-design="day-label"
    >
      <span
        className={
          heading.tone === "attention" ? "text-attention" : "text-ink-faint"
        }
      >
        {heading.label}
      </span>
      {heading.note ? (
        <span className="font-normal text-ink-subtle">{heading.note}</span>
      ) : null}
    </li>
  );
}
