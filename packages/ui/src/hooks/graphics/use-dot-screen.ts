import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import {
  createDotScreen,
  DOT_PITCH,
  type DotScreen,
  paintDotScreen,
} from "@avazal/ui/lib/graphics/dot-screen";
import { type RefObject, useEffect } from "react";

const FRAME_MS = 33;

export function useDotScreen(
  canvas: RefObject<HTMLCanvasElement | null>,
  src: string
) {
  const still = useReducedMotion();

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    const parent = element?.parentElement;
    if (!(element && context && parent)) {
      return;
    }
    const image = new Image();
    let screen: DotScreen | null = null;
    let frame = 0;
    let last = 0;
    let live = true;

    const draw = (time: number) => {
      if (screen !== null) {
        context.putImageData(paintDotScreen(screen, time / 1000), 0, 0);
      }
    };
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (time - last >= FRAME_MS) {
        last = time;
        draw(time);
      }
    };
    const resize = () => {
      screen = createDotScreen(image, parent.clientWidth, parent.clientHeight);
      if (screen === null) {
        return;
      }
      element.width = screen.pixels.width;
      element.height = screen.pixels.height;
      element.style.width = `${screen.pixels.width * DOT_PITCH}px`;
      element.style.height = `${screen.pixels.height * DOT_PITCH}px`;
      draw(performance.now());
    };
    const observer = new ResizeObserver(resize);

    image.src = src;
    image.decode().then(
      () => {
        if (!live) {
          return;
        }
        observer.observe(parent);
        if (!still) {
          frame = requestAnimationFrame(tick);
        }
      },
      () => undefined
    );
    return () => {
      live = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [canvas, src, still]);
}
