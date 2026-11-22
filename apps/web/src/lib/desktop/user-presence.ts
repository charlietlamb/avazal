import { windowVisible } from "@/lib/desktop/window-attention";

const IDLE_AFTER_MS = 5 * 60_000;

const ACTIVITY_EVENTS = [
  "pointermove",
  "pointerdown",
  "keydown",
  "wheel",
  "touchstart",
] as const;

const listeners = new Set<() => void>();
let lastActiveAt = Date.now();
let present = true;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let listening: AbortController | undefined;

export const userPresent = (): boolean =>
  windowVisible() && Date.now() - lastActiveAt < IDLE_AFTER_MS;

const armIdleTimer = () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(
    sync,
    Math.max(IDLE_AFTER_MS - (Date.now() - lastActiveAt), 0) + 1
  );
};

function sync() {
  const next = userPresent();
  if (next) {
    armIdleTimer();
  }
  if (next === present) {
    return;
  }
  present = next;
  for (const listener of listeners) {
    listener();
  }
}

const onActivity = () => {
  lastActiveAt = Date.now();
  if (!present) {
    sync();
  }
};

const start = () => {
  listening = new AbortController();
  const options = { capture: true, passive: true, signal: listening.signal };
  for (const type of ACTIVITY_EVENTS) {
    window.addEventListener(type, onActivity, options);
  }
  window.addEventListener("focus", onActivity, options);
  window.addEventListener("blur", sync, options);
  document.addEventListener("visibilitychange", sync, options);
  lastActiveAt = Date.now();
  present = userPresent();
  armIdleTimer();
};

const stop = () => {
  listening?.abort();
  clearTimeout(idleTimer);
};

export const subscribeUserPresence = (listener: () => void) => {
  if (listeners.size === 0) {
    start();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stop();
    }
  };
};

export const userPresence = {
  present: userPresent,
  subscribe: subscribeUserPresence,
};
