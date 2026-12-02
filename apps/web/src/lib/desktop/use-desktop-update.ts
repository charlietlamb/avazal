import type { UpdateState } from "@avazal/schema/desktop/desktop";
import { useEffect, useState } from "react";
import { desktop } from "@/lib/desktop/desktop";

const IDLE: UpdateState = { status: "idle" };

export function useDesktopUpdate() {
  const [state, setState] = useState<UpdateState>(IDLE);
  useEffect(() => {
    if (desktop === null) {
      return;
    }
    const stop = desktop.on("update", setState);
    desktop.invoke("requestUpdate", null).catch(() => undefined);
    return () => stop();
  }, []);
  return {
    state,
    install: () => {
      desktop?.invoke("installUpdate", null).catch(() => undefined);
    },
  };
}
