import { useEffect, useState } from "react";
import { retryTitle } from "@/mail/toasts/send-toast-view";

const TICK_MS = 1000;

export function RetryCountdown({ retryAt }: { readonly retryAt: Date }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(tick);
  }, []);
  return retryTitle(retryAt, now);
}
