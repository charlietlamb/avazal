import { useDotScreen } from "@avazal/ui/hooks/graphics/use-dot-screen";
import {
  coverAnimation,
  coverImage,
} from "@avazal/ui/lib/graphics/dot-source";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";

export function ImageDither({
  className,
  moving = false,
  src,
}: {
  readonly className?: string;
  readonly moving?: boolean;
  readonly src: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<HTMLImageElement>(null);
  useDotScreen(
    canvas,
    src,
    (signal, playing) => {
      if (playing) {
        return coverAnimation(src, signal);
      }
      const element = image.current;
      if (element === null) {
        return Promise.reject(new Error("unmounted"));
      }
      return element.decode().then(() => coverImage(element));
    },
    moving
  );
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none overflow-hidden", className)}
    >
      <img
        alt=""
        className="absolute inset-0 size-full object-cover"
        ref={image}
        src={src}
      />
      <canvas
        className="absolute top-0 left-0 [image-rendering:pixelated]"
        ref={canvas}
      />
    </div>
  );
}
