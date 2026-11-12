import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

/* One row shape for every Slack-backed details list; a null title paints the skeleton in place. */
export function DetailsRow({
  description,
  leading,
  meta,
  title,
}: {
  readonly description: string | null;
  readonly leading: ReactNode;
  readonly meta?: string;
  readonly title: string | null;
}) {
  const loading = title === null;
  return (
    <List.Row className="h-12 rounded-lg px-2">
      <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-alpha-4 text-ink-faint [&_svg]:size-3.5">
        {leading}
      </span>
      <List.Content>
        <span
          className={cn(
            "truncate font-medium text-ink text-label leading-5",
            loading && "skeleton-text"
          )}
        >
          {title ?? "Loading app name"}
        </span>
        <List.Description className={cn(loading && "skeleton-text")}>
          {description ?? "Loading a short description"}
        </List.Description>
      </List.Content>
      {meta === undefined ? null : (
        <span className="shrink-0 text-ink-faint text-xs">{meta}</span>
      )}
    </List.Row>
  );
}
