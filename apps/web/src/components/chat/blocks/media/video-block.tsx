import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { CARD_TITLE } from "@/components/chat/files/attachment-source";
import { MediaPreview } from "@/components/chat/media/media-preview";

export function VideoBlock({ block: { video } }: BlockProps<"video">) {
  const caption = [video.provider, video.caption].filter(Boolean).join(" · ");
  return (
    <a
      className={cn(
        "flex w-120 max-w-full flex-col gap-1.5 rounded-md outline-none",
        FOCUS_RING
      )}
      href={video.url}
      rel="noreferrer"
      target="_blank"
    >
      <span className={CARD_TITLE}>{video.title}</span>
      <MediaPreview
        alt={video.alt}
        className="h-67.5 rounded-md"
        play
        url={video.thumbnailUrl}
      />
      {caption === "" ? null : (
        <span className="text-ink-subtle text-xs">{caption}</span>
      )}
    </a>
  );
}
