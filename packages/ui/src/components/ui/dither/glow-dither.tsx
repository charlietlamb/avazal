import { useDotScreen } from "@avazal/ui/hooks/graphics/use-dot-screen";
import type { DotSource } from "@avazal/ui/lib/graphics/dot-screen";
import { cn } from "@avazal/ui/lib/utils";
import { useRef, useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributeFilter: ["class", "data-theme"],
    attributes: true,
  });
  return () => observer.disconnect();
};

const themeKey = () =>
  `${document.documentElement.className} ${document.documentElement.dataset.theme ?? ""}`;

const LIGHT_STRENGTH = 0.7;

const glow =
  (primary: string, panel: string, dark: boolean): DotSource =>
  (context, cols, rows) => {
    context.fillStyle = panel;
    context.fillRect(0, 0, cols, rows);
    context.setTransform(cols, 0, 0, rows, 0, 0);
    const body = context.createRadialGradient(0.5, -0.15, 0, 0.5, -0.15, 0.95);
    body.addColorStop(0.3, primary);
    body.addColorStop(1, panel);
    context.fillStyle = body;
    context.globalAlpha = dark ? 1 : LIGHT_STRENGTH;
    context.fillRect(0, 0, 1, 1);
    context.globalAlpha = 1;
    if (dark) {
      const light = context.createRadialGradient(0.5, -0.15, 0, 0.5, -0.15, 0.5);
      light.addColorStop(0, "rgb(255 255 255 / 45%)");
      light.addColorStop(1, "rgb(255 255 255 / 0%)");
      context.fillStyle = light;
      context.fillRect(0, 0, 1, 1);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  };

export function GlowDither({ className }: { readonly className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useSyncExternalStore(subscribe, themeKey, () => "");
  useDotScreen(canvas, theme, () => {
    const parent = canvas.current?.parentElement;
    if (!parent) {
      return Promise.reject(new Error("unmounted"));
    }
    const { backgroundColor, color } = getComputedStyle(parent);
    return Promise.resolve(
      glow(
        color,
        backgroundColor,
        document.documentElement.classList.contains("dark")
      )
    );
  });
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none overflow-hidden bg-panel text-primary",
        className
      )}
      data-design="glow-dither"
    >
      <canvas
        className="absolute top-0 left-0 opacity-0 transition-opacity duration-backdrop ease-out [image-rendering:pixelated] data-painted:opacity-100 motion-reduce:transition-none"
        ref={canvas}
      />
    </div>
  );
}
