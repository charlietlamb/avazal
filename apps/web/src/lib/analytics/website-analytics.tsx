import { carriesSignInError } from "@avazal/schema/public/workspace-path";
import { useLayoutEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";

const CLIENT_ID = import.meta.env.VITE_DATABUDDY_CLIENT_ID as
  | string
  | undefined;

const AUTOCAPTURE = { webVitals: true, errors: true, outgoingLinks: true };

const clearLegacyProfile = () => {
  try {
    if (localStorage.getItem("did_profile") !== null) {
      localStorage.removeItem("did_profile");
      localStorage.removeItem("did");
      sessionStorage.removeItem("did_session");
    }
    return true;
  } catch {
    return false;
  }
};

const isPublicLocation = ({ pathname, search }: Location | URL) =>
  (pathname === "/" || pathname === "/download") && !carriesSignInError(search);

const isPublicPage = () => {
  if (
    !isPublicLocation(window.location) ||
    navigator.doNotTrack === "1" ||
    ("globalPrivacyControl" in navigator &&
      navigator.globalPrivacyControl === true)
  ) {
    return false;
  }
  const referrer = URL.parse(document.referrer);
  return (
    referrer === null ||
    referrer.origin !== window.location.origin ||
    (isPublicLocation(referrer) && !referrer.search && !referrer.hash)
  );
};

export function WebsiteAnalytics() {
  useLayoutEffect(() => {
    const clientId = CLIENT_ID;
    if (desktop !== null || !clientId) {
      return;
    }
    let active: AbortController | undefined;
    let stop: (() => void) | undefined;
    const start = () => {
      if (active !== undefined || !isPublicPage()) {
        return;
      }
      const lifetime = new AbortController();
      active = lifetime;
      import("@databuddy/sdk")
        .then(({ init }) => {
          if (
            !lifetime.signal.aborted &&
            isPublicPage() &&
            clearLegacyProfile()
          ) {
            stop = init({ autocapture: AUTOCAPTURE, clientId });
          }
        })
        .catch(() => undefined);
    };
    const pause = () => {
      active?.abort();
      active = undefined;
      stop?.();
      stop = undefined;
    };

    start();
    window.addEventListener("pageshow", start);
    window.addEventListener("pagehide", pause);
    return () => {
      window.removeEventListener("pageshow", start);
      window.removeEventListener("pagehide", pause);
      pause();
    };
  }, []);

  return null;
}
