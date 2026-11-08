import {
  keyTarget,
  type PlayerKey,
  playerKey,
} from "@avazal/ui/lib/media/video-player-keys";
import { type RefObject, useEffect, useEffectEvent } from "react";

export function usePlayerKeys(
  target: RefObject<HTMLElement | null>,
  run: Readonly<Record<PlayerKey, () => void>>
) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented) {
      return;
    }
    const key = playerKey(event, keyTarget(event.target));
    if (key !== null) {
      event.preventDefault();
      run[key]();
    }
  });
  useEffect(() => {
    const element = target.current;
    if (element === null) {
      return;
    }
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    element.addEventListener("keydown", listener);
    return () => element.removeEventListener("keydown", listener);
  }, [target]);
}
