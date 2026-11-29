import {
  type DotSource,
  dotScreenKit,
} from "@avazal/ui/lib/graphics/dot-screen";

export const glowSource = (element: Element): DotSource => {
  const LIGHT_STRENGTH = 0.55;
  const { backgroundColor: panel, color: primary } = getComputedStyle(element);
  const dark = document.documentElement.classList.contains("dark");
  const reach = dark ? 0.95 : 0.85;
  return (context, cols, rows) => {
    context.fillStyle = panel;
    context.fillRect(0, 0, cols, rows);
    context.setTransform(cols, 0, 0, rows, 0, 0);
    const body = context.createRadialGradient(0.5, -0.15, 0, 0.5, -0.15, reach);
    body.addColorStop(dark ? 0.3 : 0.2, primary);
    body.addColorStop(1, panel);
    context.fillStyle = body;
    context.globalAlpha = dark ? 1 : LIGHT_STRENGTH;
    context.fillRect(0, 0, 1, 1);
    context.globalAlpha = 1;
    if (dark) {
      const light = context.createRadialGradient(
        0.5,
        -0.15,
        0,
        0.5,
        -0.15,
        0.5
      );
      light.addColorStop(0, "rgb(255 255 255 / 45%)");
      light.addColorStop(1, "rgb(255 255 255 / 0%)");
      context.fillStyle = light;
      context.fillRect(0, 0, 1, 1);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  };
};

const paintFirstFrame = (
  kit: typeof dotScreenKit,
  source: typeof glowSource
) => {
  const canvas = document.currentScript?.previousElementSibling;
  if (canvas instanceof HTMLCanvasElement && canvas.parentElement) {
    kit().showDotScreen(
      canvas,
      source(canvas.parentElement),
      performance.now()
    );
  }
};

export const GLOW_FIRST_FRAME = `try{(${paintFirstFrame})(${dotScreenKit},${glowSource})}catch{}`;
