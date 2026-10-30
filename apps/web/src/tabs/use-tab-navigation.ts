import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { beforeNavigate } from "@/tabs/tab-store";

export function useTabNavigation() {
  const router = useRouter();
  useEffect(
    () => router.subscribe("onBeforeNavigate", beforeNavigate),
    [router]
  );
}
