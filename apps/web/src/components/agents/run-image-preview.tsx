import type { RunImage } from "@avazal/harnesses/schema/image";
import { cn } from "@avazal/ui/lib/utils";
import { imageSrc } from "@/agents/run-image";
import {
  TILE_COVER,
  TILE_RING,
} from "@/components/chat/composer/attachments/attachment-styles";

export function RunImagePreview({
  image,
  size,
}: {
  readonly image: RunImage;
  readonly size: number;
}) {
  return (
    <>
      <img
        alt=""
        className="size-full object-cover"
        draggable={false}
        height={size}
        src={imageSrc(image)}
        width={size}
      />
      <span aria-hidden className={cn(TILE_COVER, TILE_RING.ready)} />
    </>
  );
}
