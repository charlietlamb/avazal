import { DitherField } from "@avazal/ui/components/ui/dither/dither-field";
import {
  CURRENT_DITHER,
  type DitherClumps,
  type DitherLayer,
  type DitherPreset,
} from "@avazal/ui/lib/theme/dither-presets";
import { themeMode } from "@avazal/ui/lib/theme/themes";
import { cn } from "@avazal/ui/lib/utils";
import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import { useShaderPainted } from "@avazal/ui/hooks/graphics/use-shader-painted";
import { useWebGl } from "@avazal/ui/hooks/graphics/use-webgl";
import { useTheme } from "next-themes";
import { type CSSProperties, useRef } from "react";

const HIDDEN_BUT_PAINTED = 0.001;

const clumpsImage = ({
  cut = 7 / 12,
  edge = 12,
  frequency,
  octaves = 3,
  seed,
}: DitherClumps) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" preserveAspectRatio="none"><filter id="c" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 ${edge} 0 0 0 ${-edge * cut}"/></filter><rect width="100%" height="100%" filter="url(#c)"/></svg>`
  )}")`;

const maskOf = (layer: DitherLayer): CSSProperties =>
  layer.clumps === undefined
    ? { maskImage: layer.mask, opacity: layer.opacity }
    : {
        opacity: layer.opacity,
        maskComposite: "intersect",
        maskImage: `${clumpsImage(layer.clumps)}, ${layer.mask}`,
        maskSize: "100% 100%",
      };

export function Dither({
  className,
  preset = CURRENT_DITHER,
}: {
  readonly className?: string;
  readonly preset?: DitherPreset;
}) {
  const { resolvedTheme } = useTheme();
  const still = useReducedMotion();
  const webGl = useWebGl();
  const tint = preset.tints?.[themeMode(resolvedTheme)];
  const shaded = webGl && !still;
  const root = useRef<HTMLDivElement>(null);
  const painted = useShaderPainted(root, shaded);

  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 -z-10 h-[90svh]",
        tint === undefined && "invert dark:invert-0",
        className
      )}
      ref={root}
      style={{
        opacity: painted ? (tint?.opacity ?? preset.opacity) : HIDDEN_BUT_PAINTED,
        transition: "opacity 700ms ease-out",
        willChange: "opacity",
      }}
    >
      {shaded
        ? preset.layers.map((layer, index) => (
        <DitherField
          className="inset-0"
          color={tint?.color}
          key={`${preset.id}-${index}`}
          rotation={layer.rotation}
          scale={layer.scale}
          shape={layer.shape}
          size={layer.size}
          speed={layer.speed}
          style={maskOf(layer)}
          type={layer.type}
        />
          ))
        : null}
    </div>
  );
}
