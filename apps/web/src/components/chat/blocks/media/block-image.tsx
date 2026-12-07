import { cn } from "@avazal/ui/lib/utils";
import type { AppImageSize } from "@/chat/app-content/app-content";
import { ImageUnavailable } from "@/components/chat/media/image-unavailable";
import { MEDIA_FRAME } from "@/components/chat/media/media-frame";
import { useMediaLoading } from "@/components/chat/media/media-loading";
import { useImageLoad } from "@/components/chat/media/use-image-load";

const BOX = { width: 420, height: 260 } as const;

const fitted = (size: AppImageSize): AppImageSize => {
  const scale = Math.min(1, BOX.width / size.width, BOX.height / size.height);
  return {
    width: Math.round(size.width * scale),
    height: Math.round(size.height * scale),
  };
};

const unsizedFrame = (phase: "loading" | "loaded" | "failed") =>
  phase === "loaded" ? "w-fit" : "h-65 w-105";

export function BlockImage({
  alt,
  onOpen,
  size,
  src,
}: {
  readonly alt: string;
  readonly onOpen: () => void;
  readonly size: AppImageSize | undefined;
  readonly src: string;
}) {
  const load = useImageLoad([src]);
  const loading = useMediaLoading();
  const box = size === undefined ? undefined : fitted(size);
  return (
    <span
      className={cn(
        MEDIA_FRAME,
        "block max-w-[min(100%,26.25rem)] rounded-md bg-raised has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring/30",
        box === undefined ? unsizedFrame(load.phase) : null
      )}
      style={
        box === undefined
          ? undefined
          : { width: box.width, aspectRatio: `${box.width} / ${box.height}` }
      }
    >
      {load.phase === "failed" ? (
        <ImageUnavailable onRetry={load.retry} />
      ) : (
        <>
          <img
            alt={alt}
            className={cn(
              "block",
              box === undefined
                ? "h-auto max-h-65 w-auto max-w-full"
                : "size-full object-cover"
            )}
            height={box?.height ?? BOX.height}
            key={load.imageKey}
            loading={loading}
            width={box?.width ?? BOX.width}
            {...load.image}
          />
          <button
            aria-label={`Open ${alt}`}
            className="absolute inset-0 cursor-zoom-in outline-none"
            onClick={onOpen}
            type="button"
          />
        </>
      )}
    </span>
  );
}
