import { useSyncExternalStore } from "react";
import type { LinkIconScheme } from "@/chat/media/links/link-media";

const DARK = "dark";

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
};

const current = (): LinkIconScheme =>
  document.documentElement.classList.contains(DARK) ? "dark" : "light";

const onServer = (): LinkIconScheme => "light";

export const useAppliedScheme = () =>
  useSyncExternalStore(subscribe, current, onServer);
