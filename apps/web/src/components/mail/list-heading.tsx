import { cn } from "@avazal/ui/lib/utils";
import type { ListHeading as Heading } from "@/mail/list-items";

const HEIGHTS: Record<number, string> = { 28: "h-7", 32: "h-8", 40: "h-10" };

export function ListHeading({
  heading,
  height,
}: {
  readonly heading: Heading;
  readonly height: number;
}) {
  return (
    <li
      className={cn(
        "flex shrink-0 items-end gap-1.5 px-3 pb-1.5 font-medium text-xs leading-4",
        HEIGHTS[height],
        heading.tone === "attention" ? "text-attention" : "text-ink-faint"
      )}
      data-design="day-label"
    >
      <span>{heading.label}</span>
      {heading.note ? (
        <span className="font-normal text-ink-subtle">{heading.note}</span>
      ) : null}
    </li>
  );
}
