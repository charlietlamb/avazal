import {
  type DotSource,
  dotScreenKit,
} from "@avazal/ui/lib/graphics/dot-screen";

export const glowSource = (element: Element): DotSource => {
  const style = getComputedStyle(element);
  const { backgroundColor: panel, color: primary } = style;
  const token = (name: string) => style.getPropertyValue(name).trim();
  const strength = Number(token("--glow-strength"));
  const reach = Number(token("--glow-reach"));
  const start = Number(token("--glow-start"));
  const tint = token("--glow-tint");
  const core = token("--glow-core");
  return (context, cols, rows) => {
    context.fillStyle = panel;
    context.fillRect(0, 0, cols, rows);
    context.setTransform(cols, 0, 0, rows, 0, 0);
    const body = context.createRadialGradient(0.5, -0.15, 0, 0.5, -0.15, reach);
    body.addColorStop(start, primary);
    if (tint) {
      body.addColorStop((start + 1) / 2, tint);
    }
    body.addColorStop(1, panel);
    context.fillStyle = body;
    context.globalAlpha = strength;
    context.fillRect(0, 0, 1, 1);
    context.globalAlpha = 1;
    if (core) {
      const light = context.createRadialGradient(
        0.5,
        -0.15,
        0,
        0.5,
        -0.15,
        0.5
      );
      light.addColorStop(0, core);
      light.addColorStop(1, "transparent");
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
