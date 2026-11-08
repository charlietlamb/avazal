import { useEffect } from "react";

export interface UnsavedWork {
  readonly flush: () => unknown;
  readonly unsaved: () => boolean;
}

export function useLeaveGuard(work: UnsavedWork) {
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!work.unsaved()) {
        return;
      }
      work.flush();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [work]);
}
