import { useEffect, useState } from "react";
import { desktop } from "@/lib/desktop/desktop";

const HOLD_MS = 350;

export function useCommandHeld() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (desktop === null) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const release = () => {
      clearTimeout(timer);
      timer = undefined;
      setHeld(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Meta") {
        release();
        return;
      }
      if (timer === undefined && !event.repeat) {
        timer = setTimeout(() => setHeld(true), HOLD_MS);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Meta") {
        release();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", release);
    };
  }, []);
  return held;
}
