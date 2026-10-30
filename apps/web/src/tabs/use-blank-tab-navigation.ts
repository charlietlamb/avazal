import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { fillBlankTab } from "@/tabs/tab-store";

export function useBlankTabNavigation() {
  const router = useRouter();
  useEffect(() => router.subscribe("onBeforeNavigate", fillBlankTab), [router]);
}
