import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { keyToken, MODIFIER_KEYS } from "@avazal/ui/lib/keyboard/key-chord";
import { useEffect, useRef, useState } from "react";
import { SEQUENCE_TIMEOUT_MS } from "@/keyboard/key-sequence";
import { isSingleKey } from "@/keyboard/keybindings";
import { setRecordingKeys } from "@/keyboard/keyboard-store";

export function useKeyRecorder({
  active,
  onCancel,
  onRecord,
}: {
  readonly active: boolean;
  readonly onCancel: () => void;
  readonly onRecord: (keys: string) => void;
}) {
  const [first, setFirst] = useState<string | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    setRecordingKeys(active);
    return () => {
      clearTimeout(timeout.current);
      setRecordingKeys(false);
    };
  }, [active]);

  const finish = (keys: string) => {
    clearTimeout(timeout.current);
    setFirst(null);
    onRecord(keys);
  };

  useKeymap(
    (event) => {
      if (MODIFIER_KEYS.has(event.key)) {
        return true;
      }
      const token = keyToken(event);
      if (token === "escape") {
        clearTimeout(timeout.current);
        setFirst(null);
        onCancel();
      } else if (first !== null) {
        finish(token === "enter" ? first : `${first} ${token}`);
      } else if (isSingleKey(token)) {
        setFirst(token);
        timeout.current = setTimeout(() => finish(token), SEQUENCE_TIMEOUT_MS);
      } else {
        finish(token);
      }
      return true;
    },
    { anyPane: true, capture: true, enabled: active, stop: true }
  );

  return first;
}
