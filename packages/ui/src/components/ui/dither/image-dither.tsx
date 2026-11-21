import { useDotScreen } from "@avazal/ui/hooks/graphics/use-dot-screen";
import { DOT_PITCH } from "@avazal/ui/lib/graphics/dot-screen";
import { cn } from "@avazal/ui/lib/utils";
import { type CSSProperties, useRef } from "react";

const DOTS: CSSProperties = {
  imageRendering: "pixelated",
  maskImage: "conic-gradient(#000 25%, transparent 0)",
  maskSize: `${DOT_PITCH}px ${DOT_PITCH}px`,
};

export function ImageDither({
  className,
  src,
}: {
  readonly className?: string;
  readonly src: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useDotScreen(canvas, src);
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none overflow-hidden", className)}
    >
      <img
        alt=""
        className="absolute inset-0 size-full object-cover brightness-80 saturate-85"
        src={src}
      />
      <canvas className="absolute top-0 left-0" ref={canvas} style={DOTS} />
    </div>
  );
}
