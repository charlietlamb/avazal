import { FileChip } from "@avazal/ui/components/file-chip";
import { cn } from "@avazal/ui/lib/utils";
import { MEDIA_FOCUS } from "@avazal/ui/lib/video-player-styles";
import { ArrowClockwiseIcon, XIcon } from "@phosphor-icons/react";
import type { ComposerMediaItem } from "@/chat/composer/composer-media";
import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerMediaThumb } from "@/components/chat/composer/composer-media-thumb";
import { MEDIA_FRAME } from "@/components/chat/media-frame";
import { PlayBadge } from "@/components/chat/play-badge";

const SCRIM_BUTTON = `flex items-center justify-center rounded-full bg-media-scrim text-media-ink ring-1 ring-edge ring-inset outline-none ${MEDIA_FOCUS}`;

export function ComposerMediaTile({
  item,
  onOpen,
}: {
  readonly item: ComposerMediaItem;
  readonly onOpen: () => void;
}) {
  const { actions } = useComposer();
  const { attachment, kind } = item;
  const upload = attachment.state;
  const failed = upload._tag === "Failed";
  return (
    <div
      className={cn(
        MEDIA_FRAME,
        "group/media size-16 shrink-0 rounded-md bg-alpha-4 has-[[data-media-open]:focus-visible]:ring-2 has-[[data-media-open]:focus-visible]:ring-ring/30",
        failed ? "after:ring-destructive/50" : null
      )}
      data-composer-media={kind}
      data-state={upload._tag.toLowerCase()}
      title={failed ? `${attachment.name} · ${upload.reason}` : attachment.name}
    >
      <ComposerMediaThumb item={item} />
      {kind === "video" && !failed ? <PlayBadge size="sm" /> : null}
      <button
        aria-label={`Open ${attachment.name}`}
        className="absolute inset-0 outline-none"
        data-media-open=""
        onClick={onOpen}
        type="button"
      />
      {failed ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-media-scrim">
          <button
            aria-label={`Retry ${attachment.name}`}
            className={cn("pointer-events-auto size-6", SCRIM_BUTTON)}
            onClick={() => actions.retryAttachment(attachment)}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            <ArrowClockwiseIcon className="size-3" weight="bold" />
          </button>
        </span>
      ) : null}
      {upload._tag === "Uploading" ? (
        <FileChip.Progress value={upload.progress} />
      ) : null}
      <button
        aria-label={`Remove ${attachment.name}`}
        className={cn(
          "absolute top-1 right-1 z-10 size-4.5 opacity-0 pointer-coarse:opacity-100 transition-opacity duration-150 focus-visible:opacity-100 group-hover/media:opacity-100 motion-reduce:transition-none",
          SCRIM_BUTTON
        )}
        onClick={() => actions.removeAttachment(attachment.id)}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        <XIcon className="size-2.5" weight="bold" />
      </button>
    </div>
  );
}
