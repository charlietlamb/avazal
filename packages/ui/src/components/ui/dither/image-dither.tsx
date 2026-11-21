import { useShaderPainted } from "@avazal/ui/hooks/graphics/use-shader-painted";
import { useWebGl2 } from "@avazal/ui/hooks/graphics/use-webgl";
import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import { imageDitherShader } from "@avazal/ui/lib/graphics/image-dither-shader";
import { cn } from "@avazal/ui/lib/utils";
import { ShaderMount } from "@paper-design/shaders-react";
import { useRef } from "react";

const STILL_FRAME = 12_000;

export function ImageDither({
  className,
  src,
}: {
  readonly className?: string;
  readonly src: string;
}) {
  const webGl = useWebGl2();
  const still = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const painted = useShaderPainted(root, webGl);
  return (
    <div aria-hidden className={cn("pointer-events-none", className)}>
      <img
        alt=""
        className="absolute inset-0 size-full object-cover"
        src={src}
      />
      {webGl ? (
        <div
          className={cn(
            "absolute inset-0 transition-opacity duration-700 ease-out",
            !painted && "opacity-0"
          )}
          ref={root}
        >
          <ShaderMount
            className="size-full"
            fragmentShader={imageDitherShader}
            frame={STILL_FRAME}
            speed={still ? 0 : 1}
            uniforms={{ u_image: src, u_pxSize: 2, u_steps: 2 }}
          />
        </div>
      ) : null}
    </div>
  );
}
