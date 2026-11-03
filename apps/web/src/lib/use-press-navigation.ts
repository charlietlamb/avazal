import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { pressedHref } from "@/lib/press-navigation";

export function usePressNavigation() {
  const router = useRouter();
  useEffect(() => {
    const press = (event: MouseEvent) => {
      const href = pressedHref(event, window.location);
      if (href !== null) {
        router.navigate({ href }).catch(() => undefined);
      }
    };
    document.addEventListener("mousedown", press);
    return () => document.removeEventListener("mousedown", press);
  }, [router]);
}
