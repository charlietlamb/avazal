import { useResendCountdown } from "@/features/auth/use-resend-countdown";
import { useSendMagicLink } from "@/features/auth/use-send-magic-link";

export function ResendLink({
  email,
  sentAt,
}: {
  readonly email: string;
  readonly sentAt: string;
}) {
  const countdown = useResendCountdown(sentAt);
  const send = useSendMagicLink();

  if (!countdown.ready) {
    return (
      <span className="font-features-['tnum'] text-ink-faint">
        Resend in {countdown.label}
      </span>
    );
  }
  return (
    <button
      className="cursor-default text-ink-muted outline-none hover:text-ink focus-visible:text-ink"
      onClick={() => send(email)}
      type="button"
    >
      Resend
    </button>
  );
}
