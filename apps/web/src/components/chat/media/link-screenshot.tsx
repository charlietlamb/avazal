import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { linkImageUrl } from "@/chat/media/links/link-media";
import { MEDIA_FRAME } from "@/components/chat/media/media-frame";
import { useImageLoad } from "@/components/chat/media/use-image-load";

const BOX = { width: 420, height: 260 } as const;

export function LinkScreenshot({ url }: { readonly url: string }) {
  const load = useImageLoad([linkImageUrl(url)]);
  if (load.phase === "failed") {
    return null;
  }
  return (
    <a
      aria-label={`Open link preview: ${url}`}
      className={cn(
        MEDIA_FRAME,
        `mt-1 block max-w-full shrink-0 rounded-md bg-raised outline-none ${FOCUS_RING}`
      )}
      href={url}
      rel="noreferrer"
      style={BOX}
      target="_blank"
    >
      <img
        alt=""
        className={cn(
          "size-full object-contain",
          load.phase === "loading" && "invisible"
        )}
        height={BOX.height}
        key={load.imageKey}
        loading="lazy"
        width={BOX.width}
        {...load.image}
      />
    </a>
  );
}
