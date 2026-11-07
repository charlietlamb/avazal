import { DESKTOP_READ_ID } from "@avazal/schema/desktop/bridge";
import { desktop } from "@/lib/desktop/desktop";

export const fetchRead = async (path: string, init: RequestInit) => {
  const bridge = desktop;
  const signal = init.signal;
  if (bridge === null || !signal || signal.aborted) {
    return fetch(path, init);
  }
  const id = crypto.randomUUID();
  const headers = new Headers(init.headers);
  headers.set(DESKTOP_READ_ID, id);
  const cancel = () => {
    bridge.invoke("cancelRead", id).catch(() => undefined);
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    return await fetch(path, { ...init, headers });
  } finally {
    signal.removeEventListener("abort", cancel);
  }
};
