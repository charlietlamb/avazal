import { useDotScreen } from "@avazal/ui/hooks/graphics/use-dot-screen";
import { GLOW_FIRST_FRAME, glowSource } from "@avazal/ui/lib/graphics/glow";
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

export function GlowDither({ className }: { readonly className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useSyncExternalStore(subscribe, themeKey, () => "");
  useDotScreen(canvas, theme, () => {
    const parent = canvas.current?.parentElement;
    return parent
      ? Promise.resolve(glowSource(parent))
      : Promise.reject(new Error("unmounted"));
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
        className="absolute top-0 left-0 [image-rendering:pixelated]"
        ref={canvas}
        suppressHydrationWarning
      />
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: paints the first frame before hydration
        dangerouslySetInnerHTML={{ __html: GLOW_FIRST_FRAME }}
        suppressHydrationWarning
      />
    </div>
  );
}
