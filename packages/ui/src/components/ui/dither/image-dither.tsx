import { useDotScreen } from "@avazal/ui/hooks/graphics/use-dot-screen";
import { coverImage } from "@avazal/ui/lib/graphics/dot-screen";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";

export function ImageDither({
  className,
  src,
}: {
  readonly className?: string;
  readonly src: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useDotScreen(canvas, src, () => {
    const image = new Image();
    image.src = src;
    return image.decode().then(() => coverImage(image));
  });
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none overflow-hidden", className)}
    >
      <img
        alt=""
        className="absolute inset-0 size-full object-cover"
        src={src}
      />
      <canvas
        className="absolute top-0 left-0 [image-rendering:pixelated]"
        ref={canvas}
      />
    </div>
  );
}
