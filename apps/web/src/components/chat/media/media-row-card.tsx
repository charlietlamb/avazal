import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { BlockButton } from "@/components/chat/blocks/block-button";
import { ATTACHMENT_SURFACE } from "@/components/chat/files/attachment-source";

const TONE = {
  live: {
    tile: "bg-success/12 text-success",
    title: "text-ink",
    detail: "text-ink-muted",
    dot: true,
  },
  quiet: {
    tile: "bg-alpha-4 text-icon",
    title: "text-ink",
    detail: "text-ink-subtle",
    dot: false,
  },
  ended: {
    tile: "bg-alpha-4 text-icon",
    title: "text-ink-secondary",
    detail: "text-ink-subtle",
    dot: false,
  },
} as const;

export function MediaRowCard({
  action,
  detail,
  tile,
  title,
  tone,
}: {
  readonly action: { readonly label: string; readonly url: string } | null;
  readonly detail: string | null;
  readonly tile: ReactNode;
  readonly title: string;
  readonly tone: keyof typeof TONE;
}) {
  const look = TONE[tone];
  return (
    <div className={cn(ATTACHMENT_SURFACE, "flex-row items-center gap-3")}>
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-md [&_svg]:size-4",
          look.tile
        )}
      >
        {tile}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn("truncate font-semibold text-sm leading-5", look.title)}
        >
          {title}
        </span>
        {detail === null ? null : (
          <span
            className={cn("flex items-center gap-1.5 text-xs", look.detail)}
          >
            {look.dot ? (
              <span className="size-1.5 shrink-0 rounded-xs bg-success" />
            ) : null}
            {detail}
          </span>
        )}
      </span>
      {action === null ? null : (
        <BlockButton
          button={{
            action: null,
            confirm: null,
            label: action.label,
            tone: "default",
            url: action.url,
          }}
          id={action.label}
        />
      )}
    </div>
  );
}
