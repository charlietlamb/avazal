import {
  type Keymap,
  type KeyListenerOptions,
  keyListener,
} from "@avazal/ui/lib/keyboard/key-chord";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { useEffect, useEffectEvent } from "react";

export interface KeymapOptions extends KeyListenerOptions {
  /* Fire whichever split pane has focus, for window-wide shortcuts. */
  readonly anyPane?: boolean;
  readonly capture?: boolean;
  readonly enabled?: boolean;
}

export function useKeymap(
  keymap: Keymap,
  {
    anyPane = false,
    capture = false,
    enabled = true,
    ignore,
    stop,
  }: KeymapOptions = {}
) {
  const scope = usePaneScope();
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (anyPane || scope.focused()) {
      keyListener(keymap, { ignore, stop })(event);
    }
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener, { capture });
    return () => window.removeEventListener("keydown", listener, { capture });
  }, [capture, enabled]);
}
