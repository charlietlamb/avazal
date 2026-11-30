import { backoffDelay, retryAfterMs } from "@avazal/schema/http/backoff";

export type ConnectivityStatus =
  | "online"
  | "failing"
  | "unreachable"
  | "offline";

export const SUSTAINED_MS = 10_000;
const STABLE_MS = 30_000;
const HEALTH_PATH = "/v1/health";
const UNREACHABLE_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

export const isUnreachableStatus = (status: number) =>
  UNREACHABLE_STATUSES.has(status);

export const isReachFailure = (error: unknown) =>
  error instanceof TypeError ||
  (error instanceof DOMException && error.name === "TimeoutError");

const unreachableError = () =>
  new TypeError("Failed to fetch: Avazal is unreachable");

interface ConnectivityOptions {
  readonly isOnline: () => boolean;
  readonly now: () => number;
  readonly probe: () => Promise<Response>;
  readonly random: () => number;
  readonly schedule: (run: () => void, ms: number) => () => void;
}

interface Waiter {
  readonly reject: (error: unknown) => void;
  readonly resolve: () => void;
}

export type Connectivity = ReturnType<typeof makeConnectivity>;

export const makeConnectivity = ({
  isOnline,
  now,
  probe,
  random,
  schedule,
}: ConnectivityOptions) => {
  let status: ConnectivityStatus = "online";
  let failingSince = 0;
  let recoveredAt = Number.NEGATIVE_INFINITY;
  let attempt = 0;
  let due = 0;
  let probing: Promise<void> | undefined;
  let cancel: (() => void) | undefined;
  let waiters: Waiter[] = [];
  const listeners = new Set<() => void>();

  const release = (settle: (waiter: Waiter) => void) => {
    const settled = waiters;
    waiters = [];
    for (const waiter of settled) {
      settle(waiter);
    }
  };

  const set = (next: ConnectivityStatus) => {
    if (next === status) {
      return;
    }
    status = next;
    if (next === "online") {
      release((waiter) => waiter.resolve());
    } else if (next !== "failing") {
      release((waiter) => waiter.reject(unreachableError()));
    }
    for (const listener of listeners) {
      listener();
    }
  };

  const escalate = () => {
    if (now() - failingSince >= SUSTAINED_MS) {
      set(isOnline() ? "unreachable" : "offline");
    }
  };

  const reached = () => {
    if (status === "online" || !isOnline()) {
      return;
    }
    cancel?.();
    cancel = undefined;
    recoveredAt = now();
    set("online");
  };

  const wait = (retryAfter: number | null = null) => {
    const delay = backoffDelay(attempt, random(), retryAfter);
    attempt += 1;
    due = now() + delay;
    cancel = schedule(check, delay);
  };

  const check = () => {
    cancel = undefined;
    if (now() - due > SUSTAINED_MS) {
      failingSince = now();
    }
    probing = probe()
      .catch(() => null)
      .then((response) => {
        probing = undefined;
        if (status === "online") {
          return;
        }
        if (response?.ok) {
          reached();
          return;
        }
        escalate();
        wait(response && retryAfterMs(response));
      });
    return probing;
  };

  const failed = () => {
    if (status === "online") {
      failingSince = now();
      if (now() - recoveredAt >= STABLE_MS) {
        attempt = 0;
      }
      set("failing");
    } else {
      escalate();
    }
    if (cancel === undefined && probing === undefined) {
      wait();
    }
  };

  const recheck = (): Promise<void> => {
    if (status === "online") {
      return Promise.resolve();
    }
    if (probing !== undefined) {
      return probing;
    }
    cancel?.();
    cancel = undefined;
    return check();
  };

  const ready = (signal?: AbortSignal | null): Promise<void> => {
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    if (status === "online") {
      return Promise.resolve();
    }
    if (status !== "failing") {
      return Promise.reject(unreachableError());
    }
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject };
      waiters.push(waiter);
      signal?.addEventListener(
        "abort",
        () => {
          waiters = waiters.filter((other) => other !== waiter);
          reject(signal.reason);
        },
        { once: true }
      );
    });
  };

  return {
    failed,
    ready,
    reached,
    recheck,
    status: () => status,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export const connectivity = makeConnectivity({
  isOnline: () => globalThis.navigator?.onLine !== false,
  now: () => Date.now(),
  probe: () => fetch(HEALTH_PATH, { cache: "no-store" }),
  random: Math.random,
  schedule: (run, ms) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
});

const WAKE_EVENTS = ["online", "focus", "pageshow"] as const;

export const watchDevice = (target: Window, watched = connectivity) => {
  target.addEventListener("offline", watched.failed);
  for (const type of WAKE_EVENTS) {
    target.addEventListener(type, watched.recheck);
  }
  target.document.addEventListener("visibilitychange", () => {
    if (target.document.visibilityState === "visible") {
      watched.recheck();
    }
  });
};
