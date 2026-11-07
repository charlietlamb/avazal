import { useRouter } from "@tanstack/react-router";
import { takeClosed } from "@/tabs/store/closed-tabs";

export function useReopenTab() {
  const router = useRouter();
  return () => {
    const href = takeClosed();
    if (href === null) {
      return false;
    }
    router.navigate({ href }).catch(() => undefined);
    return true;
  };
}
