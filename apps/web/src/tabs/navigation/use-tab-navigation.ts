import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { afterNavigate, beforeNavigate } from "@/tabs/store/tab-store";

export function useTabNavigation() {
  const router = useRouter();
  useEffect(() => {
    const unsubscribeBefore = router.subscribe(
      "onBeforeNavigate",
      beforeNavigate
    );
    const unsubscribeAfter = router.subscribe("onResolved", afterNavigate);
    return () => {
      unsubscribeBefore();
      unsubscribeAfter();
    };
  }, [router]);
}
