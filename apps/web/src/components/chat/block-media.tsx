import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { PlayIcon } from "@phosphor-icons/react";
import type {
  AppCall,
  AppFile,
  AppImageSource,
  AppVideo,
} from "@/chat/app-content/app-content";
import { memberSpeaker } from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { fileUrl } from "@/chat/file-urls";
import {
  ATTACHMENT_CARD,
  AttachmentSource,
} from "@/components/chat/attachment-source";
import { BlockButton } from "@/components/chat/block-button";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FileChip } from "@/components/chat/file-chip";
import { ImageUnavailable } from "@/components/chat/image-unavailable";
import { useImageLoad } from "@/components/chat/use-image-load";

const PREVIEW_WIDTH = 456;
const PREVIEW_HEIGHT = 240;
const MAX_FACES = 3;

function PlayBadge() {
  return (
    <span className="absolute inset-0 flex items-center justify-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-media-scrim text-media-ink">
        <PlayIcon className="size-3.5 translate-x-px" weight="fill" />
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
  readonly className?: string;
  readonly play: boolean;
  readonly url: string;
}) {
  const load = useImageLoad([url]);
  return (
    <span
      className={cn(
        "relative mt-2 block h-60 w-full overflow-hidden rounded-sm bg-raised",
        className
      )}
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
  return (
    <a
      className={cn(ATTACHMENT_CARD, "hover:bg-alpha-4")}
      href={video.url}
      rel="noreferrer"
      target="_blank"
    >
      {video.provider === null ? null : (
        <AttachmentSource
          iconUrl={video.providerIconUrl}
          label={video.provider}
        />
      )}
      <span className="font-medium text-ink text-label">{video.title}</span>
      {video.caption === null ? null : (
        <span className="text-ink-muted text-xs leading-4.5">
          {video.caption}
        </span>
      )}
      <MediaPreview alt={video.alt} play url={video.thumbnailUrl} />
    </a>
  );
}

const callLine = (call: AppCall) => {
  if (call.endedAt !== null) {
    return `Ended ${chatClock(call.endedAt)}`;
  }
  const started =
    call.startedAt === null
      ? "Started"
      : `Started ${chatClock(call.startedAt)}`;
  return `${started} · ${call.participants} in the call`;
};

export function CallBlock({
  call,
  source,
}: {
  readonly call: AppCall;
  readonly source: string;
}) {
  const { members } = useChatDirectory();
  return (
    <div className={ATTACHMENT_CARD}>
      <AttachmentSource iconUrl={null} label={source} />
      <span className="font-medium text-ink text-label">{call.title}</span>
      <span className="flex items-center gap-1.5">
        {call.memberIds.length === 0 ? null : (
          <span className="flex gap-0.5">
            {call.memberIds.slice(0, MAX_FACES).map((memberId) => (
              <ChatAvatar
                key={memberId}
                size="xs"
                speaker={memberSpeaker(members, ExternalId.make(memberId))}
              />
            ))}
          </span>
        )}
        <span className="text-ink-muted text-xs leading-4.5">
          {callLine(call)}
        </span>
      </span>
      {call.joinUrl === null || call.endedAt !== null ? null : (
        <span className="flex pt-2">
          <BlockButton
            button={{
              action: null,
              confirm: null,
              label: "Join call",
              tone: "primary",
              url: call.joinUrl,
            }}
            id="join"
          />
        </span>
      )}
    </div>
  );
}

const remoteFile = (file: AppFile): ChatFile => ({
  id: ExternalId.make(file.id),
  name: file.name,
  title: file.name,
  mimeType: null,
  fileType: file.fileType,
  mode: "remote",
  size: null,
  imageSize: null,
  access: "ok",
  deletedAt: null,
});

export function FileBlock({ file }: { readonly file: AppFile }) {
  return (
    <FileChip
      file={remoteFile(file)}
      remote={{ detail: file.detail, url: file.url }}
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

const BLOCK_IMAGE =
  "h-50 w-90 max-w-full rounded-md bg-raised ring-1 ring-border";

function BlockImage({
  alt,
  src,
}: {
  readonly alt: string;
  readonly src: string;
}) {
  const load = useImageLoad([src]);
  if (load.phase === "failed") {
    return <ImageUnavailable className={BLOCK_IMAGE} onRetry={load.retry} />;
  }
  return (
    <img
      alt={alt}
      className={cn(BLOCK_IMAGE, "object-contain")}
      height={200}
      key={load.imageKey}
      loading="lazy"
      width={360}
      {...load.image}
    />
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
