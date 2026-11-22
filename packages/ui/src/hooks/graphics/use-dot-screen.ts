import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import {
  CELL,
  createDotScreen,
  type DotScreen,
  type DotSource,
  paintDotScreen,
  sampleDotScreen,
} from "@avazal/ui/lib/graphics/dot-screen";
import { type RefObject, useEffect, useEffectEvent } from "react";

const FRAME_MS = 33;

export function useDotScreen(
  canvas: RefObject<HTMLCanvasElement | null>,
  key: string,
  load: (signal: AbortSignal, playing: boolean) => Promise<DotSource>,
  moving = false
) {
  const still = useReducedMotion();
  const loadSource = useEffectEvent(load);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    const parent = element?.parentElement;
    if (!(element && context && parent)) {
      return;
    }
    let screen: DotScreen | null = null;
    let frame = 0;
    let last = 0;
    const controller = new AbortController();
    const playing = moving && !still;

    const draw = (time: number) => {
      if (screen !== null) {
        if (playing) {
          sampleDotScreen(screen);
        }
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
    const observe = (source: DotSource) => {
      const resize = () => {
        screen = createDotScreen(source, parent.clientWidth, parent.clientHeight);
        if (screen === null) {
          return;
        }
        element.width = screen.pixels.width;
        element.height = screen.pixels.height;
        element.style.width = `${screen.pixels.width * CELL}px`;
        element.style.height = `${screen.pixels.height * CELL}px`;
        draw(performance.now());
        element.dataset.painted = "";
      };
      const observer = new ResizeObserver(resize);
      observer.observe(parent);
      return observer;
    };

    let observer: ResizeObserver | null = null;
    loadSource(controller.signal, playing).then(
      (source) => {
        if (controller.signal.aborted) {
          return;
        }
        observer = observe(source);
        if (!still) {
          frame = requestAnimationFrame(tick);
        }
      },
      () => undefined
    );
    return () => {
      controller.abort();
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [canvas, key, moving, still]);
}
