import { type RefObject, useEffect, useEffectEvent, useRef } from "react";

const CONTENT =
  "[data-lightbox-media], [data-lightbox-step], [data-video-player]";

const inGutter = (target: EventTarget | null) =>
  target instanceof Element && target.closest(CONTENT) === null;

/* Native listeners: an expanded inline video is portalled in, so its clicks never reach the stage through React. */
export function useGutterDismiss(
  stage: RefObject<HTMLElement | null>,
  onDismiss: () => void
) {
  const pressed = useRef(false);
  const dismiss = useEffectEvent(onDismiss);
  useEffect(() => {
    const node = stage.current;
    if (node === null) {
      return;
    }
    const press = (event: PointerEvent) => {
      pressed.current = inGutter(event.target);
    };
    const release = (event: MouseEvent) => {
      if (pressed.current && inGutter(event.target)) {
        dismiss();
      }
      pressed.current = false;
    };
    node.addEventListener("pointerdown", press);
    node.addEventListener("click", release);
    return () => {
      node.removeEventListener("pointerdown", press);
      node.removeEventListener("click", release);
    };
  }, [stage]);
}
