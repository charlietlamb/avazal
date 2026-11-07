import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import type { ListHeading } from "@/mail/list/list-items";

const HEIGHTS: Record<number, string> = { 28: "h-7", 32: "h-8", 40: "h-10" };

export function ThreadListHeading({
  heading,
  height,
}: {
  readonly heading: ListHeading;
  readonly height: number;
}) {
  return (
    <List.Heading
      className={cn(
        "gap-1.5",
        HEIGHTS[height],
        heading.tone === "attention" ? "text-attention" : "text-ink-faint"
      )}
      data-design="day-label"
    >
      <span>{heading.label}</span>
      {heading.note ? (
        <span className="font-normal text-ink-subtle">{heading.note}</span>
      ) : null}
    </List.Heading>
  );
}
