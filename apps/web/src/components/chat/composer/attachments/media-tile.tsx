import { ProgressTrack } from "@avazal/ui/components/media/progress-track";
import { PlayIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { AttachmentPreview } from "@/chat/composer/attachments/attachment-preview";
import type { ComposerAttachment } from "@/chat/composer/editor/composer-state";
import { durationLabel } from "@/chat/media/video/video-duration";
import {
  MEDIA_TILE,
  TILE_SCRIM,
  TILE_TEXT_BUTTON,
} from "@/components/chat/composer/attachments/attachment-styles";

const percent = (progress: number) => `${Math.round(progress * 100)}%`;

function VideoPill({ durationMs }: { readonly durationMs: number | null }) {
  return (
    <span className="pointer-events-none absolute bottom-1 left-1 flex h-3.5 items-center gap-0.5 rounded-tile bg-media-scrim px-1 font-medium text-3xs text-media-ink tabular-nums">
      <PlayIcon className="size-2" weight="fill" />
      {durationLabel(durationMs)}
    </span>
  );
}

const pictureOf = (preview: AttachmentPreview) =>
  preview._tag === "Image" || preview._tag === "Video" ? (
    <img
      alt=""
      className="size-full object-cover"
      draggable={false}
      height={48}
      src={preview.url}
      width={48}
    />
  ) : null;

export function MediaTile({
  attachment,
  children,
  onRetry,
}: {
  readonly attachment: ComposerAttachment;
  readonly children: ReactNode;
  readonly onRetry: () => void;
}) {
  const { preview, state } = attachment;
  return (
    <li
      className={MEDIA_TILE}
      data-attachment={state._tag}
      data-media={preview._tag}
      title={attachment.name}
    >
      {pictureOf(preview)}
      {preview._tag === "Video" && state._tag === "Uploaded" ? (
        <VideoPill durationMs={preview.durationMs} />
      ) : null}
      {state._tag === "Uploading" ? (
        <span className={TILE_SCRIM}>
          {percent(state.progress)}
          <ProgressTrack
            className="absolute inset-x-0 bottom-0 h-0.5 bg-media-ink/24"
            fillClassName="bg-media-ink transition-transform"
            value={state.progress}
          />
        </span>
      ) : null}
      {state._tag === "Failed" ? (
        <span className={TILE_SCRIM}>
          <button
            className={`${TILE_TEXT_BUTTON} text-media-ink`}
            onClick={onRetry}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            Retry
          </button>
        </span>
      ) : null}
      {children}
    </li>
  );
}
