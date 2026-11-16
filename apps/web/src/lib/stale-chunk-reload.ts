const KEY = "avazal.stale-chunk-reload";
const RETRY_AFTER_MS = 10_000;

interface ReloadScope {
  readonly addEventListener: (
    type: string,
    listener: (event: Event) => void
  ) => void;
  readonly location: { readonly reload: () => void };
  readonly sessionStorage: Pick<Storage, "getItem" | "setItem">;
}

export const reloadOnStaleChunk = (scope: ReloadScope, now = Date.now) =>
  scope.addEventListener("vite:preloadError", (event) => {
    const last = Number(scope.sessionStorage.getItem(KEY) ?? 0);
    if (now() - last < RETRY_AFTER_MS) {
      return;
    }
    scope.sessionStorage.setItem(KEY, String(now()));
    event.preventDefault();
    scope.location.reload();
  });
