import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { showNewTab } from "@/tabs/store/tab-store";

const LAUNCHED = "avazal:launched";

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

export function useLaunchNewTab(signedIn: boolean) {
  useEffect(() => {
    if (signedIn && desktop !== null && firstOpen()) {
      showNewTab();
    }
  }, [signedIn]);
}
