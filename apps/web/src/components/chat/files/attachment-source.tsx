import { LinkFavicon } from "@/components/chat/rich/links/link-favicon";
import { SourceIcon } from "@/components/chat/sources/source-icon";

export const ATTACHMENT_CARD = "flex w-170 max-w-full flex-col gap-0.5";

export const ATTACHMENT_SURFACE =
  "flex w-170 max-w-full flex-col gap-1 rounded-lg bg-alpha-4 px-3.5 py-2.5";

export const CARD_TITLE = "font-medium text-ink text-message";

export const CARD_TEXT = "text-ink-faint text-label leading-5";

export const LINK_CARD =
  "flex w-120 max-w-full flex-col gap-1 rounded-md p-3 ring-1 ring-border ring-inset";

export const LINK_TITLE = "font-semibold text-ink text-sm leading-5";

export const LINK_TEXT = "text-ink-muted text-label leading-4.5";

export const CARD_MEDIA = "mt-1.5 h-57 rounded-sm after:ring-border-subtle";

export function AttachmentSource({
  iconUrl,
  label,
  linkUrl,
}: {
  readonly iconUrl: string | null;
  readonly label: string;
  readonly linkUrl?: string;
}) {
  return (
    <span className="flex items-center gap-1.5 text-ink-faint text-xs">
      {linkUrl === undefined ? (
        <SourceIcon className="size-3.5 rounded-xs" url={iconUrl} />
      ) : (
        <LinkFavicon url={linkUrl} />
      )}
      {label}
    </span>
  );
}
