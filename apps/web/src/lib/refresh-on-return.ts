const RETURN_WINDOW_MS = 600_000;

export const LINK_STARTED = "avazal:link-started";

export interface ReturnRefresh {
  readonly refresh: () => void;
  readonly schedule: (run: () => void, ms: number) => void;
  readonly target: EventTarget;
}

export const refreshOnReturn = ({
  refresh,
  schedule,
  target,
}: ReturnRefresh): void => {
  const listening = new AbortController();
  target.addEventListener("focus", refresh, { signal: listening.signal });
  schedule(() => listening.abort(), RETURN_WINDOW_MS);
};

export const announceLinkStarted = (): void => {
  window.dispatchEvent(new Event(LINK_STARTED));
};
