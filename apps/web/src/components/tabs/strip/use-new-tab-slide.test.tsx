import { expect, test } from "bun:test";
import { useNewTabSlide } from "@/components/tabs/strip/use-new-tab-slide";
import { renderHook, withDom } from "@/testing/render-hook";

const stripWithButton = () => {
  const strip = document.createElement("nav");
  const button = document.createElement("button");
  button.setAttribute("data-tab-new", "");
  strip.append(button);
  let left = 100;
  let reads = 0;
  Object.defineProperty(button, "offsetLeft", {
    get: () => {
      reads += 1;
      return left;
    },
  });
  const slides: Keyframe[][] = [];
  button.animate = ((frames: Keyframe[]) => {
    slides.push(frames);
    return {} as Animation;
  }) as typeof button.animate;
  return {
    moveTo: (next: number) => {
      left = next;
    },
    reads: () => reads,
    ref: { current: strip },
    slides,
  };
};

const withFrames = async (run: (flush: () => void) => Promise<void>) => {
  const queued = new Map<number, FrameRequestCallback>();
  let id = 0;
  const stubs = {
    cancelAnimationFrame: (frame: number) => {
      queued.delete(frame);
    },
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      id += 1;
      queued.set(id, callback);
      return id;
    },
  };
  const previous = Object.keys(stubs).map((name) =>
    Object.getOwnPropertyDescriptor(globalThis, name)
  );
  Object.assign(globalThis, stubs);
  try {
    await run(() => {
      for (const [frame, callback] of queued) {
        queued.delete(frame);
        callback(0);
      }
    });
  } finally {
    for (const [index, name] of Object.keys(stubs).entries()) {
      const descriptor = previous[index];
      if (descriptor === undefined) {
        Reflect.deleteProperty(globalThis, name);
      } else {
        Object.defineProperty(globalThis, name, descriptor);
      }
    }
  }
};

test("re-rendering without a drag never reads layout during the commit", async () => {
  await withDom(() =>
    withFrames(async () => {
      const strip = stripWithButton();
      const hook = await renderHook(() => useNewTabSlide(strip.ref, false));
      await hook.rerender();
      await hook.rerender();
      expect(strip.reads()).toBe(0);
      await hook.unmount();
    })
  );
});

test("a tab dragged in slides the button from where it last was", async () => {
  await withDom(() =>
    withFrames(async (flush) => {
      const strip = stripWithButton();
      let incoming = false;
      const hook = await renderHook(() => useNewTabSlide(strip.ref, incoming));
      flush();
      incoming = true;
      strip.moveTo(160);
      await hook.rerender();
      expect(strip.slides).toEqual([
        [{ transform: "translateX(-60px)" }, { transform: "none" }],
      ]);
      await hook.unmount();
    })
  );
});
