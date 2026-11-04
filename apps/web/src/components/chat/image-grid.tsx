import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { isVideoFile } from "@/chat/file-kinds";
import { ImageFrame } from "@/components/chat/image-frame";
import { VideoTile } from "@/components/chat/video/video-tile";

const MAX_TILES = 4;

const tileCorners = (index: number, shown: number) => {
  const top = index < 2;
  const bottom = index + 2 >= shown;
  const left = index % 2 === 0;
  const right = !left || index === shown - 1;
  return cn(
    top && left && "rounded-tl-md",
    top && right && "rounded-tr-md",
    bottom && left && "rounded-bl-md",
    bottom && right && "rounded-br-md"
  );
};

export function ImageGrid({
  files,
  onOpen,
}: {
  readonly files: readonly ChatFile[];
  readonly onOpen?: (index: number) => void;
}) {
  const tiles = files.slice(0, MAX_TILES);
  const hidden = files.length - tiles.length;
  return (
    <div className="mt-0.5 flex w-105 max-w-full flex-wrap gap-1">
      {tiles.map((file, index) => {
        const className = cn("h-32 w-52", tileCorners(index, tiles.length));
        const more =
          hidden > 0 && index === MAX_TILES - 1 ? (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-media-scrim font-semibold text-media-ink text-xl leading-6">
              +{hidden}
            </span>
          ) : null;
        const open = onOpen === undefined ? undefined : () => onOpen(index);
        return isVideoFile(file) && open !== undefined ? (
          <VideoTile
            className={className}
            file={file}
            key={file.id}
            onOpen={open}
          >
            {more}
          </VideoTile>
        ) : (
          <ImageFrame
            className={className}
            file={file}
            fit="cover"
            key={file.id}
            onOpen={open}
          >
            {more}
          </ImageFrame>
        );
      })}
    </div>
  );
}
