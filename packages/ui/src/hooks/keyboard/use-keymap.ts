import {
  type Keymap,
  type KeyListenerOptions,
  keyListener,
} from "@avazal/ui/lib/keyboard/key-chord";
import { useEffect, useEffectEvent } from "react";

export interface KeymapOptions extends KeyListenerOptions {
  readonly capture?: boolean;
  readonly enabled?: boolean;
}

export function useKeymap(
  keymap: Keymap,
  { capture = false, enabled = true, ignore, stop }: KeymapOptions = {}
) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) =>
    keyListener(keymap, { ignore, stop })(event)
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener, { capture });
    return () => window.removeEventListener("keydown", listener, { capture });
  }, [capture, enabled]);
}
