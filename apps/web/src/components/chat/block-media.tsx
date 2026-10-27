import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { cn } from "@avazal/ui/lib/utils";
import { PlayIcon } from "@phosphor-icons/react";
import type {
  AppCall,
  AppFile,
  AppImageSource,
  AppVideo,
} from "@/chat/app-content/app-content";
import { chatClock } from "@/chat/chat-time";
import { fileUrl } from "@/chat/file-urls";
import { durationLabel } from "@/chat/huddle-text";
import { CARD_TITLE } from "@/components/chat/attachment-source";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HeadphonesIcon } from "@/components/chat/chat-icons";
import { fileKindOf } from "@/components/chat/file-kind";
import { ImageUnavailable } from "@/components/chat/image-unavailable";
import { MEDIA_FRAME } from "@/components/chat/media-frame";
import { MediaRowCard } from "@/components/chat/media-row-card";
import { useImageLoad } from "@/components/chat/use-image-load";

const PREVIEW_WIDTH = 456;
const PREVIEW_HEIGHT = 228;

function PlayBadge() {
  return (
    <span className="absolute inset-0 flex items-center justify-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-media-scrim text-media-ink ring-1 ring-edge ring-inset">
        <PlayIcon className="size-4.5 translate-x-px" weight="fill" />
      </span>
    </span>
  );
}

export function MediaPreview({
  alt,
  className,
  play,
  url,
}: {
  readonly alt: string;
  readonly className: string;
  readonly play: boolean;
  readonly url: string;
}) {
  const load = useImageLoad([url]);
  return (
    <span
      className={cn(MEDIA_FRAME, "block w-full shrink-0 bg-raised", className)}
    >
      {load.phase === "failed" ? (
        <ImageUnavailable />
      ) : (
        <img
          alt={alt}
          className="size-full object-cover"
          height={PREVIEW_HEIGHT}
          key={load.imageKey}
          loading="lazy"
          width={PREVIEW_WIDTH}
          {...load.image}
        />
      )}
      {play && load.phase !== "failed" ? <PlayBadge /> : null}
    </span>
  );
}

export function VideoBlock({ video }: { readonly video: AppVideo }) {
  const caption = [video.provider, video.caption].filter(Boolean).join(" · ");
  return (
    <a
      className="flex w-120 max-w-full flex-col gap-1.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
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

const people = (count: number) =>
  `${count} ${count === 1 ? "person" : "people"}`;

const endedLine = (call: AppCall, endedAt: Date) =>
  [
    "Ended",
    call.startedAt === null ? null : durationLabel(call.startedAt, endedAt),
    call.participants === 0 ? null : people(call.participants),
  ]
    .filter(Boolean)
    .join(" · ");

const liveLine = (call: AppCall) =>
  [
    `${call.participants} in call`,
    call.startedAt === null ? null : `started ${chatClock(call.startedAt)}`,
  ]
    .filter(Boolean)
    .join(" · ");

export function CallBlock({ call }: { readonly call: AppCall }) {
  if (call.endedAt !== null) {
    return (
      <MediaRowCard
        action={null}
        detail={endedLine(call, call.endedAt)}
        tile={<HeadphonesIcon />}
        title={call.title}
        tone="ended"
      />
    );
  }
  return (
    <MediaRowCard
      action={
        call.joinUrl === null ? null : { label: "Join", url: call.joinUrl }
      }
      detail={liveLine(call)}
      tile={<HeadphonesIcon />}
      title={call.title}
      tone="live"
    />
  );
}

export function FileBlock({ file }: { readonly file: AppFile }) {
  const { icon: Glyph, tone } = fileKindOf(file.fileType ?? "");
  return (
    <MediaRowCard
      action={file.url === null ? null : { label: "Open", url: file.url }}
      detail={file.detail}
      tile={<Glyph className={tone} weight="bold" />}
      title={file.name}
      tone="quiet"
    />
  );
}

const imageSrc = (
  source: AppImageSource,
  workspaceId: ChatWorkspaceId | null
) => {
  if (source.kind === "url") {
    return source.url;
  }
  return workspaceId === null
    ? null
    : fileUrl(workspaceId, ExternalId.make(source.fileId), "full");
};

function BlockImage({
  alt,
  src,
}: {
  readonly alt: string;
  readonly src: string;
}) {
  const load = useImageLoad([src]);
  return (
    <span className={cn(MEDIA_FRAME, "block h-40 w-full rounded-md bg-raised")}>
      {load.phase === "failed" ? (
        <ImageUnavailable onRetry={load.retry} />
      ) : (
        <img
          alt={alt}
          className="size-full object-contain"
          height={160}
          key={load.imageKey}
          loading="lazy"
          width={640}
          {...load.image}
        />
      )}
    </span>
  );
}

export function ImageBlock({
  alt,
  source,
  title,
}: {
  readonly alt: string;
  readonly source: AppImageSource;
  readonly title: string | null;
}) {
  const { withFiles, workspaceId } = useChatDirectory();
  const src = imageSrc(source, withFiles ? workspaceId : null);
  return (
    <div className="flex flex-col gap-1">
      {title === null ? null : (
        <span className="text-ink-muted text-xs">{title}</span>
      )}
      {src === null ? null : <BlockImage alt={alt} src={src} />}
    </div>
  );
}
