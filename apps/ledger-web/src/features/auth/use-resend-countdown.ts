import { useNow } from "@/hooks/use-now";

const RESEND_AFTER_SECONDS = 60;

export function useResendCountdown(sentAt: string): {
  readonly label: string;
  readonly ready: boolean;
} {
  const now = useNow();
  const elapsed = Math.floor((now - Date.parse(sentAt)) / 1000);
  const remaining = Math.max(0, RESEND_AFTER_SECONDS - elapsed);
  return {
    ready: remaining === 0,
    label: `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`,
  };
}
