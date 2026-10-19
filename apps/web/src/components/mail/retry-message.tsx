import { useMailActions } from "@/mail/mail-actions";

export function RetryMessage({ message }: { readonly message: string }) {
  const { retry } = useMailActions();
  return (
    <p className="text-[13px] text-ink-faint leading-[18px]">
      {message}{" "}
      <button
        className="text-ink-secondary underline-offset-2 hover:underline"
        onClick={retry}
        type="button"
      >
        Try again
      </button>
    </p>
  );
}
