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
        "pointer-events-none overflow-hidden bg-panel text-[rgb(0_60_255)] [--glow-reach:0.85] [--glow-start:0.2] [--glow-strength:0.45] dark:text-primary dark:[--glow-core:rgb(255_255_255/45%)] dark:[--glow-reach:0.95] dark:[--glow-start:0.3] dark:[--glow-strength:1]",
        className
      )}
      data-design="glow-dither"
    >
      <canvas
        className="absolute top-0 left-0 min-h-full min-w-full [image-rendering:pixelated]"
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
