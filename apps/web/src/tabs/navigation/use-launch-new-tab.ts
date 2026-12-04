import { inWorkspace } from "@avazal/schema/public/workspace-path";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { showNewTab } from "@/tabs/store/tab-store";

const LAUNCHED = "avazal:launched";

export const launchesNewTab = (url: string) =>
  inWorkspace(new URL(url).pathname) === "/";

const loadedUrl = () =>
  performance.getEntriesByType("navigation")[0]?.name ?? location.href;

const firstOpen = () => {
  try {
    if (sessionStorage.getItem(LAUNCHED) !== null) {
      return false;
    }
    sessionStorage.setItem(LAUNCHED, "1");
    return true;
  } catch {
    return false;
  }
};

const resumedUpdate = () =>
  desktop?.read("resumedUpdate").catch(() => false) ?? Promise.resolve(false);

export function useLaunchNewTab(signedIn: boolean) {
  useEffect(() => {
    if (
      signedIn &&
      desktop !== null &&
      firstOpen() &&
      launchesNewTab(loadedUrl())
    ) {
      resumedUpdate().then((resumed) => {
        if (resumed !== true) {
          showNewTab();
        }
      });
    }
  }, [signedIn]);
}
