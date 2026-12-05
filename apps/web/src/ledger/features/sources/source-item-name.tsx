import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { SourceItem } from "@/ledger/features/sources/source-item";

export function SourceItemName({
  className,
  item,
}: {
  readonly className: string;
  readonly item: SourceItem;
}) {
  const content = (
    <>
      {item.name}
      {item.detail ? (
        <span className="block truncate font-normal text-ink-muted text-xs/4">
          {item.detail}
        </span>
      ) : null}
    </>
  );
  return item.link ? (
    <Link
      {...item.link}
      className={cn("outline-none before:absolute before:inset-0", className)}
      title={item.name}
    >
      {content}
    </Link>
  ) : (
    <div className={className} title={item.name}>
      {content}
    </div>
  );
}
