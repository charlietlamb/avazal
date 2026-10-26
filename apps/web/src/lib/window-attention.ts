import { useSyncExternalStore } from "react";

interface AttentionDocument extends EventTarget {
  readonly hasFocus: () => boolean;
  readonly visibilityState: DocumentVisibilityState;
}

export interface AttentionScope {
  readonly document: AttentionDocument;
  readonly window: EventTarget;
}

const WINDOW_EVENTS = ["focus", "blur"] as const;

export const isVisible = (scope: AttentionScope): boolean =>
  scope.document.visibilityState === "visible";

export const isAttended = (scope: AttentionScope): boolean =>
  isVisible(scope) && scope.document.hasFocus();

export const subscribeAttention = (
  scope: AttentionScope,
  listener: () => void
): (() => void) => {
  const listening = new AbortController();
  const options = { signal: listening.signal };
  scope.document.addEventListener("visibilitychange", listener, options);
  for (const type of WINDOW_EVENTS) {
    scope.window.addEventListener(type, listener, options);
  }
  return () => listening.abort();
};

const browser = (): AttentionScope => ({ document, window });

export const windowVisible = (): boolean => isVisible(browser());

export const windowAttended = (): boolean => isAttended(browser());

export const subscribeWindowAttention = (listener: () => void) =>
  subscribeAttention(browser(), listener);

const UNATTENDED = () => false;

export const useWindowAttention = (): boolean =>
  useSyncExternalStore(subscribeWindowAttention, windowAttended, UNATTENDED);
